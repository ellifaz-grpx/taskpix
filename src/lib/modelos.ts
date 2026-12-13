import "server-only";
import { and, asc, count, eq, inArray, isNull, max, notInArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
	auditoria,
	cliente,
	criativo,
	criativoTransicao,
	modeloCriativo,
	modeloPauta,
	pauta,
	projeto,
} from "@/db/schema";
import { tabelaDeHoras } from "@/lib/capacidade";
import { regra } from "@/lib/configuracoes";
import { ErroDeRegra } from "@/lib/erros";
import { primeiraMensagem } from "@/lib/esquemas";
import {
	type Ator,
	CHECKLIST_PADRAO,
	nomeDoCriativo,
	ORDEM_PASSOS,
	PASSOS,
	TIPOS_CRIATIVO,
	type TipoCriativo,
} from "@/lib/fluxo";
import { datasDoItem, momentoDaPublicacao, preencherMes, RECORRENCIAS, SEMANAS } from "@/lib/modelos-comum";
import { garantir } from "@/lib/permissoes";
import { criarPauta } from "@/lib/projetos";

/** Modelos de pauta (design/Modelos, M-Modelos): configure uma vez, use todo mês. */

const MSG = "Só Direção e Gestores mexem nos modelos de pauta.";

const texto = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.transform((v) => v || null)
		.nullish();

export const Modelo = z.object({
	nome: z.string().trim().min(2, "Escreva o nome do modelo.").max(80),
	descricao: texto(400),
	recorrencia: z.enum(RECORRENCIAS),
	briefing: texto(4000),
	checklist: z.array(z.string().trim().min(1).max(140)).max(30).default([]),
});
export type DadosModelo = z.input<typeof Modelo>;

export const ItemModelo = z.object({
	tipo: z.enum(TIPOS_CRIATIVO, "Escolha o formato."),
	tema: z.string().trim().min(2, "Escreva o tema (ex.: Venda · [produto]).").max(120),
	editoria: texto(80),
	semana: z.coerce
		.number()
		.int()
		.refine((n) => (SEMANAS as readonly number[]).includes(n), "Escolha a semana (1 a 4)."),
});
export type DadosItemModelo = z.input<typeof ItemModelo>;

export const UsoDoModelo = z.object({
	projetoId: z.uuid("Escolha o projeto."),
	mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Escolha o mês."),
	titulo: z.string().trim().min(2, "Escreva o nome da pauta.").max(140),
	/** Criativos do modelo que entram (vazio = nenhum). */
	itens: z.array(z.uuid()).min(1, "Escolha pelo menos um criativo."),
});
export type DadosUsoDoModelo = z.input<typeof UsoDoModelo>;

/** Horas estimadas de um criativo inteiro, por formato (passos que contam na carga). */
async function horasPorTipo(): Promise<Record<TipoCriativo, number>> {
	const t = await tabelaDeHoras();
	const r = {} as Record<TipoCriativo, number>;
	for (const tipo of TIPOS_CRIATIVO) {
		r[tipo] = ORDEM_PASSOS.filter((p) => PASSOS[p].contaHoras).reduce((s, p) => s + (t[p]?.[tipo] ?? 0), 0);
	}
	return r;
}

export async function listarModelos() {
	const [modelos, itens, usos, horas, diasUteis] = await Promise.all([
		db.select().from(modeloPauta).orderBy(asc(modeloPauta.criadoEm), asc(modeloPauta.nome)),
		db.select().from(modeloCriativo).orderBy(asc(modeloCriativo.semana), asc(modeloCriativo.ordem)),
		db
			.select({ modeloId: pauta.modeloId, n: count() })
			.from(pauta)
			.where(isNull(pauta.excluidoEm))
			.groupBy(pauta.modeloId),
		horasPorTipo(),
		regra("prazo.producao_dias_uteis"),
	]);
	return {
		diasUteis,
		modelos: modelos.map((m) => {
			const meus = itens
				.filter((i) => i.modeloId === m.id)
				.map((i) => ({
					id: i.id,
					tipo: i.tipo,
					tema: i.tema,
					nome: nomeDoCriativo(i.tipo, i.tema),
					editoria: i.editoria,
					semana: i.semana,
					horas: horas[i.tipo],
				}));
			return {
				id: m.id,
				nome: m.nome,
				descricao: m.descricao ?? "",
				recorrencia: m.recorrencia,
				briefing: m.briefing ?? "",
				checklist: m.checklist,
				usos: usos.find((u) => u.modeloId === m.id)?.n ?? 0,
				itens: meus,
				horas: meus.reduce((s, i) => s + i.horas, 0),
			};
		}),
	};
}
export type ModeloCompleto = Awaited<ReturnType<typeof listarModelos>>["modelos"][number];

/** Projetos que podem receber pauta nova (cliente não arquivado nem bloqueado). */
export async function projetosParaModelo() {
	return db
		.select({ id: projeto.id, nome: projeto.nome, cliente: cliente.nome, statusCliente: cliente.status })
		.from(projeto)
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(
			and(
				isNull(projeto.excluidoEm),
				isNull(cliente.excluidoEm),
				notInArray(cliente.status, ["arquivado", "bloqueado"]),
				notInArray(projeto.status, ["concluido"]),
			),
		)
		.orderBy(asc(cliente.nome), asc(projeto.nome));
}

async function auditar(ator: Ator, modeloId: string, acao: string, dados?: unknown) {
	await db.insert(auditoria).values({
		membroId: ator.membroId,
		entidade: "modelo_pauta",
		entidadeId: modeloId,
		acao,
		dados: dados ?? null,
	});
}

async function existe(modeloId: string) {
	const [m] = await db.select({ id: modeloPauta.id }).from(modeloPauta).where(eq(modeloPauta.id, modeloId));
	if (!m) throw new ErroDeRegra("Modelo não encontrado.");
}

export async function salvarModelo(ator: Ator, modeloId: string | null, dados: DadosModelo) {
	garantir(ator, "cadastro.criar", MSG);
	const r = Modelo.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const v = r.data;
	if (modeloId) {
		await existe(modeloId);
		await db
			.update(modeloPauta)
			.set({ ...v, atualizadoEm: new Date() })
			.where(eq(modeloPauta.id, modeloId));
		await auditar(ator, modeloId, "modelo_editado");
		return { id: modeloId };
	}
	const [novo] = await db
		.insert(modeloPauta)
		.values({ ...v, criadoPor: ator.membroId })
		.returning({ id: modeloPauta.id });
	const id = (novo as { id: string }).id;
	await auditar(ator, id, "modelo_criado");
	return { id };
}

export async function duplicarModelo(ator: Ator, modeloId: string) {
	garantir(ator, "cadastro.criar", MSG);
	const [m] = await db.select().from(modeloPauta).where(eq(modeloPauta.id, modeloId));
	if (!m) throw new ErroDeRegra("Modelo não encontrado.");
	const itens = await db.select().from(modeloCriativo).where(eq(modeloCriativo.modeloId, modeloId));
	const id = await db.transaction(async (tx) => {
		const [novo] = await tx
			.insert(modeloPauta)
			.values({
				nome: `${m.nome} (cópia)`.slice(0, 80),
				descricao: m.descricao,
				recorrencia: m.recorrencia,
				briefing: m.briefing,
				checklist: m.checklist,
				criadoPor: ator.membroId,
			})
			.returning({ id: modeloPauta.id });
		const nid = (novo as { id: string }).id;
		if (itens.length) {
			await tx.insert(modeloCriativo).values(
				itens.map((i) => ({
					modeloId: nid,
					tipo: i.tipo,
					tema: i.tema,
					editoria: i.editoria,
					semana: i.semana,
					ordem: i.ordem,
				})),
			);
		}
		return nid;
	});
	await auditar(ator, id, "modelo_duplicado", { de: modeloId });
	return { id };
}

/** Apaga o modelo. As pautas já criadas com ele ficam como estão. */
export async function excluirModelo(ator: Ator, modeloId: string) {
	garantir(ator, "cadastro.criar", MSG);
	await existe(modeloId);
	await db.delete(modeloPauta).where(eq(modeloPauta.id, modeloId));
	await auditar(ator, modeloId, "modelo_excluido");
}

export async function salvarItem(ator: Ator, modeloId: string, itemId: string | null, dados: DadosItemModelo) {
	garantir(ator, "cadastro.criar", MSG);
	const r = ItemModelo.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	await existe(modeloId);
	const v = r.data;
	if (itemId) {
		const [x] = await db
			.update(modeloCriativo)
			.set(v)
			.where(and(eq(modeloCriativo.id, itemId), eq(modeloCriativo.modeloId, modeloId)))
			.returning({ id: modeloCriativo.id });
		if (!x) throw new ErroDeRegra("Criativo do modelo não encontrado.");
	} else {
		const [o] = await db
			.select({ n: max(modeloCriativo.ordem) })
			.from(modeloCriativo)
			.where(eq(modeloCriativo.modeloId, modeloId));
		await db.insert(modeloCriativo).values({ ...v, modeloId, ordem: (o?.n ?? -1) + 1 });
	}
	await db.update(modeloPauta).set({ atualizadoEm: new Date() }).where(eq(modeloPauta.id, modeloId));
}

export async function removerItem(ator: Ator, modeloId: string, itemId: string) {
	garantir(ator, "cadastro.criar", MSG);
	await db.delete(modeloCriativo).where(and(eq(modeloCriativo.id, itemId), eq(modeloCriativo.modeloId, modeloId)));
	await db.update(modeloPauta).set({ atualizadoEm: new Date() }).where(eq(modeloPauta.id, modeloId));
}

/**
 * Cria a pauta a partir do modelo: os criativos escolhidos nascem em ToDo, com publicação na quarta da
 * semana do modelo e prazo de produção N dias úteis antes (Configurações › Metas e regras).
 * Segue as regras de criarPauta (cliente Inadimplente pede o ok da Direção; Bloqueado e Arquivado, não cria).
 */
export async function usarModelo(ator: Ator, modeloId: string, dados: DadosUsoDoModelo) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores criam pautas.");
	const r = UsoDoModelo.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const v = r.data;
	const [m] = await db.select().from(modeloPauta).where(eq(modeloPauta.id, modeloId));
	if (!m) throw new ErroDeRegra("Modelo não encontrado.");
	const itens = await db
		.select()
		.from(modeloCriativo)
		.where(and(eq(modeloCriativo.modeloId, modeloId), inArray(modeloCriativo.id, v.itens)))
		.orderBy(asc(modeloCriativo.semana), asc(modeloCriativo.ordem));
	if (!itens.length) throw new ErroDeRegra("Escolha pelo menos um criativo.");
	const diasUteis = await regra("prazo.producao_dias_uteis");
	const linhas = itens.map((i) => ({ i, ...datasDoItem(v.mes, i.semana, diasUteis) }));
	const prazoDaPauta = linhas
		.map((l) => l.publicacao)
		.sort()
		.at(-1);
	const criada = await criarPauta(
		ator,
		v.projetoId,
		{ titulo: v.titulo, prazo: prazoDaPauta, briefing: m.briefing ? preencherMes(m.briefing, v.mes) : undefined },
		async (tx, pautaId) => {
			await tx
				.update(pauta)
				.set({ modeloId, checklist: m.checklist.map((item) => ({ item, feito: false })) })
				.where(eq(pauta.id, pautaId));
			const novos = await tx
				.insert(criativo)
				.values(
					linhas.map(({ i, prazo, publicacao }, ordem) => {
						const tema = preencherMes(i.tema, v.mes);
						return {
							pautaId,
							tipo: i.tipo,
							tema,
							nome: nomeDoCriativo(i.tipo, tema),
							prazo,
							publicacaoEm: momentoDaPublicacao(publicacao, i.tipo),
							editoria: i.editoria,
							checklist: CHECKLIST_PADRAO[i.tipo].map((item) => ({ item, feito: false })),
							ordem,
						};
					}),
				)
				.returning({ id: criativo.id });
			await tx.insert(criativoTransicao).values(
				novos.map((n) => ({
					criativoId: n.id,
					de: null,
					para: "todo" as const,
					tipo: "criar" as const,
					por: ator.membroId,
				})),
			);
		},
	);
	await auditar(ator, modeloId, "modelo_usado", { pautaId: criada.id, mes: v.mes, criativos: itens.length });
	return { ...criada, criativos: itens.length };
}
