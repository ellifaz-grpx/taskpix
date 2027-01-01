import "server-only";
import { and, asc, desc, eq, inArray, isNull, max, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
	arquivo,
	cliente,
	comentario,
	criativo,
	criativoTransicao,
	membro,
	pauta,
	projeto,
	projetoMembro,
	registroHoras,
	versao,
} from "@/db/schema";
import { ErroDeRegra } from "@/lib/erros";
import {
	AcaoFluxo,
	Comentario,
	ConteudoCriativo,
	type DadosComentario,
	type DadosConteudoCriativo,
	type DadosEditarCriativo,
	type DadosGestaoCriativo,
	type DadosHoras,
	type DadosNovoCriativo,
	EditarCriativo,
	EtapasTarefa,
	GestaoCriativo,
	Horas,
	NovoCriativo,
	primeiraMensagem,
} from "@/lib/esquemas";
import {
	type Acao,
	type Ator,
	aplicarAcao,
	areaDoRecebimento,
	blocosNoFormato,
	CHECKLIST_PADRAO,
	checklistNoFormato,
	ETAPAS_PADRAO,
	type EtapaTarefa,
	estaNaBandeja,
	type FormatoCriativo,
	motivoParaNaoMoverTarefa,
	motivoParaNaoMudarFormato,
	motivoParaNaoPermitir,
	nomeDoCriativo,
	PASSOS,
	type Passo,
	proximoStatus,
	ROTULO_TIPO,
	rotuloDaEtapa,
	type StatusCriativo,
	statusDaEtapa,
} from "@/lib/fluxo";
import { isoDoDia } from "@/lib/formato";
import { notificar, pessoasDaArea } from "@/lib/notificacoes";
import { garantir, pode } from "@/lib/permissoes";
import * as projetos from "@/lib/projetos";
import { motivoSemNovaPauta } from "@/lib/status-cliente";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// ── Contexto ───────────────────────────────────────────────────────────

/** Criativo com o que as regras precisam: pauta, projeto e status do cliente. */
async function contexto(ex: Tx | typeof db, criativoId: string, travar = false) {
	const q = ex
		.select({
			c: criativo,
			pauta: {
				id: pauta.id,
				titulo: pauta.titulo,
				status: pauta.status,
				liberadaEm: pauta.liberadaEm,
				excluidoEm: pauta.excluidoEm,
				driveUrl: pauta.driveUrl,
				interna: pauta.interna,
			},
			projeto: {
				id: projeto.id,
				nome: projeto.nome,
				gestorId: projeto.gestorId,
				excluidoEm: projeto.excluidoEm,
				driveUrl: projeto.driveUrl,
			},
			cliente: {
				id: cliente.id,
				nome: cliente.nome,
				status: cliente.status,
				excluidoEm: cliente.excluidoEm,
				driveUrl: cliente.driveUrl,
			},
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(criativo.id, criativoId));
	const [x] = travar ? await q.for("update", { of: criativo }) : await q;
	if (!x) throw new ErroDeRegra("Criativo não encontrado.");
	return x;
}

type Contexto = Awaited<ReturnType<typeof contexto>>;

function naLixeira(x: Contexto) {
	return !!(x.c.excluidoEm || x.pauta.excluidoEm || x.projeto.excluidoEm || x.cliente.excluidoEm);
}

function exigirEditavel(x: Contexto) {
	if (naLixeira(x)) throw new ErroDeRegra("Este criativo está na lixeira. Restaure antes de mexer.");
	if (x.cliente.status === "arquivado") throw new ErroDeRegra("Cliente arquivado: projeto só para consulta.");
}

export const paraRegra = (x: Contexto) => ({
	status: x.c.status as StatusCriativo,
	responsavelId: x.c.responsavelId,
	statusCliente: x.cliente.status,
	statusPauta: x.pauta.status,
	pautaLiberada: !!x.pauta.liberadaEm,
});

/** Quem passa a cuidar de um criativo entra na equipe do projeto (vê senhas e aparece em Equipe). */
async function entrarNaEquipe(ex: Tx, projetoId: string, membroId: string | null) {
	if (!membroId) return;
	await ex.insert(projetoMembro).values({ projetoId, membroId }).onConflictDoNothing();
}

/**
 * Fecha a pauta quando o último criativo é publicado; reabre se algum voltar.
 * concluida_em é a base da pontualidade.
 */
async function atualizarConclusaoDaPauta(ex: Tx, pautaId: string) {
	const [r] = await ex
		.select({
			total: sql<number>`count(*)::int`,
			abertos: sql<number>`count(*) filter (where ${criativo.status} <> 'concluido')::int`,
		})
		.from(criativo)
		.where(and(eq(criativo.pautaId, pautaId), isNull(criativo.excluidoEm)));
	const [p] = await ex.select({ status: pauta.status }).from(pauta).where(eq(pauta.id, pautaId));
	if (!r || !p || p.status === "aguardando_direcao") return;
	if (r.total > 0 && r.abertos === 0 && p.status === "ativa") {
		await ex.update(pauta).set({ status: "concluida", concluidaEm: new Date() }).where(eq(pauta.id, pautaId));
	} else if (r.abertos > 0 && p.status === "concluida") {
		await ex.update(pauta).set({ status: "ativa", concluidaEm: null }).where(eq(pauta.id, pautaId));
	}
}

// ── Mover (a única porta de mudança de passo) ─────────────────────────

/**
 * Puxar, avançar ou atalho. Aplica motivoParaNaoPermitir() e grava criativo_transicao na mesma transação.
 * O portal (Etapa 4) usa movimentoDoPortal() e grava pela mesma tabela.
 */
export async function moverCriativo(ator: Ator, criativoId: string, acaoBruta: Acao) {
	const r = AcaoFluxo.safeParse(acaoBruta);
	if (!r.success) throw new ErroDeRegra("Ação inválida.");
	const acao = r.data as Acao;
	const feito = await db.transaction(async (tx) => {
		const x = await contexto(tx, criativoId, true);
		if (naLixeira(x)) throw new ErroDeRegra("Este criativo está na lixeira. Restaure antes de mexer.");
		if (x.c.tipo === "tarefa") throw new ErroDeRegra("Tarefa anda pelas etapas dela.");
		const motivo = motivoParaNaoPermitir(ator, paraRegra(x), acao);
		if (motivo) throw new ErroDeRegra(motivo);
		const de = x.c.status as StatusCriativo;
		const mov = aplicarAcao(ator, { status: de, responsavelId: x.c.responsavelId }, acao);
		await tx
			.update(criativo)
			.set({ status: mov.para, responsavelId: mov.responsavelId })
			.where(eq(criativo.id, criativoId));
		await tx.insert(criativoTransicao).values({ criativoId, de, para: mov.para, tipo: mov.tipo, por: ator.membroId });
		await entrarNaEquipe(tx, x.projeto.id, mov.responsavelId);
		await atualizarConclusaoDaPauta(tx, x.pauta.id);
		return { x, de, mov };
	});
	const { x, mov } = feito;
	const area = areaDoRecebimento(mov.para);
	if (area) {
		await notificar(
			await pessoasDaArea(area),
			{
				evento: "bandeja",
				titulo: `${x.c.nome} chegou na bandeja (${PASSOS[mov.para as Passo].rotulo})`,
				href: `/criativos/${criativoId}`,
			},
			ator.membroId,
		);
	}
	return { para: mov.para, pautaId: x.pauta.id };
}

/** Tarefa: leva para a etapa `para` (próxima = avançar; outra = atalho). Concluída = etapas.length. */
export async function moverTarefa(ator: Ator, criativoId: string, para: number) {
	return db.transaction(async (tx) => {
		const x = await contexto(tx, criativoId, true);
		if (naLixeira(x)) throw new ErroDeRegra("Esta tarefa está na lixeira. Restaure antes de mexer.");
		if (x.c.tipo !== "tarefa" || !x.c.etapas) throw new ErroDeRegra("Isto não é uma tarefa.");
		const etapas = x.c.etapas;
		const motivo = motivoParaNaoMoverTarefa(ator, { ...paraRegra(x), etapas, etapa: x.c.etapa }, para);
		if (motivo) throw new ErroDeRegra(motivo);
		const de = x.c.status as StatusCriativo;
		const status = statusDaEtapa(etapas, para);
		await tx.update(criativo).set({ etapa: para, status }).where(eq(criativo.id, criativoId));
		await tx.insert(criativoTransicao).values({
			criativoId,
			de,
			para: status,
			tipo: para === x.c.etapa + 1 ? "avancar" : "atalho",
			por: ator.membroId,
			etapaDe: rotuloDaEtapa(etapas, x.c.etapa),
			etapaPara: rotuloDaEtapa(etapas, para),
		});
		await atualizarConclusaoDaPauta(tx, x.pauta.id);
		return { para: status, etapa: rotuloDaEtapa(etapas, para), pautaId: x.pauta.id };
	});
}

/**
 * Tarefa: muda as etapas (renomear, tirar, incluir, reordenar). A etapa atual é achada pelo id;
 * se ela saiu da lista, a tarefa fica na etapa que ocupou o mesmo lugar.
 */
export async function salvarEtapas(ator: Ator, criativoId: string, novas: EtapaTarefa[]) {
	const r = EtapasTarefa.safeParse(novas);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	return db.transaction(async (tx) => {
		const x = await contexto(tx, criativoId, true);
		exigirEditavel(x);
		if (x.c.tipo !== "tarefa" || !x.c.etapas) throw new ErroDeRegra("Isto não é uma tarefa.");
		const gestao = ator.perfil === "direcao" || ator.perfil === "gestor";
		if (!gestao && x.c.responsavelId !== ator.membroId)
			throw new ErroDeRegra("Só o responsável, gestores ou a Direção mudam as etapas.");
		const etapas = r.data.map((e, i) => ({ ...e, id: e.id || `e${Date.now().toString(36)}${i}` }));
		const concluida = x.c.etapa >= x.c.etapas.length;
		const atualId = x.c.etapas[x.c.etapa]?.id;
		const achada = etapas.findIndex((e) => e.id === atualId);
		const etapa = concluida ? etapas.length : achada >= 0 ? achada : Math.min(x.c.etapa, etapas.length - 1);
		const status = statusDaEtapa(etapas, etapa);
		await tx.update(criativo).set({ etapas, etapa, status }).where(eq(criativo.id, criativoId));
		if (status !== x.c.status) await atualizarConclusaoDaPauta(tx, x.pauta.id);
		return { etapas, etapa };
	});
}

/**
 * Atribuir direto da bandeja (tela Equipe): Direção ou Gestor escolhe quem faz o próximo trecho.
 * Anda um passo, como o "puxar", mas o responsável é a pessoa escolhida (que pode ser de outra área).
 */
export async function atribuirDaBandeja(ator: Ator & { nome: string }, criativoId: string, membroId: string) {
	garantir(ator, "criativo.atribuir");
	const [pessoa] = await db
		.select({ id: membro.id })
		.from(membro)
		.where(and(eq(membro.id, membroId), eq(membro.ativo, true)));
	if (!pessoa) throw new ErroDeRegra("Escolha uma pessoa ativa da equipe.");
	const feito = await db.transaction(async (tx) => {
		const x = await contexto(tx, criativoId, true);
		exigirEditavel(x);
		const de = x.c.status as StatusCriativo;
		if (!estaNaBandeja(de)) throw new ErroDeRegra("Este criativo já saiu da bandeja.");
		if (x.pauta.status === "aguardando_direcao")
			throw new ErroDeRegra("Esta pauta aguarda o ok da Direção para começar.");
		const para = proximoStatus(de);
		await tx.update(criativo).set({ status: para, responsavelId: membroId }).where(eq(criativo.id, criativoId));
		await tx.insert(criativoTransicao).values({ criativoId, de, para, tipo: "reatribuir", por: ator.membroId });
		await entrarNaEquipe(tx, x.projeto.id, membroId);
		return { x, para };
	});
	await notificar(
		[membroId],
		{
			evento: "criativo_atribuido",
			titulo: `${ator.nome} passou ${feito.x.c.nome} para você (${PASSOS[feito.para as Passo].rotulo})`,
			href: `/criativos/${criativoId}`,
		},
		ator.membroId,
	);
	return { para: feito.para };
}

// ── Criar, editar, lixeira ─────────────────────────────────────────────

async function contextoDaPauta(pautaId: string) {
	const [x] = await db
		.select({
			id: pauta.id,
			excluidoEm: pauta.excluidoEm,
			projetoId: projeto.id,
			statusCliente: cliente.status,
			projetoExcluido: projeto.excluidoEm,
		})
		.from(pauta)
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(pauta.id, pautaId));
	if (!x) throw new ErroDeRegra("Pauta não encontrada.");
	return x;
}

export async function criarCriativo(ator: Ator, pautaId: string, dados: DadosNovoCriativo) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores criam criativos.");
	const r = NovoCriativo.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const p = await contextoDaPauta(pautaId);
	if (p.excluidoEm || p.projetoExcluido) throw new ErroDeRegra("Esta pauta está na lixeira.");
	const motivo = motivoSemNovaPauta(p.statusCliente);
	if (motivo) throw new ErroDeRegra(motivo.replace("sem novas pautas", "sem novos criativos"));
	const v = r.data;
	return db.transaction(async (tx) => {
		const [o] = await tx
			.select({ n: max(criativo.ordem) })
			.from(criativo)
			.where(eq(criativo.pautaId, pautaId));
		const [novo] = await tx
			.insert(criativo)
			.values({
				pautaId,
				tipo: v.tipo,
				tema: v.tema,
				nome: nomeDoCriativo(v.tipo, v.tema),
				responsavelId: v.responsavelId ?? null,
				prazo: v.prazo,
				editoria: v.editoria ?? null,
				objetivo: v.objetivo ?? null,
				publicoAlvo: v.publicoAlvo ?? null,
				checklist: CHECKLIST_PADRAO[v.tipo].map((item) => ({ item, feito: false })),
				etapas: v.tipo === "tarefa" ? ETAPAS_PADRAO : null,
				ordem: (o?.n ?? -1) + 1,
			})
			.returning({ id: criativo.id, nome: criativo.nome });
		const n = novo as { id: string; nome: string };
		await tx.insert(criativoTransicao).values({
			criativoId: n.id,
			de: null,
			para: "todo",
			tipo: "criar",
			por: ator.membroId,
			etapaPara: v.tipo === "tarefa" ? rotuloDaEtapa(ETAPAS_PADRAO, 0) : null,
		});
		await entrarNaEquipe(tx, p.projetoId, v.responsavelId ?? null);
		// Pauta concluída que ganha um criativo novo volta a ficar aberta.
		await atualizarConclusaoDaPauta(tx, pautaId);
		return n;
	});
}

/**
 * "+ Nova tarefa" no projeto: a tarefa entra na pauta escondida "Tarefas do projeto" (uma por projeto,
 * criada na primeira tarefa). Assim ela tem tudo o que o criativo tem: portal, Drive, horas, lixeira.
 */
export async function criarTarefaNoProjeto(ator: Ator, projetoId: string, dados: Omit<DadosNovoCriativo, "tipo">) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores criam tarefas.");
	const [ja] = await db
		.select({ id: pauta.id })
		.from(pauta)
		.where(and(eq(pauta.projetoId, projetoId), eq(pauta.interna, true), isNull(pauta.excluidoEm)))
		.limit(1);
	const pautaId =
		ja?.id ??
		(
			await projetos.criarPauta(ator, projetoId, { titulo: "Tarefas do projeto" }, async (tx, id) => {
				await tx.update(pauta).set({ interna: true }).where(eq(pauta.id, id));
			})
		).id;
	return criarCriativo(ator, pautaId, { ...dados, tipo: "tarefa" });
}

/** Roteiro, legenda, checklist, estratégia e publicação: qualquer pessoa da equipe interna. */
export async function salvarConteudoCriativo(ator: Ator, criativoId: string, dados: DadosConteudoCriativo) {
	garantir(ator, "criativo.produzir");
	const r = ConteudoCriativo.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const x = await contexto(db, criativoId);
	exigirEditavel(x);
	const { publicacao, tema, ...v } = r.data;
	const mudar: Partial<typeof criativo.$inferInsert> = {};
	for (const [k, val] of Object.entries(v)) if (val !== undefined) Object.assign(mudar, { [k]: val });
	if (tema) {
		mudar.tema = tema;
		mudar.nome = nomeDoCriativo(x.c.tipo, tema);
	}
	if (publicacao !== undefined) {
		// Horário de São Paulo (sem horário de verão desde 2019).
		mudar.publicacaoEm = publicacao ? new Date(`${publicacao}:00-03:00`) : null;
	}
	if (Object.keys(mudar).length) await db.update(criativo).set(mudar).where(eq(criativo.id, criativoId));
	return { pautaId: x.pauta.id };
}

/** Responsável e prazo: Direção e Gestor. Trocar o responsável fica no histórico ("reatribuir"). */
export async function salvarGestaoCriativo(ator: Ator, criativoId: string, dados: DadosGestaoCriativo) {
	garantir(ator, "criativo.atribuir", "Só Direção e Gestores atribuem criativos e mudam prazos.");
	const r = GestaoCriativo.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const mudaPrazo = "prazo" in dados;
	const mudaResponsavel = "responsavelId" in dados;
	const res = await db.transaction(async (tx) => {
		const x = await contexto(tx, criativoId, true);
		exigirEditavel(x);
		const novo = r.data.responsavelId ?? null;
		if (mudaResponsavel && novo) {
			const [m] = await tx.select({ ativo: membro.ativo }).from(membro).where(eq(membro.id, novo));
			if (!m?.ativo) throw new ErroDeRegra("Escolha uma pessoa ativa da equipe.");
		}
		await tx
			.update(criativo)
			.set({
				...(mudaPrazo ? { prazo: r.data.prazo ?? null } : {}),
				...(mudaResponsavel ? { responsavelId: novo } : {}),
			})
			.where(eq(criativo.id, criativoId));
		const trocou = mudaResponsavel && novo !== x.c.responsavelId;
		if (trocou) {
			await tx.insert(criativoTransicao).values({
				criativoId,
				de: x.c.status,
				para: x.c.status,
				tipo: "reatribuir",
				por: ator.membroId,
			});
			await entrarNaEquipe(tx, x.projeto.id, novo);
		}
		return { x, trocou, novo };
	});
	if (res.trocou && res.novo) {
		await notificar(
			[res.novo],
			{
				evento: "criativo_atribuido",
				titulo: `Você é responsável por ${res.x.c.nome}`,
				href: `/criativos/${criativoId}`,
			},
			ator.membroId,
		);
	}
	return { pautaId: res.x.pauta.id };
}

/**
 * Troca o formato (ex.: carrossel → reels) sem perder o que já foi feito: textos, legenda, versões,
 * comentários, horas e passo ficam. Nome, checklist e rótulos do roteiro acompanham o formato novo.
 */
async function mudarFormato(ator: Ator, criativoId: string, para: FormatoCriativo) {
	await db.transaction(async (tx) => {
		const x = await contexto(tx, criativoId, true);
		exigirEditavel(x);
		const de = x.c.tipo;
		if (de === para) return;
		const status = x.c.status as StatusCriativo;
		const motivo = motivoParaNaoMudarFormato({ tipo: de, status }, para);
		if (motivo) throw new ErroDeRegra(motivo);
		await tx
			.update(criativo)
			.set({
				tipo: para,
				nome: nomeDoCriativo(para, x.c.tema),
				checklist: checklistNoFormato(x.c.checklist ?? [], de, para),
				blocos: blocosNoFormato(x.c.blocos ?? [], de, para),
			})
			.where(eq(criativo.id, criativoId));
		await tx.insert(criativoTransicao).values({
			criativoId,
			de: status,
			para: status,
			tipo: "formato",
			por: ator.membroId,
			etapaDe: ROTULO_TIPO[de],
			etapaPara: ROTULO_TIPO[para],
		});
	});
}

/** Lápis do criativo (listas, kanban e topo da tela): formato, tema, responsável, prazo e estratégia de uma vez. */
export async function editarCriativo(ator: Ator, criativoId: string, dados: DadosEditarCriativo) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores editam o cadastro do criativo.");
	const r = EditarCriativo.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const { tipo, responsavelId, prazo, ...conteudo } = r.data;
	// Primeiro o formato: o nome salvo com o tema já sai com o rótulo novo.
	if (tipo) await mudarFormato(ator, criativoId, tipo);
	await salvarConteudoCriativo(ator, criativoId, conteudo);
	return salvarGestaoCriativo(ator, criativoId, { responsavelId: responsavelId ?? null, prazo: prazo ?? "" });
}

export async function excluirCriativo(ator: Ator, criativoId: string) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores excluem criativos.");
	return db.transaction(async (tx) => {
		const x = await contexto(tx, criativoId, true);
		await tx
			.update(criativo)
			.set({ excluidoEm: new Date(), excluidoPor: ator.membroId })
			.where(and(eq(criativo.id, criativoId), isNull(criativo.excluidoEm)));
		await atualizarConclusaoDaPauta(tx, x.pauta.id);
		return { pautaId: x.pauta.id };
	});
}

export async function restaurarCriativo(ator: Ator, criativoId: string) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores restauram criativos.");
	return db.transaction(async (tx) => {
		const x = await contexto(tx, criativoId, true);
		if (x.pauta.excluidoEm) throw new ErroDeRegra("A pauta deste criativo está na lixeira. Restaure a pauta antes.");
		await tx.update(criativo).set({ excluidoEm: null, excluidoPor: null }).where(eq(criativo.id, criativoId));
		await atualizarConclusaoDaPauta(tx, x.pauta.id);
		return { pautaId: x.pauta.id };
	});
}

// ── Versões ────────────────────────────────────────────────────────────

/** Nova versão (v1, v2…). As peças finais são enviadas para a versão. O envio ao portal chega na Etapa 4. */
export async function novaVersao(ator: Ator, criativoId: string, oQueMudou: string) {
	garantir(ator, "criativo.produzir");
	const texto = oQueMudou.trim().slice(0, 300);
	if (!texto) throw new ErroDeRegra("Conte em poucas palavras o que mudou nesta versão.");
	return db.transaction(async (tx) => {
		const x = await contexto(tx, criativoId, true);
		exigirEditavel(x);
		const [u] = await tx
			.select({ n: max(versao.numero) })
			.from(versao)
			.where(eq(versao.criativoId, criativoId));
		const [v] = await tx
			.insert(versao)
			.values({ criativoId, numero: (u?.n ?? 0) + 1, oQueMudou: texto, enviadaPor: ator.membroId })
			.returning({ id: versao.id, numero: versao.numero });
		return v as { id: string; numero: number };
	});
}

// ── Comentários ────────────────────────────────────────────────────────

export type Alvo = { tipo: "pauta"; id: string } | { tipo: "criativo"; id: string };

export async function comentar(ator: Ator & { nome: string }, alvo: Alvo, dados: DadosComentario) {
	garantir(ator, "criativo.produzir");
	const r = Comentario.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const v = r.data;
	let titulo: string;
	let href: string;
	let pautaId: string;
	if (alvo.tipo === "criativo") {
		const x = await contexto(db, alvo.id);
		exigirEditavel(x);
		if (v.versaoId) {
			const [ver] = await db
				.select({ id: versao.id })
				.from(versao)
				.where(and(eq(versao.id, v.versaoId), eq(versao.criativoId, alvo.id)));
			if (!ver) throw new ErroDeRegra("Versão não encontrada.");
		}
		titulo = x.c.nome;
		href = `/criativos/${alvo.id}`;
		pautaId = x.pauta.id;
	} else {
		const [p] = await db
			.select({ titulo: pauta.titulo, excluidoEm: pauta.excluidoEm })
			.from(pauta)
			.where(eq(pauta.id, alvo.id));
		if (!p) throw new ErroDeRegra("Pauta não encontrada.");
		if (p.excluidoEm) throw new ErroDeRegra("Esta pauta está na lixeira.");
		titulo = p.titulo;
		href = `/pautas/${alvo.id}?aba=comentarios`;
		pautaId = alvo.id;
	}
	const mencoes = v.mencoes.length
		? (
				await db
					.select({ id: membro.id })
					.from(membro)
					.where(and(inArray(membro.id, v.mencoes), eq(membro.ativo, true)))
			).map((m) => m.id)
		: [];
	const [novo] = await db
		.insert(comentario)
		.values({
			...(alvo.tipo === "criativo" ? { criativoId: alvo.id, versaoId: v.versaoId ?? null } : { pautaId: alvo.id }),
			autorId: ator.membroId,
			texto: v.texto,
			ancora: v.ancora ?? null,
			mencoes,
		})
		.returning({ id: comentario.id });
	await notificar(
		mencoes,
		{ evento: "mencao", titulo: `${ator.nome} mencionou você em ${titulo}`, href, dados: { comentarioId: novo?.id } },
		ator.membroId,
	);
	return { pautaId };
}

/** Marcar ajuste como resolvido (ou reabrir). */
export async function resolverComentario(ator: Ator, comentarioId: string, resolvido: boolean) {
	garantir(ator, "criativo.produzir");
	const [c] = await db
		.update(comentario)
		.set({ resolvido })
		.where(eq(comentario.id, comentarioId))
		.returning({ criativoId: comentario.criativoId, pautaId: comentario.pautaId });
	if (!c) throw new ErroDeRegra("Comentário não encontrado.");
	return c;
}

async function comentarioDoAtor(ator: Ator, comentarioId: string, so: "autor" | "autor_ou_gestor") {
	const [c] = await db.select().from(comentario).where(eq(comentario.id, comentarioId));
	if (!c) throw new ErroDeRegra("Comentário não encontrado.");
	const ehAutor = !!c.autorId && c.autorId === ator.membroId;
	if (so === "autor" && !ehAutor) throw new ErroDeRegra("Só quem escreveu edita o comentário.");
	if (so === "autor_ou_gestor" && !ehAutor && !pode(ator.perfil, "cadastro.criar")) {
		throw new ErroDeRegra("Só quem escreveu, gestores ou a Direção excluem um comentário.");
	}
	return c;
}

/** Editar o texto: só quem escreveu. Fica marcado como editado. */
export async function editarComentario(ator: Ator, comentarioId: string, texto: string) {
	const r = Comentario.shape.texto.safeParse(texto);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const c = await comentarioDoAtor(ator, comentarioId, "autor");
	if (c.excluidoEm) throw new ErroDeRegra("Este comentário foi excluído.");
	if (c.texto === r.data) return { criativoId: c.criativoId, pautaId: c.pautaId };
	await db.update(comentario).set({ texto: r.data, editadoEm: new Date() }).where(eq(comentario.id, comentarioId));
	return { criativoId: c.criativoId, pautaId: c.pautaId };
}

/** Some da tela, sem apagar de verdade (dá para desfazer). */
export async function excluirComentario(ator: Ator, comentarioId: string) {
	const c = await comentarioDoAtor(ator, comentarioId, "autor_ou_gestor");
	await db
		.update(comentario)
		.set({ excluidoEm: new Date(), excluidoPor: ator.membroId })
		.where(and(eq(comentario.id, comentarioId), isNull(comentario.excluidoEm)));
	return { criativoId: c.criativoId, pautaId: c.pautaId };
}

export async function restaurarComentario(ator: Ator, comentarioId: string) {
	const c = await comentarioDoAtor(ator, comentarioId, "autor_ou_gestor");
	await db.update(comentario).set({ excluidoEm: null, excluidoPor: null }).where(eq(comentario.id, comentarioId));
	return { criativoId: c.criativoId, pautaId: c.pautaId };
}

export async function registrarHoras(ator: Ator, criativoId: string, dados: DadosHoras) {
	garantir(ator, "criativo.produzir");
	const r = Horas.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const x = await contexto(db, criativoId);
	exigirEditavel(x);
	const status = x.c.status as StatusCriativo;
	await db.insert(registroHoras).values({
		criativoId,
		membroId: ator.membroId,
		passo: status === "concluido" ? "agendamento" : status,
		minutos: r.data.minutos,
		dia: r.data.dia ?? isoDoDia(new Date()),
	});
	return { pautaId: x.pauta.id };
}

async function horasDoAtor(ator: Ator, registroId: string) {
	const [h] = await db.select().from(registroHoras).where(eq(registroHoras.id, registroId));
	if (!h) throw new ErroDeRegra("Registro não encontrado.");
	if (h.membroId !== ator.membroId && !pode(ator.perfil, "cadastro.criar")) {
		throw new ErroDeRegra("Só quem registrou, gestores ou a Direção mexem nestas horas.");
	}
	return h;
}

/** Corrigir tempo ou dia de um registro de horas. */
export async function editarHoras(ator: Ator, registroId: string, dados: DadosHoras) {
	const r = Horas.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const h = await horasDoAtor(ator, registroId);
	if (h.excluidoEm) throw new ErroDeRegra("Este registro foi excluído.");
	exigirEditavel(await contexto(db, h.criativoId));
	await db
		.update(registroHoras)
		.set({ minutos: r.data.minutos, ...(r.data.dia ? { dia: r.data.dia } : {}) })
		.where(eq(registroHoras.id, registroId));
	return { criativoId: h.criativoId };
}

export async function excluirHoras(ator: Ator, registroId: string) {
	const h = await horasDoAtor(ator, registroId);
	await db
		.update(registroHoras)
		.set({ excluidoEm: new Date(), excluidoPor: ator.membroId })
		.where(and(eq(registroHoras.id, registroId), isNull(registroHoras.excluidoEm)));
	return { criativoId: h.criativoId };
}

export async function restaurarHoras(ator: Ator, registroId: string) {
	const h = await horasDoAtor(ator, registroId);
	await db.update(registroHoras).set({ excluidoEm: null, excluidoPor: null }).where(eq(registroHoras.id, registroId));
	return { criativoId: h.criativoId };
}

export type LinhaCriativo = {
	id: string;
	nome: string;
	tema: string;
	editoria: string | null;
	objetivo: string | null;
	publicoAlvo: string | null;
	tipo: (typeof criativo.$inferSelect)["tipo"];
	status: StatusCriativo;
	/** Tarefa: nome da etapa em que está ("Concluída" depois da última). Criativo: null. */
	etapa: string | null;
	prazo: string | null;
	responsavel: { id: string; nome: string } | null;
	pauta: { id: string; titulo: string; status: "aguardando_direcao" | "ativa" | "concluida"; liberada: boolean };
	cliente: { id: string; nome: string; status: (typeof cliente.$inferSelect)["status"] };
	projetoId: string;
};

/** Tarefa: nome da etapa atual, lido no banco (etapas[etapa].nome; passou da última = "Concluída"). */
const nomeDaEtapa = sql<
	string | null
>`case when ${criativo.tipo} = 'tarefa' then coalesce(${criativo.etapas} -> ${criativo.etapa} ->> 'nome', 'Concluída') end`;

/** Criativos em andamento (fora da lixeira e de clientes arquivados). Os escopos são filtrados na tela. */
export async function listarCriativos(
	filtro: { pautaId?: string; publicados?: boolean } = {},
): Promise<LinhaCriativo[]> {
	const linhas = await db
		.select({
			id: criativo.id,
			nome: criativo.nome,
			tema: criativo.tema,
			editoria: criativo.editoria,
			objetivo: criativo.objetivo,
			publicoAlvo: criativo.publicoAlvo,
			tipo: criativo.tipo,
			status: criativo.status,
			etapa: nomeDaEtapa,
			prazo: criativo.prazo,
			respId: membro.id,
			respNome: membro.nome,
			respApelido: membro.apelido,
			pautaId: pauta.id,
			pautaTitulo: pauta.titulo,
			pautaStatus: pauta.status,
			liberadaEm: pauta.liberadaEm,
			clienteId: cliente.id,
			clienteNome: cliente.nome,
			clienteStatus: cliente.status,
			projetoId: projeto.id,
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.leftJoin(membro, eq(membro.id, criativo.responsavelId))
		.where(
			and(
				isNull(criativo.excluidoEm),
				isNull(pauta.excluidoEm),
				isNull(projeto.excluidoEm),
				isNull(cliente.excluidoEm),
				filtro.pautaId ? eq(criativo.pautaId, filtro.pautaId) : ne(cliente.status, "arquivado"),
				filtro.publicados || filtro.pautaId ? undefined : ne(criativo.status, "concluido"),
			),
		)
		.orderBy(sql`${criativo.prazo} asc nulls last`, asc(criativo.ordem), asc(criativo.criadoEm));
	return linhas.map((l) => ({
		id: l.id,
		nome: l.nome,
		tema: l.tema,
		editoria: l.editoria,
		objetivo: l.objetivo,
		publicoAlvo: l.publicoAlvo,
		tipo: l.tipo,
		status: l.status as StatusCriativo,
		etapa: l.etapa,
		prazo: l.prazo,
		responsavel: l.respId ? { id: l.respId, nome: l.respApelido || (l.respNome ?? "") } : null,
		pauta: { id: l.pautaId, titulo: l.pautaTitulo, status: l.pautaStatus, liberada: !!l.liberadaEm },
		cliente: { id: l.clienteId, nome: l.clienteNome, status: l.clienteStatus },
		projetoId: l.projetoId,
	}));
}

/** Escopos da tela Pautas e criativos (docs/01-dominio.md). */
export function noEscopo(
	escopo: "todos" | "minha-pauta" | "minha-bandeja",
	eu: Ator,
	c: Pick<LinhaCriativo, "status" | "responsavel">,
) {
	if (escopo === "minha-pauta") return c.responsavel?.id === eu.membroId && !estaNaBandeja(c.status);
	if (escopo === "minha-bandeja") {
		const area = areaDoRecebimento(c.status);
		return !!area && eu.areas.includes(area);
	}
	return true;
}

// ── Tela do criativo ───────────────────────────────────────────────────

export async function criativoCompleto(criativoId: string) {
	const x = await contexto(db, criativoId).catch(() => null);
	if (!x) return null;
	const [resp, versoes, arquivos, comentarios, historico, horas] = await Promise.all([
		x.c.responsavelId
			? db
					.select({ id: membro.id, nome: membro.nome, apelido: membro.apelido })
					.from(membro)
					.where(eq(membro.id, x.c.responsavelId))
			: Promise.resolve([]),
		db
			.select({
				id: versao.id,
				numero: versao.numero,
				oQueMudou: versao.oQueMudou,
				enviadaEm: versao.enviadaEm,
				por: membro.apelido,
				porNome: membro.nome,
			})
			.from(versao)
			.leftJoin(membro, eq(membro.id, versao.enviadaPor))
			.where(eq(versao.criativoId, criativoId))
			.orderBy(asc(versao.numero)),
		db
			.select({
				id: arquivo.id,
				versaoId: arquivo.versaoId,
				criativoId: arquivo.criativoId,
				categoria: arquivo.categoria,
				origem: arquivo.origem,
				nome: arquivo.nome,
				mime: arquivo.mime,
				tamanhoBytes: arquivo.tamanhoBytes,
				url: arquivo.url,
				storageKey: arquivo.storageKey,
				ordem: arquivo.ordem,
				criadoEm: arquivo.criadoEm,
			})
			.from(arquivo)
			.leftJoin(versao, eq(versao.id, arquivo.versaoId))
			.where(
				and(
					isNull(arquivo.excluidoEm),
					sql`(${arquivo.criativoId} = ${criativoId} or ${versao.criativoId} = ${criativoId})`,
				),
			)
			.orderBy(asc(arquivo.ordem), asc(arquivo.criadoEm)),
		db
			.select({
				id: comentario.id,
				texto: comentario.texto,
				ancora: comentario.ancora,
				versaoId: comentario.versaoId,
				resolvido: comentario.resolvido,
				criadoEm: comentario.criadoEm,
				editadoEm: comentario.editadoEm,
				autorId: comentario.autorId,
				autorCliente: comentario.autorCliente,
				autor: membro.apelido,
				autorNome: membro.nome,
			})
			.from(comentario)
			.leftJoin(membro, eq(membro.id, comentario.autorId))
			.where(and(eq(comentario.criativoId, criativoId), isNull(comentario.excluidoEm)))
			.orderBy(asc(comentario.criadoEm)),
		historicoDosCriativos([criativoId]),
		db
			.select({
				id: registroHoras.id,
				minutos: registroHoras.minutos,
				passo: registroHoras.passo,
				dia: registroHoras.dia,
				membroId: registroHoras.membroId,
				pessoa: membro.apelido,
				pessoaNome: membro.nome,
			})
			.from(registroHoras)
			.innerJoin(membro, eq(membro.id, registroHoras.membroId))
			.where(and(eq(registroHoras.criativoId, criativoId), isNull(registroHoras.excluidoEm)))
			.orderBy(desc(registroHoras.dia), desc(registroHoras.criadoEm)),
	]);
	const r = resp[0];
	return {
		...x,
		lixeira: naLixeira(x),
		responsavel: r ? { id: r.id, nome: r.apelido || r.nome } : null,
		versoes: versoes.map((v) => ({ ...v, por: v.por || v.porNome || "—" })),
		arquivos,
		comentarios: comentarios.map((c) => ({ ...c, autor: c.autorCliente ?? (c.autor || c.autorNome || "—") })),
		historico,
		horas: horas.map((h) => ({ ...h, pessoa: h.pessoa || h.pessoaNome })),
	};
}

/** Histórico de passos (aba Histórico), mais recente primeiro. */
export async function historicoDosCriativos(ids: string[]) {
	if (!ids.length) return [];
	const linhas = await db
		.select({
			id: criativoTransicao.id,
			criativoId: criativoTransicao.criativoId,
			criativo: criativo.nome,
			de: criativoTransicao.de,
			para: criativoTransicao.para,
			etapaDe: criativoTransicao.etapaDe,
			etapaPara: criativoTransicao.etapaPara,
			tipo: criativoTransicao.tipo,
			em: criativoTransicao.em,
			por: membro.apelido,
			porNome: membro.nome,
		})
		.from(criativoTransicao)
		.innerJoin(criativo, eq(criativo.id, criativoTransicao.criativoId))
		.leftJoin(membro, eq(membro.id, criativoTransicao.por))
		.where(inArray(criativoTransicao.criativoId, ids))
		.orderBy(desc(criativoTransicao.em));
	return linhas.map((l) => ({ ...l, por: l.por || l.porNome || (l.tipo.endsWith("_cliente") ? "Cliente" : "—") }));
}
