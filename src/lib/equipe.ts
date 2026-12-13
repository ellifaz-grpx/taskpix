import { ErroDeRegra } from "@/lib/erros";
import "server-only";
import { and, asc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { cliente, convite, criativo, criativoTransicao, membro, pauta, projeto, projetoMembro } from "@/db/schema";
import { auth } from "@/lib/auth";
import { cifrar, decifrar, gerarToken, hashDoToken } from "@/lib/cifra";
import { regra } from "@/lib/configuracoes";
import { criarConta, motivoSenhaFraca } from "@/lib/contas";
import { emailConvite } from "@/lib/email/modelos";
import { enfileirarEmail } from "@/lib/fila";
import { type Area, faseDo, type Perfil, type StatusCriativo } from "@/lib/fluxo";
import { diaEMes, ROTULO_AREA } from "@/lib/formato";
import { garantir, ROTULO_PERFIL } from "@/lib/permissoes";

/**
 * Equipe e acessos (docs/01-dominio.md → "Equipe, perfis e acessos").
 * Toda função recebe quem está agindo e checa a permissão aqui, no servidor.
 */

export type AtorEquipe = { membroId: string; perfil: Perfil; nome: string };

export class ErroDeEquipe extends ErroDeRegra {
	constructor(message: string) {
		super(message);
		this.name = "ErroDeEquipe";
	}
}

const urlBase = () => process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const linkDe = (token: string) => `${urlBase()}/convite/${token}`;
/** Validade do convite (Configurações → Metas e regras). */
const validadeDoConvite = async () => new Date(Date.now() + (await regra("convite.validade_dias")) * 86_400_000);
const normalizarEmail = (e: string) => e.trim().toLowerCase();

// ── Convites ───────────────────────────────────────────────────────────

export type DadosConvite = {
	nome: string;
	email: string;
	perfil: Perfil;
	areas: Area[];
	horasSemana: number;
	projetoInicialId?: string | null;
};

export async function convidar(ator: AtorEquipe, dados: DadosConvite) {
	garantir(ator, "equipe.gerenciar", "Só a Direção convida pessoas.");
	const email = normalizarEmail(dados.email);

	const [existente] = await db
		.select({ ativo: membro.ativo })
		.from(user)
		.leftJoin(membro, eq(membro.userId, user.id))
		.where(eq(user.email, email));
	if (existente) {
		throw new ErroDeEquipe(
			existente.ativo === false
				? "Essa pessoa já teve acesso e está desativada. Use Reativar acesso."
				: "Essa pessoa já tem acesso ao sistema.",
		);
	}

	const [pendente] = await db
		.select({ id: convite.id })
		.from(convite)
		.where(and(eq(convite.email, email), eq(convite.status, "pendente"), gt(convite.expiraEm, new Date())));
	if (pendente) throw new ErroDeEquipe("Já existe um convite pendente para este e-mail. Use Reenviar convite.");

	// Convites vencidos para o mesmo e-mail saem da lista: o novo substitui.
	await db
		.update(convite)
		.set({ status: "cancelado" })
		.where(and(eq(convite.email, email), eq(convite.status, "pendente")));

	const token = gerarToken();
	const [c] = await db
		.insert(convite)
		.values({
			email,
			nome: dados.nome.trim(),
			perfil: dados.perfil,
			areas: dados.areas,
			horasSemana: dados.horasSemana,
			projetoInicialId: dados.projetoInicialId || null,
			tokenHash: hashDoToken(token),
			tokenCifrado: cifrar(token),
			expiraEm: await validadeDoConvite(),
			convidadoPor: ator.membroId,
		})
		.returning();
	await enviarEmailDoConvite(c, token, ator.nome);
	return { conviteId: c.id, link: linkDe(token) };
}

async function enviarEmailDoConvite(c: typeof convite.$inferSelect, token: string, quemConvidou: string) {
	await enfileirarEmail(
		emailConvite({
			para: c.email,
			nome: c.nome,
			quemConvidou,
			perfil: ROTULO_PERFIL[c.perfil],
			url: linkDe(token),
			validoAte: diaEMes(c.expiraEm),
		}),
	);
}

async function convitePendente(conviteId: string) {
	const [c] = await db.select().from(convite).where(eq(convite.id, conviteId));
	if (c?.status !== "pendente") throw new ErroDeEquipe("Este convite não está mais pendente.");
	return c;
}

/** Gera link novo (o anterior para de funcionar), válido por mais 7 dias, e manda o e-mail de novo. */
export async function reenviarConvite(ator: AtorEquipe, conviteId: string) {
	garantir(ator, "equipe.gerenciar", "Só a Direção reenvia convites.");
	await convitePendente(conviteId);
	const token = gerarToken();
	const [c] = await db
		.update(convite)
		.set({
			tokenHash: hashDoToken(token),
			tokenCifrado: cifrar(token),
			expiraEm: await validadeDoConvite(),
			enviadoEm: new Date(),
		})
		.where(eq(convite.id, conviteId))
		.returning();
	await enviarEmailDoConvite(c, token, ator.nome);
	return { link: linkDe(token) };
}

export async function linkDoConvite(ator: AtorEquipe, conviteId: string) {
	garantir(ator, "equipe.gerenciar", "Só a Direção copia links de convite.");
	const c = await convitePendente(conviteId);
	if (c.expiraEm <= new Date())
		throw new ErroDeEquipe("Este convite expirou. Use Reenviar convite para gerar um link novo.");
	return linkDe(decifrar(c.tokenCifrado));
}

export async function cancelarConvite(ator: AtorEquipe, conviteId: string) {
	garantir(ator, "equipe.gerenciar", "Só a Direção cancela convites.");
	await convitePendente(conviteId);
	await db.update(convite).set({ status: "cancelado" }).where(eq(convite.id, conviteId));
}

export type SituacaoConvite = "valido" | "expirado" | "cancelado" | "aceito" | "invalido";

/** Para a tela pública /convite/[token]. */
export async function conviteDoToken(token: string) {
	const [linha] = await db
		.select({ c: convite, quem: membro.nome, quemPerfil: membro.perfil })
		.from(convite)
		.innerJoin(membro, eq(membro.id, convite.convidadoPor))
		.where(eq(convite.tokenHash, hashDoToken(token)));
	if (!linha) return { situacao: "invalido" as const };
	const { c } = linha;
	const situacao: SituacaoConvite =
		c.status === "aceito"
			? "aceito"
			: c.status === "cancelado"
				? "cancelado"
				: c.expiraEm <= new Date()
					? "expirado"
					: "valido";
	return {
		situacao,
		convite: {
			nome: c.nome,
			email: c.email,
			perfil: c.perfil,
			areas: c.areas,
			expiraEm: c.expiraEm,
			quemConvidou: linha.quemPerfil === "direcao" ? "Direção" : linha.quem,
		},
	};
}

/** Cria a conta a partir do convite. Quem chama faz o login em seguida. */
export async function aceitarConvite(
	token: string,
	dados: { senha: string; apelido?: string; whatsapp?: string; fotoUrl?: string },
) {
	const fraca = motivoSenhaFraca(dados.senha);
	if (fraca) throw new ErroDeEquipe(fraca);

	// Marca como aceito antes, de forma condicional: dois cliques ao mesmo tempo não criam duas contas.
	const [c] = await db
		.update(convite)
		.set({ status: "aceito", aceitoEm: new Date() })
		.where(
			and(eq(convite.tokenHash, hashDoToken(token)), eq(convite.status, "pendente"), gt(convite.expiraEm, new Date())),
		)
		.returning();
	if (!c) throw new ErroDeEquipe("Este convite não vale mais. Peça um novo para a Direção da Girapix.");

	try {
		const m = await criarConta({
			nome: c.nome,
			email: c.email,
			senha: dados.senha,
			perfil: c.perfil,
			areas: c.areas,
			horasSemana: c.horasSemana,
			apelido: dados.apelido?.trim() || undefined,
			whatsapp: dados.whatsapp?.trim() || undefined,
			fotoUrl: dados.fotoUrl || undefined,
		});
		await db.update(convite).set({ membroId: m.id }).where(eq(convite.id, c.id));
		if (c.projetoInicialId) {
			await db.insert(projetoMembro).values({ projetoId: c.projetoInicialId, membroId: m.id }).onConflictDoNothing();
		}
		return { email: c.email, membroId: m.id };
	} catch (e) {
		await db.update(convite).set({ status: "pendente", aceitoEm: null }).where(eq(convite.id, c.id));
		throw e;
	}
}

// ── Pessoas ────────────────────────────────────────────────────────────

async function membroPorId(membroId: string) {
	const [m] = await db.select().from(membro).where(eq(membro.id, membroId));
	if (!m) throw new ErroDeEquipe("Pessoa não encontrada.");
	return m;
}

async function direcoesAtivas() {
	return db.$count(membro, and(eq(membro.perfil, "direcao"), eq(membro.ativo, true)));
}

export async function mudarPerfil(ator: AtorEquipe, membroId: string, perfil: Perfil) {
	garantir(ator, "equipe.gerenciar", "Só a Direção muda perfis.");
	const m = await membroPorId(membroId);
	if (m.perfil === "direcao" && perfil !== "direcao" && (await direcoesAtivas()) <= 1) {
		throw new ErroDeEquipe("É preciso ter pelo menos uma pessoa na Direção.");
	}
	await db.update(membro).set({ perfil }).where(eq(membro.id, membroId));
}

export async function editarAreasEHoras(ator: AtorEquipe, membroId: string, areas: Area[], horasSemana: number) {
	garantir(ator, "equipe.gerenciar", "Só a Direção muda áreas e horas.");
	await membroPorId(membroId);
	await db.update(membro).set({ areas, horasSemana }).where(eq(membro.id, membroId));
}

/** Criativos não concluídos e não excluídos com a pessoa como responsável. */
export async function criativosEmAndamento(membroId: string) {
	return db
		.select({ id: criativo.id, status: criativo.status, gestorId: projeto.gestorId })
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.where(and(eq(criativo.responsavelId, membroId), ne(criativo.status, "concluido"), isNull(criativo.excluidoEm)));
}

export type Repasse = { tipo: "bandeja" } | { tipo: "pessoa"; membroId: string };

/**
 * Destino de um criativo quando a pessoa sai dele e vai "de volta para a bandeja da área":
 * Captação → Preparação, Criação → Organização. Planejamento e Entrega não têm bandeja:
 * o criativo fica no mesmo passo com o gestor do projeto (ou sem responsável).
 */
export function destinoNaBandeja(status: StatusCriativo, gestorId: string | null, sai: string) {
	const fase = faseDo(status);
	if (fase === "captacao") return { status: "preparacao" as const, responsavelId: null };
	if (fase === "criacao") return { status: "organizacao" as const, responsavelId: null };
	return { status, responsavelId: gestorId && gestorId !== sai ? gestorId : null };
}

async function repassar(
	ator: AtorEquipe,
	membroId: string,
	para: Repasse,
	tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
) {
	if (para.tipo === "pessoa") {
		if (para.membroId === membroId) throw new ErroDeEquipe("Escolha outra pessoa para receber os criativos.");
		const [destino] = await tx.select({ ativo: membro.ativo }).from(membro).where(eq(membro.id, para.membroId));
		if (!destino?.ativo) throw new ErroDeEquipe("A pessoa escolhida não está ativa.");
	}
	const lista = await criativosEmAndamento(membroId);
	for (const c of lista) {
		const novo =
			para.tipo === "pessoa"
				? { status: c.status, responsavelId: para.membroId }
				: destinoNaBandeja(c.status, c.gestorId, membroId);
		await tx.update(criativo).set(novo).where(eq(criativo.id, c.id));
		await tx
			.insert(criativoTransicao)
			.values({ criativoId: c.id, de: c.status, para: novo.status, tipo: "reatribuir", por: ator.membroId });
	}
	return lista.length;
}

/** "Reatribuir criativos": passa tudo o que está com a pessoa para outra (ou para a bandeja). */
export async function reatribuirCriativos(ator: AtorEquipe, membroId: string, para: Repasse) {
	garantir(ator, "equipe.gerenciar", "Só a Direção reatribui os criativos de alguém pela equipe.");
	return db.transaction((tx) => repassar(ator, membroId, para, tx));
}

/** Bloqueia o login na hora e encerra as sessões. Histórico, comentários e horas continuam com o nome. */
export async function desativar(ator: AtorEquipe, membroId: string, para: Repasse) {
	garantir(ator, "equipe.gerenciar", "Só a Direção desativa pessoas.");
	const m = await membroPorId(membroId);
	if (m.id === ator.membroId) throw new ErroDeEquipe("Você não pode desativar o seu próprio acesso.");
	if (!m.ativo) throw new ErroDeEquipe("Esta pessoa já está desativada.");
	if (m.perfil === "direcao" && (await direcoesAtivas()) <= 1) {
		throw new ErroDeEquipe("É preciso ter pelo menos uma pessoa na Direção.");
	}
	const repassados = await db.transaction(async (tx) => {
		const n = await repassar(ator, membroId, para, tx);
		await tx
			.update(membro)
			.set({ ativo: false, desativadoEm: new Date(), desativadoPor: ator.membroId })
			.where(eq(membro.id, membroId));
		return n;
	});
	const ctx = await auth.$context;
	await ctx.internalAdapter.deleteUserSessions(m.userId);
	return { repassados };
}

export async function reativar(ator: AtorEquipe, membroId: string) {
	garantir(ator, "equipe.gerenciar", "Só a Direção reativa pessoas.");
	await membroPorId(membroId);
	await db.update(membro).set({ ativo: true, desativadoEm: null, desativadoPor: null }).where(eq(membro.id, membroId));
}

// ── Lista da tela Acessos ──────────────────────────────────────────────

export type SituacaoAcesso = "Ativo" | "Convite enviado" | "Convite expirado" | "Desativado";

export type LinhaAcesso = {
	tipo: "membro" | "convite";
	id: string;
	nome: string;
	email: string;
	perfil: Perfil;
	areas: Area[];
	horasSemana: number;
	situacao: SituacaoAcesso;
	/** Datas cruas: a tela formata ("Último acesso hoje, 9:12", "Expira em 7 dias"…). */
	ultimoAcessoEm: Date | null;
	desativadoEm: Date | null;
	expiraEm: Date | null;
	enviadoEm: Date | null;
	criativosEmAndamento: number;
	euMesmo: boolean;
};

export async function listarAcessos(ator: AtorEquipe): Promise<LinhaAcesso[]> {
	garantir(ator, "equipe.gerenciar", "Só a Direção vê os acessos da equipe.");
	const emAndamento = db
		.select({ responsavelId: criativo.responsavelId, n: sql<number>`count(*)::int`.as("n") })
		.from(criativo)
		.where(and(ne(criativo.status, "concluido"), isNull(criativo.excluidoEm)))
		.groupBy(criativo.responsavelId)
		.as("em_andamento");
	const membros = await db
		.select({ m: membro, email: user.email, n: emAndamento.n })
		.from(membro)
		.innerJoin(user, eq(user.id, membro.userId))
		.leftJoin(emAndamento, eq(emAndamento.responsavelId, membro.id))
		.orderBy(asc(membro.nome));
	const convites = await db.select().from(convite).where(eq(convite.status, "pendente")).orderBy(asc(convite.nome));
	const agora = new Date();
	const ordem: Record<SituacaoAcesso, number> = {
		Ativo: 0,
		"Convite enviado": 1,
		"Convite expirado": 2,
		Desativado: 3,
	};
	return [
		...membros.map(({ m, email, n }) => ({
			tipo: "membro" as const,
			id: m.id,
			nome: m.nome,
			email,
			perfil: m.perfil,
			areas: m.areas,
			horasSemana: m.horasSemana,
			situacao: (m.ativo ? "Ativo" : "Desativado") as SituacaoAcesso,
			ultimoAcessoEm: m.ultimoAcessoEm,
			desativadoEm: m.desativadoEm,
			expiraEm: null,
			enviadoEm: null,
			criativosEmAndamento: n ?? 0,
			euMesmo: m.id === ator.membroId,
		})),
		...convites.map((c) => ({
			tipo: "convite" as const,
			id: c.id,
			nome: c.nome,
			email: c.email,
			perfil: c.perfil,
			areas: c.areas,
			horasSemana: c.horasSemana,
			situacao: (c.expiraEm > agora ? "Convite enviado" : "Convite expirado") as SituacaoAcesso,
			ultimoAcessoEm: null,
			desativadoEm: null,
			expiraEm: c.expiraEm,
			enviadoEm: c.enviadoEm,
			criativosEmAndamento: 0,
			euMesmo: false,
		})),
	].sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Pessoas ativas para o seletor "Passar para", com as da mesma área primeiro. */
export async function pessoasParaRepasse(membroId: string) {
	const m = await membroPorId(membroId);
	const ativos = await db
		.select({ id: membro.id, nome: membro.nome, areas: membro.areas })
		.from(membro)
		.where(and(eq(membro.ativo, true), ne(membro.id, membroId)))
		.orderBy(asc(membro.nome));
	const mesmaArea = (areas: Area[]) => areas.some((a) => m.areas.includes(a));
	return ativos
		.sort((a, b) => Number(mesmaArea(b.areas)) - Number(mesmaArea(a.areas)))
		.map((p) => ({
			id: p.id,
			rotulo: [p.nome, p.areas.map((a) => ROTULO_AREA[a]).join(", ")].filter(Boolean).join(" · "),
		}));
}

/** Projetos ativos para "Projetos para começar" no convite. */
export async function projetosParaConvite() {
	const linhas = await db
		.select({ id: projeto.id, nome: projeto.nome, cliente: cliente.nome })
		.from(projeto)
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(and(eq(projeto.status, "ativo"), isNull(projeto.excluidoEm), ne(cliente.status, "arquivado")))
		.orderBy(asc(cliente.nome), asc(projeto.nome));
	return linhas.map((p) => ({ id: p.id, rotulo: `${p.nome} · ${p.cliente}` }));
}
