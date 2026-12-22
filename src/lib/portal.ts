import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
	arquivo,
	cliente,
	clienteContato,
	comentario,
	criativo,
	criativoTransicao,
	lista,
	pauta,
	portalDecisao,
	portalLink,
	portalLinkVersao,
	projeto,
	versao,
} from "@/db/schema";
import { urlDeVisualizacao } from "@/lib/armazenamento";
import { cifrar, decifrar, gerarToken, hashDoToken } from "@/lib/cifra";
import { opcaoDoPortal, regra } from "@/lib/configuracoes";
import { emailLembretePortal } from "@/lib/email/modelos";
import { ErroDeRegra } from "@/lib/erros";
import { Ancora, primeiraMensagem } from "@/lib/esquemas";
import { enfileirarEmail } from "@/lib/fila";
import {
	type Ator,
	etapaDepoisDoPortal,
	movimentoDoPortal,
	rotuloDaEtapa,
	type StatusCriativo,
	statusDaEtapa,
	type TipoCriativo,
} from "@/lib/fluxo";
import { plural } from "@/lib/formato";
import { notificar } from "@/lib/notificacoes";
import { garantir } from "@/lib/permissoes";

/** Portal de aprovação (docs/01-dominio.md → Portal). Um link por pauta, válido por 30 dias. */

const DIA = 24 * 60 * 60 * 1000;
const urlBase = () => process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
export const urlDoPortal = (token: string) => `${urlBase()}/p/${token}`;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Ex = Tx | typeof db;

// ── Pauta e o que está pronto para ir ao portal ───────────────────────

async function pautaComCliente(ex: Ex, pautaId: string) {
	const [p] = await ex
		.select({
			id: pauta.id,
			titulo: pauta.titulo,
			prazo: pauta.prazo,
			status: pauta.status,
			liberadaEm: pauta.liberadaEm,
			excluidoEm: pauta.excluidoEm,
			projetoId: projeto.id,
			gestorId: projeto.gestorId,
			projetoExcluido: projeto.excluidoEm,
			clienteId: cliente.id,
			cliente: cliente.nome,
			statusCliente: cliente.status,
			clienteExcluido: cliente.excluidoEm,
			logoUrl: cliente.logoUrl,
			instagram: cliente.instagram,
		})
		.from(pauta)
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(pauta.id, pautaId));
	return p ?? null;
}

type PautaComCliente = NonNullable<Awaited<ReturnType<typeof pautaComCliente>>>;

/** Por que esta pauta não pode ir ao portal agora (null = pode). */
export function motivoSemPortal(p: PautaComCliente): string | null {
	if (p.excluidoEm || p.projetoExcluido || p.clienteExcluido) return "Esta pauta está na lixeira.";
	if (p.statusCliente === "arquivado") return "Cliente arquivado: projeto só para consulta.";
	if (p.statusCliente === "bloqueado") return "Cliente bloqueado: não dá para enviar ao portal.";
	if (p.status === "aguardando_direcao") return "Esta pauta aguarda o ok da Direção.";
	if (p.statusCliente === "inadimplente" && !p.liberadaEm)
		return "Cliente inadimplente: peça o ok da Direção para enviar esta pauta ao portal.";
	return null;
}

/** Última versão de cada criativo em Aprovação, com o motivo quando ela não pode ir. */
async function prontosParaEnviar(ex: Ex, pautaId: string) {
	const cs = await ex
		.select({ id: criativo.id, nome: criativo.nome })
		.from(criativo)
		.where(and(eq(criativo.pautaId, pautaId), eq(criativo.status, "aprovacao"), isNull(criativo.excluidoEm)))
		.orderBy(asc(criativo.prazo), asc(criativo.nome));
	if (!cs.length) return [];
	const vs = await ex
		.selectDistinctOn([versao.criativoId], { id: versao.id, criativoId: versao.criativoId, numero: versao.numero })
		.from(versao)
		.where(
			inArray(
				versao.criativoId,
				cs.map((c) => c.id),
			),
		)
		.orderBy(versao.criativoId, desc(versao.numero));
	const ultima = new Map(vs.map((v) => [v.criativoId, v]));
	const vIds = vs.map((v) => v.id);
	const agora = new Date();
	const [decididas, comPeca, noPortal] = vIds.length
		? await Promise.all([
				ex
					.select({ versaoId: portalDecisao.versaoId })
					.from(portalDecisao)
					.where(inArray(portalDecisao.versaoId, vIds)),
				ex
					.select({ versaoId: arquivo.versaoId })
					.from(arquivo)
					.where(and(inArray(arquivo.versaoId, vIds), isNull(arquivo.excluidoEm))),
				ex
					.select({ versaoId: portalLinkVersao.versaoId })
					.from(portalLinkVersao)
					.innerJoin(portalLink, eq(portalLink.id, portalLinkVersao.portalLinkId))
					.where(
						and(
							inArray(portalLinkVersao.versaoId, vIds),
							isNull(portalLink.revogadoEm),
							gt(portalLink.expiraEm, agora),
						),
					),
			])
		: [[], [], []];
	const jaNoPortal = new Set(noPortal.map((d) => d.versaoId));
	const jaDecidida = new Set(decididas.map((d) => d.versaoId));
	const temPeca = new Set(comPeca.map((d) => d.versaoId));
	return cs.map((c) => {
		const v = ultima.get(c.id);
		const motivo = !v
			? "Crie a v1 com a peça final antes de enviar."
			: jaDecidida.has(v.id)
				? `A v${v.numero} já foi revisada pelo cliente. Crie a v${v.numero + 1} com o ajuste.`
				: !temPeca.has(v.id)
					? `Envie a peça final da v${v.numero}.`
					: null;
		return {
			criativoId: c.id,
			nome: c.nome,
			versaoId: v?.id ?? null,
			numero: v?.numero ?? null,
			motivo,
			noPortal: !!v && !motivo && jaNoPortal.has(v.id),
		};
	});
}

async function linkAtivo(ex: Ex, pautaId: string, agora = new Date()) {
	const [l] = await ex
		.select()
		.from(portalLink)
		.where(and(eq(portalLink.pautaId, pautaId), isNull(portalLink.revogadoEm), gt(portalLink.expiraEm, agora)))
		.orderBy(desc(portalLink.criadoEm))
		.limit(1);
	return l ?? null;
}

async function contatoPrincipal(ex: Ex, clienteId: string) {
	const [c] = await ex
		.select({ nome: clienteContato.nome, email: clienteContato.email })
		.from(clienteContato)
		.where(and(eq(clienteContato.clienteId, clienteId), isNull(clienteContato.excluidoEm)))
		.orderBy(desc(clienteContato.principal), asc(clienteContato.nome))
		.limit(1);
	return c?.email ? { nome: c.nome, email: c.email } : null;
}

// ── Enviar ao portal (equipe) ──────────────────────────────────────────

/**
 * Coloca no portal a última versão de cada criativo em Aprovação e devolve o link para a equipe copiar.
 * Nada é mandado ao cliente: quem copia manda pelo canal que quiser.
 * Reaproveita o link ativo da pauta (com criativo novo, renova os 30 dias); sem link ativo, cria um novo.
 * Com `criativoId` (copiado de dentro do criativo), recusa se aquele criativo não puder ir.
 */
export async function enviarAoPortal(ator: Ator, pautaId: string, criativoId?: string) {
	garantir(ator, "criativo.atribuir");
	const agora = new Date();
	const validade = await regra("portal.validade_dias");
	const r = await db.transaction(async (tx) => {
		const p = await pautaComCliente(tx, pautaId);
		if (!p) throw new ErroDeRegra("Pauta não encontrada.");
		const motivo = motivoSemPortal(p);
		if (motivo) throw new ErroDeRegra(motivo);
		const todos = await prontosParaEnviar(tx, pautaId);
		if (criativoId) {
			const este = todos.find((x) => x.criativoId === criativoId);
			if (!este) throw new ErroDeRegra("Este criativo não está em Aprovação.");
			if (este.motivo) throw new ErroDeRegra(este.motivo);
		}
		const lista = todos.filter((x) => !x.noPortal);
		const vao = lista.filter((x) => !x.motivo);
		const pulados = lista.filter((x) => x.motivo);
		let link = await linkAtivo(tx, pautaId, agora);
		if (!vao.length) {
			// Tudo o que pode ir já está no link: só devolve o mesmo.
			if (link && todos.some((x) => x.noPortal))
				return { token: decifrar(link.tokenCifrado), expiraEm: link.expiraEm, vao, pulados };
			const comMotivo = lista.find((x) => x.motivo);
			throw new ErroDeRegra(
				comMotivo
					? `Nenhum criativo pronto. ${comMotivo.nome}: ${comMotivo.motivo}`
					: "Nenhum criativo em Aprovação nesta pauta. Envie os criativos para aprovação antes.",
			);
		}
		const expiraEm = new Date(agora.getTime() + validade * DIA);
		let token: string;
		if (link) {
			token = decifrar(link.tokenCifrado);
			[link] = await tx
				.update(portalLink)
				.set({ expiraEm, enviadoEm: agora, ultimoLembreteEm: null })
				.where(eq(portalLink.id, link.id))
				.returning();
		} else {
			token = gerarToken();
			[link] = await tx
				.insert(portalLink)
				.values({
					pautaId,
					tokenHash: hashDoToken(token),
					tokenCifrado: cifrar(token),
					enviadoEm: agora,
					expiraEm,
					criadoPor: ator.membroId,
				})
				.returning();
		}
		if (!link) throw new ErroDeRegra("Não deu para criar o link.");
		await tx
			.insert(portalLinkVersao)
			.values(vao.map((x) => ({ portalLinkId: link.id, versaoId: x.versaoId as string })))
			.onConflictDoNothing();
		return { token, expiraEm, vao, pulados };
	});
	return {
		url: urlDoPortal(r.token),
		expiraEm: r.expiraEm.toISOString(),
		enviados: r.vao.map((x) => x.nome),
		pulados: r.pulados.map((x) => ({ nome: x.nome, motivo: x.motivo as string })),
	};
}

/** Na tela do criativo em Aprovação: por que o link não pode ser copiado agora (null = pode). */
export async function motivoSemLinkDoCriativo(pautaId: string, criativoId: string): Promise<string | null> {
	const p = await pautaComCliente(db, pautaId);
	if (!p) return "Pauta não encontrada.";
	const este = (await prontosParaEnviar(db, pautaId)).find((x) => x.criativoId === criativoId);
	return motivoSemPortal(p) ?? (este ? este.motivo : "Este criativo não está em Aprovação.");
}

/** Painel do portal na tela da pauta: link ativo, o que o cliente decidiu e o que dá para enviar. */
export async function painelDoPortal(pautaId: string) {
	const p = await pautaComCliente(db, pautaId);
	if (!p) return null;
	const [link, prontos] = await Promise.all([linkAtivo(db, pautaId), prontosParaEnviar(db, pautaId)]);
	const [ultimo] = link
		? [link]
		: await db
				.select()
				.from(portalLink)
				.where(eq(portalLink.pautaId, pautaId))
				.orderBy(desc(portalLink.criadoEm))
				.limit(1);
	const itens = ultimo ? await itensDoLink(db, ultimo.id) : [];
	return {
		motivo: motivoSemPortal(p),
		prontos: prontos.filter((x) => !x.noPortal).map((x) => ({ nome: x.nome, motivo: x.motivo })),
		link: ultimo
			? {
					url: link ? urlDoPortal(decifrar(ultimo.tokenCifrado)) : null,
					ativo: !!link,
					enviadoEm: ultimo.enviadoEm.toISOString(),
					expiraEm: ultimo.expiraEm.toISOString(),
					ultimoLembreteEm: ultimo.ultimoLembreteEm?.toISOString() ?? null,
				}
			: null,
		itens: itens.map((i) => ({
			criativoId: i.criativoId,
			nome: i.nome,
			numero: i.numero,
			decisao: (i.decisao?.decisao ?? (i.foraDoPortal ? "fora" : null)) as "aprovado" | "ajuste" | "fora" | null,
			nomeCliente: i.decisao?.nomeCliente ?? null,
			em: i.decisao?.em.toISOString() ?? null,
		})),
	};
}

// ── O que o cliente vê ─────────────────────────────────────────────────

/**
 * Criativos de um link: a versão mais nova de cada um que foi enviada nesse link, com a decisão (se houver).
 * "foraDoPortal" = sem decisão e o criativo saiu de Aprovação pela equipe (atalho), então não está mais pendente.
 */
async function itensDoLink(ex: Ex, linkId: string) {
	const vs = await ex
		.selectDistinctOn([versao.criativoId], {
			versaoId: versao.id,
			numero: versao.numero,
			criativoId: criativo.id,
			nome: criativo.nome,
			tipo: criativo.tipo,
			status: criativo.status,
			legenda: criativo.legenda,
			editoria: criativo.editoria,
			objetivo: criativo.objetivo,
			publicoAlvo: criativo.publicoAlvo,
			publicacao: criativo.publicacaoEm,
			prazo: criativo.prazo,
			excluidoEm: criativo.excluidoEm,
		})
		.from(portalLinkVersao)
		.innerJoin(versao, eq(versao.id, portalLinkVersao.versaoId))
		.innerJoin(criativo, eq(criativo.id, versao.criativoId))
		.where(eq(portalLinkVersao.portalLinkId, linkId))
		.orderBy(versao.criativoId, desc(versao.numero));
	const vivos = vs.filter((v) => !v.excluidoEm);
	const ids = vivos.map((v) => v.versaoId);
	const decisoes = ids.length
		? await ex
				.select({
					versaoId: portalDecisao.versaoId,
					decisao: portalDecisao.decisao,
					nomeCliente: portalDecisao.nomeCliente,
					em: portalDecisao.em,
				})
				.from(portalDecisao)
				.where(inArray(portalDecisao.versaoId, ids))
		: [];
	const porVersao = new Map(decisoes.map((d) => [d.versaoId, d]));
	return vivos
		.map((v) => {
			const decisao = porVersao.get(v.versaoId) ?? null;
			return { ...v, decisao, foraDoPortal: !decisao && v.status !== "aprovacao" };
		})
		.sort((a, b) => (a.prazo ?? "").localeCompare(b.prazo ?? "") || a.nome.localeCompare(b.nome, "pt-BR"));
}

export type ItemPortal = {
	versaoId: string;
	criativoId: string;
	nome: string;
	tipo: TipoCriativo;
	numero: number;
	legenda: string | null;
	editoria: string | null;
	objetivo: string | null;
	publicoAlvo: string | null;
	publicacao: string | null;
	arquivos: { url: string; mime: string | null; nome: string }[];
	decisao: "aprovado" | "ajuste" | null;
};

export type EstadoDoPortal =
	| { estado: "invalido" }
	| { estado: "fechado"; cliente: string }
	| { estado: "expirado"; cliente: string; pauta: string; logoUrl: string | null }
	| {
			estado: "aberto";
			cliente: { nome: string; logoUrl: string | null; instagram: string | null };
			pauta: { titulo: string; prazo: string | null };
			itens: ItemPortal[];
			motivos: { id: string; nome: string }[];
			/** Configurações → Portal do cliente. */
			opcoes: { exigirMotivo: boolean; aprovarTodos: boolean };
	  };

async function linkPeloToken(ex: Ex, token: string) {
	if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
	const [l] = await ex
		.select()
		.from(portalLink)
		.where(eq(portalLink.tokenHash, hashDoToken(token)));
	return l ?? null;
}

/** Abre o portal pelo token: valida link, prazo e status do cliente. Nada aqui exige login. */
export async function abrirPortal(token: string, agora = new Date()): Promise<EstadoDoPortal> {
	const l = await linkPeloToken(db, token);
	if (!l) return { estado: "invalido" };
	const p = await pautaComCliente(db, l.pautaId);
	if (!p || p.excluidoEm || p.projetoExcluido || p.clienteExcluido) return { estado: "invalido" };
	// Cliente bloqueado (ou arquivado): o link não abre.
	if (p.statusCliente === "bloqueado" || p.statusCliente === "arquivado")
		return { estado: "fechado", cliente: p.cliente };
	if (l.revogadoEm || l.expiraEm <= agora)
		return { estado: "expirado", cliente: p.cliente, pauta: p.titulo, logoUrl: p.logoUrl };

	const itens = (await itensDoLink(db, l.id)).filter((i) => !i.foraDoPortal);
	const arqs = itens.length
		? await db
				.select({
					versaoId: arquivo.versaoId,
					storageKey: arquivo.storageKey,
					url: arquivo.url,
					mime: arquivo.mime,
					nome: arquivo.nome,
				})
				.from(arquivo)
				.where(
					and(
						inArray(
							arquivo.versaoId,
							itens.map((i) => i.versaoId),
						),
						isNull(arquivo.excluidoEm),
					),
				)
				.orderBy(asc(arquivo.ordem), asc(arquivo.criadoEm))
		: [];
	const comUrl = await Promise.all(
		arqs.map(async (a) => ({
			versaoId: a.versaoId,
			mime: a.mime,
			nome: a.nome,
			url: a.storageKey ? await urlDeVisualizacao(a.storageKey) : (a.url ?? ""),
		})),
	);
	const [motivos, exigirMotivo, aprovarTodos, contexto] = await Promise.all([
		db
			.select({ id: lista.id, nome: lista.valor })
			.from(lista)
			.where(and(eq(lista.tipo, "motivo_refacao"), eq(lista.ativo, true)))
			.orderBy(asc(lista.ordem), asc(lista.valor)),
		opcaoDoPortal("portal.exigir_motivo"),
		opcaoDoPortal("portal.aprovar_todos"),
		opcaoDoPortal("portal.mostrar_contexto"),
	]);
	return {
		estado: "aberto",
		opcoes: { exigirMotivo, aprovarTodos },
		cliente: { nome: p.cliente, logoUrl: p.logoUrl, instagram: p.instagram },
		pauta: { titulo: p.titulo, prazo: p.prazo },
		motivos,
		itens: itens.map((i) => ({
			versaoId: i.versaoId,
			criativoId: i.criativoId,
			nome: i.nome,
			tipo: i.tipo as TipoCriativo,
			numero: i.numero,
			legenda: i.legenda,
			editoria: contexto ? i.editoria : null,
			objetivo: contexto ? i.objetivo : null,
			publicoAlvo: contexto ? i.publicoAlvo : null,
			publicacao: i.publicacao?.toISOString() ?? null,
			arquivos: comUrl.filter((a) => a.versaoId === i.versaoId).map(({ versaoId: _, ...a }) => a),
			decisao: i.decisao?.decisao ?? null,
		})),
	};
}

// ── Decisão do cliente ─────────────────────────────────────────────────

const NomeCliente = z.string().trim().min(2, "Diga seu nome para registrar a decisão.").max(80, "Nome muito longo.");

export const DecisaoPortal = z.discriminatedUnion("decisao", [
	z.object({ decisao: z.literal("aprovado"), versaoId: z.uuid() }),
	z.object({
		decisao: z.literal("ajuste"),
		versaoId: z.uuid(),
		motivoId: z.uuid({ error: "Escolha o motivo do ajuste." }).nullish(),
		texto: z.string().trim().min(3, "Diga o que você quer mudar.").max(2000, "Texto muito longo."),
		ancora: Ancora.nullable(),
	}),
]);
export type DadosDecisaoPortal = z.input<typeof DecisaoPortal>;

/**
 * Grava as decisões do cliente (uma, ou várias no "Aprovar os restantes") e move os criativos
 * pelo movimentoDoPortal(): ajuste → Revisão, aprovado → Entrega. Cada decisão guarda nome, data/hora e IP.
 */
export async function decidirNoPortal(
	token: string,
	nomeBruto: string,
	decisoesBrutas: DadosDecisaoPortal[],
	ip: string | null,
	opcoes: { ignorarJaDecididos?: boolean } = {},
) {
	const n = NomeCliente.safeParse(nomeBruto);
	if (!n.success) throw new ErroDeRegra(primeiraMensagem(n.error));
	const r = z.array(DecisaoPortal).min(1).max(100).safeParse(decisoesBrutas);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const nome = n.data;
	const decisoes = r.data;
	const agora = new Date();
	const [exigirMotivo, aprovarTodos] = await Promise.all([
		opcaoDoPortal("portal.exigir_motivo"),
		opcaoDoPortal("portal.aprovar_todos"),
	]);
	if (opcoes.ignorarJaDecididos && !aprovarTodos) throw new ErroDeRegra("Aprove um criativo por vez.");
	const feitos = await db.transaction(async (tx) => {
		const l = await linkPeloToken(tx, token);
		if (!l) throw new ErroDeRegra("Link inválido.");
		const p = await pautaComCliente(tx, l.pautaId);
		if (!p || p.excluidoEm || p.projetoExcluido || p.clienteExcluido) throw new ErroDeRegra("Link inválido.");
		if (p.statusCliente === "bloqueado" || p.statusCliente === "arquivado")
			throw new ErroDeRegra("Este link não está disponível. Fale com a Girapix.");
		if (l.revogadoEm || l.expiraEm <= agora) throw new ErroDeRegra("Este link expirou. Peça um novo link.");

		const itens = await itensDoLink(tx, l.id);
		const porVersao = new Map(itens.map((i) => [i.versaoId, i]));
		const motivoIds = decisoes.flatMap((d) => (d.decisao === "ajuste" && d.motivoId ? [d.motivoId] : []));
		const motivos = motivoIds.length
			? await tx
					.select({ id: lista.id, valor: lista.valor })
					.from(lista)
					.where(and(inArray(lista.id, motivoIds), eq(lista.tipo, "motivo_refacao")))
			: [];
		const nomeDoMotivo = new Map(motivos.map((m) => [m.id, m.valor]));

		const feitos: { criativoId: string; nome: string; decisao: "aprovado" | "ajuste"; responsavelId: string | null }[] =
			[];
		for (const d of decisoes) {
			const item = porVersao.get(d.versaoId);
			if (!item) throw new ErroDeRegra("Este criativo não faz parte deste link.");
			// Trava o criativo e confere de novo, para duas abas não decidirem o mesmo criativo.
			const [c] = await tx
				.select({
					status: criativo.status,
					responsavelId: criativo.responsavelId,
					tipo: criativo.tipo,
					etapas: criativo.etapas,
					etapa: criativo.etapa,
				})
				.from(criativo)
				.where(eq(criativo.id, item.criativoId))
				.for("update");
			const [jaTem] = await tx
				.select({ id: portalDecisao.id })
				.from(portalDecisao)
				.where(eq(portalDecisao.versaoId, d.versaoId));
			if (jaTem || !c || c.status !== "aprovacao") {
				if (opcoes.ignorarJaDecididos) continue;
				throw new ErroDeRegra("Este criativo já foi revisado.");
			}
			if (d.decisao === "ajuste" && (d.motivoId ? !nomeDoMotivo.has(d.motivoId) : exigirMotivo))
				throw new ErroDeRegra("Escolha o motivo do ajuste.");
			await tx.insert(portalDecisao).values({
				portalLinkId: l.id,
				versaoId: d.versaoId,
				nomeCliente: nome,
				decisao: d.decisao,
				motivoRefacaoId: d.decisao === "ajuste" ? (d.motivoId ?? null) : null,
				ip,
			});
			const mov = movimentoDoPortal(d.decisao);
			if (c.tipo === "tarefa" && c.etapas) {
				// Tarefa: ajuste volta para a etapa de trabalho anterior; aprovado segue para a próxima.
				const etapa = etapaDepoisDoPortal(c.etapas, c.etapa, d.decisao);
				const status = statusDaEtapa(c.etapas, etapa);
				await tx.update(criativo).set({ status, etapa }).where(eq(criativo.id, item.criativoId));
				await tx.insert(criativoTransicao).values({
					criativoId: item.criativoId,
					de: "aprovacao" as StatusCriativo,
					para: status,
					tipo: mov.tipo,
					por: null,
					etapaDe: rotuloDaEtapa(c.etapas, c.etapa),
					etapaPara: rotuloDaEtapa(c.etapas, etapa),
				});
			} else {
				await tx.update(criativo).set({ status: mov.para }).where(eq(criativo.id, item.criativoId));
				await tx.insert(criativoTransicao).values({
					criativoId: item.criativoId,
					de: "aprovacao" as StatusCriativo,
					para: mov.para,
					tipo: mov.tipo,
					por: null,
				});
			}
			if (d.decisao === "ajuste") {
				await tx.insert(comentario).values({
					criativoId: item.criativoId,
					versaoId: d.versaoId,
					autorCliente: nome,
					texto: d.motivoId ? `${nomeDoMotivo.get(d.motivoId)}: ${d.texto}` : d.texto,
					ancora: d.ancora,
				});
			}
			feitos.push({ criativoId: item.criativoId, nome: item.nome, decisao: d.decisao, responsavelId: c.responsavelId });
		}
		return { p, feitos };
	});

	// Avisos: ajuste → responsável; aprovado → responsável e gestor do projeto.
	for (const f of feitos.feitos) {
		await notificar(f.decisao === "ajuste" ? [f.responsavelId] : [f.responsavelId, feitos.p.gestorId], {
			evento: f.decisao === "ajuste" ? "ajuste_cliente" : "aprovado_cliente",
			titulo: f.decisao === "ajuste" ? `${nome} pediu ajuste em ${f.nome}` : `${nome} aprovou ${f.nome}`,
			href: `/criativos/${f.criativoId}`,
		});
	}
	return { decididos: feitos.feitos.length };
}

/** Link expirado: o cliente pede um novo e quem atende o cliente (gestor do projeto) é avisado. */
export async function pedirNovoLink(token: string, nomeBruto: string) {
	const nome = nomeBruto.trim().slice(0, 80) || "O cliente";
	const l = await linkPeloToken(db, token);
	if (!l) throw new ErroDeRegra("Link inválido.");
	const p = await pautaComCliente(db, l.pautaId);
	if (!p || p.statusCliente === "bloqueado" || p.statusCliente === "arquivado")
		throw new ErroDeRegra("Este link não está disponível. Fale com a Girapix.");
	await notificar([p.gestorId, l.criadoPor], {
		evento: "novo_link_portal",
		titulo: `${nome} (${p.cliente}) pediu um novo link do portal para ${p.titulo}`,
		href: `/pautas/${p.id}`,
	});
}

// ── Lembrete (job portal.lembrete) ─────────────────────────────────────

export const diasDoLembrete = () => regra("portal.lembrete_dias");

/**
 * Links ativos com criativo esperando o cliente há N dias (desde o envio ou o último lembrete):
 * manda e-mail ao contato principal e grava ultimo_lembrete_em. Devolve quantos lembretes saíram.
 */
export async function enviarLembretesDoPortal(agora = new Date()) {
	if (!(await opcaoDoPortal("portal.lembrete_ativo")))
		return { enviados: 0, dias: 0, verificados: 0, resumo: "lembretes desligados em Configurações" };
	const dias = await diasDoLembrete();
	const limite = new Date(agora.getTime() - dias * DIA);
	const links = await db
		.select({ id: portalLink.id, pautaId: portalLink.pautaId, tokenCifrado: portalLink.tokenCifrado })
		.from(portalLink)
		.where(
			and(
				isNull(portalLink.revogadoEm),
				gt(portalLink.expiraEm, agora),
				lte(portalLink.enviadoEm, limite),
				or(isNull(portalLink.ultimoLembreteEm), lte(portalLink.ultimoLembreteEm, limite)),
			),
		);
	let enviados = 0;
	for (const l of links) {
		const p = await pautaComCliente(db, l.pautaId);
		if (!p || motivoSemPortal(p)) continue;
		const pendentes = (await itensDoLink(db, l.id)).filter((i) => !i.decisao && !i.foraDoPortal).length;
		if (!pendentes) continue;
		const contato = await contatoPrincipal(db, p.clienteId);
		if (!contato) continue;
		await enfileirarEmail(
			emailLembretePortal({
				para: contato.email,
				contato: contato.nome,
				pauta: p.titulo,
				pendentes,
				url: urlDoPortal(decifrar(l.tokenCifrado)),
			}),
		);
		await db.update(portalLink).set({ ultimoLembreteEm: agora }).where(eq(portalLink.id, l.id));
		enviados++;
	}
	return { enviados, dias, verificados: links.length, resumo: plural(enviados, "lembrete", "lembretes") };
}
