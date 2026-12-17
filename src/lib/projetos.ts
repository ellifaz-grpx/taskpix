import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
	acessoRevelado,
	auditoria,
	cliente,
	configuracao,
	criativo,
	criativoTransicao,
	liberacao,
	membro,
	pauta,
	projeto,
	projetoAcesso,
	projetoMembro,
} from "@/db/schema";
import { cifrar, decifrar } from "@/lib/cifra";
import { ErroDeRegra } from "@/lib/erros";
import {
	Acesso,
	Briefing,
	type DadosAcesso,
	type DadosPauta,
	type DadosProjeto,
	Pauta,
	Projeto,
	primeiraMensagem,
} from "@/lib/esquemas";
import type { Perfil, StatusCliente, StatusCriativo } from "@/lib/fluxo";
import { faseDaPauta } from "@/lib/fluxo";
import { isoDoDia } from "@/lib/formato";
import { avisarDirecao } from "@/lib/pautas";
import { garantir, pode, podeVerAcessos } from "@/lib/permissoes";
import {
	type CriativoParaSaude,
	calcularSaude,
	METAS_PADRAO,
	type Metas,
	type PautaParaSaude,
	type ResultadoSaude,
} from "@/lib/saude";
import { motivoSemNovaPauta } from "@/lib/status-cliente";

export type AtorRegra = { membroId: string; perfil: Perfil };

/** Dias que um item excluído fica na lixeira antes do job apagar de vez. */
export const DIAS_LIXEIRA = 30;

// ── Saúde ──────────────────────────────────────────────────────────────

export async function metasDeSaude(): Promise<Metas> {
	const linhas = await db
		.select()
		.from(configuracao)
		.where(inArray(configuracao.chave, ["meta.pontualidade", "saude.risco_pontualidade", "saude.risco_atraso_dias"]));
	const v = (k: string, padrao: number) => {
		const x = Number(linhas.find((l) => l.chave === k)?.valor);
		return Number.isFinite(x) ? x : padrao;
	};
	return {
		pontualidade: v("meta.pontualidade", METAS_PADRAO.pontualidade),
		riscoPontualidade: v("saude.risco_pontualidade", METAS_PADRAO.riscoPontualidade),
		riscoAtrasoDias: v("saude.risco_atraso_dias", METAS_PADRAO.riscoAtrasoDias),
	};
}

type DadosDeSaude = {
	pautas: Map<string, (PautaParaSaude & { id: string })[]>;
	criativos: Map<string, (CriativoParaSaude & { pautaId: string })[]>;
};

async function dadosDeSaude(projetoIds: string[]): Promise<DadosDeSaude> {
	const pautas = new Map<string, (PautaParaSaude & { id: string })[]>();
	const criativos = new Map<string, (CriativoParaSaude & { pautaId: string })[]>();
	if (!projetoIds.length) return { pautas, criativos };
	const ps = await db
		.select({
			id: pauta.id,
			projetoId: pauta.projetoId,
			prazo: pauta.prazo,
			status: pauta.status,
			concluidaEm: pauta.concluidaEm,
		})
		.from(pauta)
		.where(and(inArray(pauta.projetoId, projetoIds), isNull(pauta.excluidoEm)));
	for (const p of ps) {
		const l = pautas.get(p.projetoId) ?? [];
		l.push({ ...p, concluidaNoDia: p.concluidaEm ? isoDoDia(p.concluidaEm) : null });
		pautas.set(p.projetoId, l);
	}
	// Envio ao portal = transição para Aprovação. Ajuste pendente = último ajuste do cliente depois do último envio.
	const ultimoEnvio = sql<Date | null>`max(${criativoTransicao.em}) filter (where ${criativoTransicao.para} = 'aprovacao')`;
	const ultimoAjuste = sql<Date | null>`max(${criativoTransicao.em}) filter (where ${criativoTransicao.tipo} = 'ajuste_cliente')`;
	const cs = await db
		.select({
			projetoId: pauta.projetoId,
			pautaId: criativo.pautaId,
			prazo: criativo.prazo,
			status: criativo.status,
			ultimoEnvio: ultimoEnvio.mapWith((v) => (v ? new Date(v) : null)),
			ultimoAjuste: ultimoAjuste.mapWith((v) => (v ? new Date(v) : null)),
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.leftJoin(criativoTransicao, eq(criativoTransicao.criativoId, criativo.id))
		.where(and(inArray(pauta.projetoId, projetoIds), isNull(pauta.excluidoEm), isNull(criativo.excluidoEm)))
		.groupBy(criativo.id, pauta.projetoId);
	for (const c of cs) {
		const l = criativos.get(c.projetoId) ?? [];
		l.push({
			pautaId: c.pautaId,
			prazo: c.prazo,
			status: c.status,
			enviadoAoPortal: Boolean(c.ultimoEnvio),
			teveAjuste: Boolean(c.ultimoAjuste),
			ajustePendente: Boolean(c.ultimoAjuste && (!c.ultimoEnvio || c.ultimoAjuste > c.ultimoEnvio)),
		});
		criativos.set(c.projetoId, l);
	}
	return { pautas, criativos };
}

/** Saúde de vários projetos de uma vez (lista de Clientes, portfólios). */
export async function saudesDosProjetos(projetos: { id: string; prazo: string | null }[]) {
	const [dados, metas] = await Promise.all([dadosDeSaude(projetos.map((p) => p.id)), metasDeSaude()]);
	const hoje = isoDoDia(new Date());
	return new Map<string, ResultadoSaude>(
		projetos.map((p) => [
			p.id,
			calcularSaude({
				hoje,
				prazoProjeto: p.prazo,
				pautas: dados.pautas.get(p.id) ?? [],
				criativos: dados.criativos.get(p.id) ?? [],
				metas,
			}),
		]),
	);
}

// ── Acesso ao projeto ──────────────────────────────────────────────────

async function projetoComCliente(projetoId: string) {
	const [p] = await db
		.select({
			id: projeto.id,
			clienteId: projeto.clienteId,
			gestorId: projeto.gestorId,
			excluidoEm: projeto.excluidoEm,
			statusCliente: cliente.status,
			nomeCliente: cliente.nome,
		})
		.from(projeto)
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(projeto.id, projetoId));
	if (!p) throw new ErroDeRegra("Projeto não encontrado.");
	return p;
}

export async function ehMembroDoProjeto(projetoId: string, membroId: string) {
	const [r] = await db
		.select({ ok: sql<number>`1` })
		.from(projeto)
		.leftJoin(projetoMembro, and(eq(projetoMembro.projetoId, projeto.id), eq(projetoMembro.membroId, membroId)))
		.where(
			and(eq(projeto.id, projetoId), sql`(${projeto.gestorId} = ${membroId} or ${projetoMembro.membroId} is not null)`),
		);
	return Boolean(r);
}

async function garantirVerAcessos(ator: AtorRegra, projetoId: string) {
	const membro = ator.perfil === "colaborador" ? await ehMembroDoProjeto(projetoId, ator.membroId) : true;
	if (!podeVerAcessos(ator.perfil, membro)) {
		throw new ErroDeRegra("As senhas deste projeto ficam visíveis só para a equipe do projeto.");
	}
}

function exigirNaoArquivado(status: StatusCliente) {
	if (status === "arquivado") throw new ErroDeRegra("Cliente arquivado: projeto apenas para consulta.");
}

// ── Projeto ────────────────────────────────────────────────────────────

export async function salvarProjeto(ator: AtorRegra, projetoId: string | null, dados: DadosProjeto) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores criam projetos.");
	const r = Projeto.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const { status, ...v } = r.data;
	const [c] = await db
		.select({ status: cliente.status, excluidoEm: cliente.excluidoEm })
		.from(cliente)
		.where(eq(cliente.id, v.clienteId));
	if (!c) throw new ErroDeRegra("Cliente não encontrado.");
	if (c.excluidoEm) throw new ErroDeRegra("Este cliente está na lixeira. Restaure o cliente antes.");
	if (projetoId) {
		const atual = await projetoComCliente(projetoId);
		exigirNaoArquivado(atual.statusCliente);
		await db
			.update(projeto)
			.set({ ...v, ...(status ? { status } : {}) })
			.where(eq(projeto.id, projetoId));
		return { id: projetoId };
	}
	exigirNaoArquivado(c.status);
	const [novo] = await db
		.insert(projeto)
		.values({ ...v, gestorId: v.gestorId ?? ator.membroId })
		.returning({ id: projeto.id });
	const id = (novo as { id: string }).id;
	// Quem cria entra na equipe; o gestor também.
	const equipe = [...new Set([ator.membroId, v.gestorId ?? ator.membroId])];
	await db
		.insert(projetoMembro)
		.values(equipe.map((membroId) => ({ projetoId: id, membroId })))
		.onConflictDoNothing();
	return { id };
}

export async function salvarBriefing(ator: AtorRegra, projetoId: string, dados: z.input<typeof Briefing>) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores editam o briefing.");
	const r = Briefing.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	exigirNaoArquivado((await projetoComCliente(projetoId)).statusCliente);
	const limpo = Object.fromEntries(Object.entries(r.data).filter(([, x]) => x)) as Record<string, string>;
	await db.update(projeto).set({ briefing: limpo }).where(eq(projeto.id, projetoId));
}

export async function adicionarMembro(ator: AtorRegra, projetoId: string, membroId: string) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores montam a equipe do projeto.");
	await projetoComCliente(projetoId);
	const [m] = await db.select({ ativo: membro.ativo }).from(membro).where(eq(membro.id, membroId));
	if (!m?.ativo) throw new ErroDeRegra("Pessoa não encontrada ou desativada.");
	await db.insert(projetoMembro).values({ projetoId, membroId }).onConflictDoNothing();
	await db.insert(auditoria).values({
		membroId: ator.membroId,
		entidade: "projeto",
		entidadeId: projetoId,
		acao: "membro_adicionado",
		dados: { membroId },
	});
}

export async function removerMembro(ator: AtorRegra, projetoId: string, membroId: string) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores montam a equipe do projeto.");
	const p = await projetoComCliente(projetoId);
	if (p.gestorId === membroId) throw new ErroDeRegra("Essa pessoa é a gestora do projeto. Troque o gestor antes.");
	await db
		.delete(projetoMembro)
		.where(and(eq(projetoMembro.projetoId, projetoId), eq(projetoMembro.membroId, membroId)));
	await db.insert(auditoria).values({
		membroId: ator.membroId,
		entidade: "projeto",
		entidadeId: projetoId,
		acao: "membro_removido",
		dados: { membroId },
	});
}

/** Excluir manda para a lixeira (30 dias). */
export async function excluirProjeto(ator: AtorRegra, projetoId: string) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores excluem projetos.");
	await db
		.update(projeto)
		.set({ excluidoEm: new Date(), excluidoPor: ator.membroId })
		.where(and(eq(projeto.id, projetoId), isNull(projeto.excluidoEm)));
}

export async function restaurarProjeto(ator: AtorRegra, projetoId: string) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores restauram projetos.");
	const [c] = await db
		.select({ excluidoEm: cliente.excluidoEm })
		.from(projeto)
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(projeto.id, projetoId));
	if (!c) throw new ErroDeRegra("Projeto não encontrado.");
	if (c.excluidoEm)
		throw new ErroDeRegra("O cliente deste projeto está na lixeira. Restaure o cliente, e o projeto volta junto.");
	await db.update(projeto).set({ excluidoEm: null, excluidoPor: null }).where(eq(projeto.id, projetoId));
}

// ── Pautas ─────────────────────────────────────────────────────────────

/**
 * Cria a pauta vazia.
 * - Cliente Bloqueado ou Arquivado: não cria.
 * - Cliente Inadimplente: criada pela Direção já nasce liberada; por outra pessoa nasce "aguardando_direcao"
 *   com um pedido de liberação (a Direção decide na tela de Liberação, Etapa 3).
 */
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function criarPauta(
	ator: AtorRegra,
	projetoId: string,
	dados: DadosPauta,
	/** Passo extra na mesma transação (ex.: criativos vindos de um modelo de pauta). */
	depois?: (tx: Tx, pautaId: string) => Promise<void>,
) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores criam pautas.");
	const r = Pauta.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const p = await projetoComCliente(projetoId);
	if (p.excluidoEm) throw new ErroDeRegra("Este projeto está na lixeira.");
	const motivo = motivoSemNovaPauta(p.statusCliente);
	if (motivo) throw new ErroDeRegra(motivo);
	const { motivoLiberacao, pedirLiberacao, ...v } = r.data;
	const inadimplente = p.statusCliente === "inadimplente";
	const daDirecao = pode(ator.perfil, "pauta.liberar");
	const criada = await db.transaction(async (tx) => {
		const [nova] = await tx
			.insert(pauta)
			.values({
				...v,
				projetoId,
				criadoPor: ator.membroId,
				status: inadimplente && !daDirecao ? "aguardando_direcao" : "ativa",
				liberadaEm: inadimplente && daDirecao ? new Date() : null,
			})
			.returning({ id: pauta.id, status: pauta.status });
		const n = nova as { id: string; status: "aguardando_direcao" | "ativa" | "concluida" };
		const pediu = n.status === "aguardando_direcao" && pedirLiberacao !== false;
		if (pediu) {
			await tx.insert(liberacao).values({ pautaId: n.id, pedidoPor: ator.membroId, motivo: motivoLiberacao ?? null });
		}
		if (depois) await depois(tx, n.id);
		return { ...n, pediu, titulo: v.titulo };
	});
	if (criada.pediu) {
		const [eu] = await db
			.select({ nome: membro.nome, apelido: membro.apelido })
			.from(membro)
			.where(eq(membro.id, ator.membroId));
		await avisarDirecao(
			{ membroId: ator.membroId, nome: eu?.apelido || eu?.nome || "Alguém" },
			criada.id,
			criada.titulo,
			p.nomeCliente,
		);
	}
	return { id: criada.id, status: criada.status, pediu: criada.pediu };
}

async function pautaDoProjeto(pautaId: string) {
	const [x] = await db
		.select({ id: pauta.id, projetoId: pauta.projetoId, excluidoEm: pauta.excluidoEm, statusCliente: cliente.status })
		.from(pauta)
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(pauta.id, pautaId));
	if (!x) throw new ErroDeRegra("Pauta não encontrada.");
	return x;
}

export async function editarPauta(ator: AtorRegra, pautaId: string, dados: DadosPauta) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores editam pautas.");
	const r = Pauta.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const x = await pautaDoProjeto(pautaId);
	exigirNaoArquivado(x.statusCliente);
	if (x.excluidoEm) throw new ErroDeRegra("Restaure a pauta antes de editar.");
	const { motivoLiberacao: _m, ...v } = r.data;
	await db.update(pauta).set(v).where(eq(pauta.id, pautaId));
	return { projetoId: x.projetoId };
}

export async function excluirPauta(ator: AtorRegra, pautaId: string) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores excluem pautas.");
	const x = await pautaDoProjeto(pautaId);
	await db
		.update(pauta)
		.set({ excluidoEm: new Date(), excluidoPor: ator.membroId })
		.where(and(eq(pauta.id, pautaId), isNull(pauta.excluidoEm)));
	return { projetoId: x.projetoId };
}

export async function restaurarPauta(ator: AtorRegra, pautaId: string) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores restauram pautas.");
	const x = await pautaDoProjeto(pautaId);
	await db.update(pauta).set({ excluidoEm: null, excluidoPor: null }).where(eq(pauta.id, pautaId));
	return { projetoId: x.projetoId };
}

/** Apagar de vez antes dos 30 dias: só a Direção, e só o que já está na lixeira. */
export async function apagarPautaDeVez(ator: AtorRegra, pautaId: string) {
	garantir(ator, "lixeira.apagar_antes", "Só a Direção apaga da lixeira antes de 30 dias.");
	const x = await pautaDoProjeto(pautaId);
	if (!x.excluidoEm) throw new ErroDeRegra("Exclua a pauta antes de apagar de vez.");
	await db.delete(pauta).where(and(eq(pauta.id, pautaId), isNotNull(pauta.excluidoEm)));
	await db.insert(auditoria).values({
		membroId: ator.membroId,
		entidade: "pauta",
		entidadeId: pautaId,
		acao: "apagada_de_vez",
		dados: { projetoId: x.projetoId },
	});
	return { projetoId: x.projetoId };
}

// ── Senhas e acessos ───────────────────────────────────────────────────

export async function listarAcessosDoProjeto(ator: AtorRegra, projetoId: string) {
	await garantirVerAcessos(ator, projetoId);
	return db
		.select({
			id: projetoAcesso.id,
			servico: projetoAcesso.servico,
			login: projetoAcesso.login,
			url: projetoAcesso.url,
			nota: projetoAcesso.nota,
			temSenha: sql<boolean>`${projetoAcesso.senhaCifrada} is not null`,
		})
		.from(projetoAcesso)
		.where(and(eq(projetoAcesso.projetoId, projetoId), isNull(projetoAcesso.excluidoEm)))
		.orderBy(asc(projetoAcesso.servico));
}

export async function salvarAcesso(ator: AtorRegra, projetoId: string, dados: DadosAcesso) {
	await garantirVerAcessos(ator, projetoId);
	const r = Acesso.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	exigirNaoArquivado((await projetoComCliente(projetoId)).statusCliente);
	const { id, senha, ...v } = r.data;
	const senhaCifrada = senha ? cifrar(senha) : undefined;
	if (id) {
		const [a] = await db
			.update(projetoAcesso)
			.set({ ...v, ...(senhaCifrada ? { senhaCifrada } : {}) })
			.where(and(eq(projetoAcesso.id, id), eq(projetoAcesso.projetoId, projetoId), isNull(projetoAcesso.excluidoEm)))
			.returning({ id: projetoAcesso.id });
		if (!a) throw new ErroDeRegra("Acesso não encontrado.");
		return a;
	}
	const [a] = await db
		.insert(projetoAcesso)
		.values({ ...v, projetoId, senhaCifrada: senhaCifrada ?? null, criadoPor: ator.membroId })
		.returning({ id: projetoAcesso.id });
	return a as { id: string };
}

/** Revela a senha e grava quem revelou e quando. Copiar também passa por aqui. */
export async function revelarSenha(ator: AtorRegra, acessoId: string) {
	const [a] = await db
		.select({ projetoId: projetoAcesso.projetoId, senhaCifrada: projetoAcesso.senhaCifrada })
		.from(projetoAcesso)
		.where(and(eq(projetoAcesso.id, acessoId), isNull(projetoAcesso.excluidoEm)));
	if (!a) throw new ErroDeRegra("Acesso não encontrado.");
	await garantirVerAcessos(ator, a.projetoId);
	if (!a.senhaCifrada) throw new ErroDeRegra("Este acesso não tem senha guardada.");
	await db.insert(acessoRevelado).values({ acessoId, por: ator.membroId });
	return decifrar(a.senhaCifrada);
}

export async function excluirAcesso(ator: AtorRegra, acessoId: string) {
	const [a] = await db
		.select({ projetoId: projetoAcesso.projetoId })
		.from(projetoAcesso)
		.where(eq(projetoAcesso.id, acessoId));
	if (!a) throw new ErroDeRegra("Acesso não encontrado.");
	await garantirVerAcessos(ator, a.projetoId);
	await db
		.update(projetoAcesso)
		.set({ excluidoEm: new Date(), excluidoPor: ator.membroId })
		.where(eq(projetoAcesso.id, acessoId));
}

export async function historicoDeRevelacoes(ator: AtorRegra, projetoId: string) {
	await garantirVerAcessos(ator, projetoId);
	return db
		.select({ servico: projetoAcesso.servico, por: membro.nome, em: acessoRevelado.em })
		.from(acessoRevelado)
		.innerJoin(projetoAcesso, eq(projetoAcesso.id, acessoRevelado.acessoId))
		.innerJoin(membro, eq(membro.id, acessoRevelado.por))
		.where(eq(projetoAcesso.projetoId, projetoId))
		.orderBy(desc(acessoRevelado.em))
		.limit(20);
}

// ── Leitura ────────────────────────────────────────────────────────────

export type LinhaProjeto = {
	id: string;
	nome: string;
	descricao: string | null;
	gestorId: string | null;
	cliente: { id: string; nome: string; status: StatusCliente; logoUrl: string | null };
	status: "ativo" | "pausado" | "concluido";
	inicio: string | null;
	prazo: string | null;
	saude: ResultadoSaude;
	equipe: { id: string; nome: string; fotoUrl: string | null }[];
	excluidoEm: Date | null;
};

export async function listarProjetos(
	filtro: { clienteId?: string; excluidos?: boolean } = {},
): Promise<LinhaProjeto[]> {
	const ps = await db
		.select({
			id: projeto.id,
			nome: projeto.nome,
			descricao: projeto.descricao,
			gestorId: projeto.gestorId,
			status: projeto.status,
			inicio: projeto.inicio,
			prazo: projeto.prazo,
			excluidoEm: projeto.excluidoEm,
			clienteId: cliente.id,
			clienteNome: cliente.nome,
			clienteStatus: cliente.status,
			clienteLogo: cliente.logoUrl,
		})
		.from(projeto)
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(
			and(
				filtro.excluidos ? isNotNull(projeto.excluidoEm) : isNull(projeto.excluidoEm),
				filtro.clienteId ? eq(projeto.clienteId, filtro.clienteId) : ne(cliente.status, "arquivado"),
				// Projetos de cliente na lixeira voltam junto com o cliente: não aparecem soltos.
				filtro.clienteId ? undefined : isNull(cliente.excluidoEm),
			),
		)
		.orderBy(asc(projeto.prazo));
	const ids = ps.map((p) => p.id);
	const [saudes, equipes] = await Promise.all([
		saudesDosProjetos(ps),
		ids.length
			? db
					.select({
						projetoId: projetoMembro.projetoId,
						id: membro.id,
						nome: membro.nome,
						apelido: membro.apelido,
						fotoUrl: membro.fotoUrl,
					})
					.from(projetoMembro)
					.innerJoin(membro, eq(membro.id, projetoMembro.membroId))
					.where(inArray(projetoMembro.projetoId, ids))
					.orderBy(asc(membro.nome))
			: Promise.resolve([]),
	]);
	return ps.map((p) => ({
		id: p.id,
		nome: p.nome,
		descricao: p.descricao,
		gestorId: p.gestorId,
		status: p.status,
		inicio: p.inicio,
		prazo: p.prazo,
		excluidoEm: p.excluidoEm,
		cliente: { id: p.clienteId, nome: p.clienteNome, status: p.clienteStatus, logoUrl: p.clienteLogo },
		saude: saudes.get(p.id) as ResultadoSaude,
		equipe: equipes
			.filter((e) => e.projetoId === p.id)
			.map((e) => ({ id: e.id, nome: e.apelido || e.nome, fotoUrl: e.fotoUrl })),
	}));
}

export type PautaDoProjeto = {
	id: string;
	titulo: string;
	prazo: string | null;
	status: "aguardando_direcao" | "ativa" | "concluida";
	briefing: string | null;
	excluidoEm: Date | null;
	interna: boolean;
	criativos: number;
	tipos: string[];
	responsaveis: string[];
	fase: ReturnType<typeof faseDaPauta> | null;
};

export async function projetoCompleto(ator: AtorRegra, projetoId: string) {
	const [p] = await db
		.select({
			projeto,
			cliente: {
				id: cliente.id,
				nome: cliente.nome,
				status: cliente.status,
				logoUrl: cliente.logoUrl,
				excluidoEm: cliente.excluidoEm,
				driveUrl: cliente.driveUrl,
			},
		})
		.from(projeto)
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(projeto.id, projetoId));
	if (!p) return null;

	const [saudes, equipe, pautas, criativos] = await Promise.all([
		saudesDosProjetos([p.projeto]),
		db
			.select({
				id: membro.id,
				nome: membro.nome,
				apelido: membro.apelido,
				perfil: membro.perfil,
				areas: membro.areas,
				fotoUrl: membro.fotoUrl,
			})
			.from(projetoMembro)
			.innerJoin(membro, eq(membro.id, projetoMembro.membroId))
			.where(eq(projetoMembro.projetoId, projetoId))
			.orderBy(asc(membro.nome)),
		db
			.select({
				id: pauta.id,
				titulo: pauta.titulo,
				prazo: pauta.prazo,
				status: pauta.status,
				briefing: pauta.briefing,
				excluidoEm: pauta.excluidoEm,
				interna: pauta.interna,
			})
			.from(pauta)
			.where(eq(pauta.projetoId, projetoId))
			.orderBy(desc(pauta.interna), asc(pauta.prazo), asc(pauta.criadoEm)),
		db
			.select({
				pautaId: criativo.pautaId,
				tipo: criativo.tipo,
				status: criativo.status,
				responsavel: membro.nome,
				apelido: membro.apelido,
				responsavelId: criativo.responsavelId,
			})
			.from(criativo)
			.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
			.leftJoin(membro, eq(membro.id, criativo.responsavelId))
			.where(and(eq(pauta.projetoId, projetoId), isNull(criativo.excluidoEm))),
	]);

	const ehMembro = p.projeto.gestorId === ator.membroId || equipe.some((e) => e.id === ator.membroId);
	const pautasComCriativos: PautaDoProjeto[] = pautas.map((x) => {
		const cs = criativos.filter((c) => c.pautaId === x.id);
		return {
			...x,
			criativos: cs.length,
			tipos: [...new Set(cs.map((c) => c.tipo))],
			responsaveis: [...new Set(cs.flatMap((c) => (c.responsavel ? [c.apelido || c.responsavel] : [])))],
			fase: cs.length ? faseDaPauta(cs.map((c) => c.status as StatusCriativo)) : null,
		};
	});
	const pautasPorPessoa = new Map<string, number>();
	for (const c of criativos) {
		if (!c.responsavelId || c.status === "concluido") continue;
		const ativas = pautas.find((x) => x.id === c.pautaId && !x.excluidoEm);
		if (ativas) pautasPorPessoa.set(`${c.responsavelId}:${c.pautaId}`, 1);
	}
	const contarPautas = (membroId: string) =>
		[...pautasPorPessoa.keys()].filter((k) => k.startsWith(`${membroId}:`)).length;

	return {
		projeto: p.projeto,
		cliente: p.cliente,
		saude: saudes.get(projetoId) as ResultadoSaude,
		equipe: equipe.map((e) => ({ ...e, pautas: contarPautas(e.id) })),
		pautas: pautasComCriativos,
		aguardandoAprovacao: criativos.filter(
			(c) => c.status === "aprovacao" && pautas.some((x) => x.id === c.pautaId && !x.excluidoEm),
		).length,
		ehMembro,
		podeVerSenhas: podeVerAcessos(ator.perfil, ehMembro),
	};
}

export const IdProjeto = z.uuid();
