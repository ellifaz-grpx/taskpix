import "server-only";
import { and, desc, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { cliente, criativo, criativoTransicao, pauta, projeto, registroHoras } from "@/db/schema";
import { type LinhaCriativo, listarCriativos, noEscopo } from "@/lib/criativos";
import type { Ator, StatusCriativo, TipoCriativo } from "@/lib/fluxo";
import { deIso, isoDoDia } from "@/lib/formato";
import { minhasNotificacoes } from "@/lib/notificacoes";

/** Início (meu dia) e resumo das 8h: a mesma conta para os dois. */

const somarDias = (iso: string, n: number) => isoDoDia(new Date(deIso(iso).getTime() + n * 86_400_000));
/** Meia-noite de um dia em São Paulo (-03:00, sem horário de verão). */
const meiaNoite = (iso: string) => new Date(`${iso}T00:00:00-03:00`);

export type Urgente = LinhaCriativo & { motivo: "atraso" | "ajuste" };

export async function meuDia(eu: Ator, agora = new Date()) {
	const hoje = isoDoDia(agora);
	const em3 = somarDias(hoje, 3);
	const todos = await listarCriativos();
	const bandeja = todos.filter((c) => noEscopo("minha-bandeja", eu, c)).sort(porPrazo);
	const minhaPauta = todos.filter((c) => noEscopo("minha-pauta", eu, c)).sort(porPrazo);
	const atrasados = minhaPauta.filter((c) => c.prazo && c.prazo < hoje);
	const vencem = minhaPauta.filter((c) => c.prazo && c.prazo >= hoje && c.prazo <= em3);

	// Ajuste do cliente pendente: em Revisão e a última transição foi o ajuste (trocar o formato não conta).
	const emRevisao = minhaPauta.filter((c) => c.status === "revisao").map((c) => c.id);
	const ultimas = emRevisao.length
		? await db
				.selectDistinctOn([criativoTransicao.criativoId], {
					criativoId: criativoTransicao.criativoId,
					tipo: criativoTransicao.tipo,
				})
				.from(criativoTransicao)
				.where(and(inArray(criativoTransicao.criativoId, emRevisao), ne(criativoTransicao.tipo, "formato")))
				.orderBy(criativoTransicao.criativoId, desc(criativoTransicao.em))
		: [];
	const comAjuste = new Set(ultimas.filter((u) => u.tipo === "ajuste_cliente").map((u) => u.criativoId));
	const urgentes: Urgente[] = [
		...atrasados.map((c) => ({ ...c, motivo: "atraso" as const })),
		...minhaPauta
			.filter((c) => comAjuste.has(c.id) && !atrasados.includes(c))
			.map((c) => ({ ...c, motivo: "ajuste" as const })),
	];

	// Continuar de onde parou: o último criativo em que registrei horas e que ainda está comigo.
	const meus = new Set(minhaPauta.map((c) => c.id));
	const registros = await db
		.select({ criativoId: registroHoras.criativoId })
		.from(registroHoras)
		.where(and(eq(registroHoras.membroId, eu.membroId), isNull(registroHoras.excluidoEm)))
		.orderBy(desc(registroHoras.criadoEm))
		.limit(20);
	const ultimoId = registros.find((r) => meus.has(r.criativoId))?.criativoId;
	let continuar: (LinhaCriativo & { minutos: number }) | null = null;
	if (ultimoId) {
		const [t] = await db
			.select({ m: sql<number>`coalesce(sum(${registroHoras.minutos}), 0)::int` })
			.from(registroHoras)
			.where(
				and(
					eq(registroHoras.criativoId, ultimoId),
					eq(registroHoras.membroId, eu.membroId),
					isNull(registroHoras.excluidoEm),
				),
			);
		const c = minhaPauta.find((x) => x.id === ultimoId);
		if (c) continuar = { ...c, minutos: t?.m ?? 0 };
	}

	// Publicações de hoje e amanhã (da equipe toda).
	const publicacoes = await db
		.select({
			id: criativo.id,
			nome: criativo.nome,
			tipo: criativo.tipo,
			status: criativo.status,
			em: criativo.publicacaoEm,
			cliente: cliente.nome,
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(
			and(
				gte(criativo.publicacaoEm, meiaNoite(hoje)),
				lt(criativo.publicacaoEm, meiaNoite(somarDias(hoje, 2))),
				isNull(criativo.excluidoEm),
				isNull(pauta.excluidoEm),
				isNull(projeto.excluidoEm),
				isNull(cliente.excluidoEm),
				ne(cliente.status, "arquivado"),
			),
		)
		.orderBy(criativo.publicacaoEm)
		.limit(12);

	const atividade = await minhasNotificacoes(eu.membroId, 6);

	return {
		hoje,
		bandeja,
		minhaPauta,
		atrasados,
		vencem,
		urgentes,
		continuar,
		publicacoes: publicacoes.map((p) => ({
			...p,
			tipo: p.tipo as TipoCriativo,
			status: p.status as StatusCriativo,
			em: (p.em as Date).toISOString(),
			amanha: isoDoDia(p.em as Date) !== hoje,
		})),
		atividade: atividade.map((a) => ({
			...a,
			lidaEm: a.lidaEm?.toISOString() ?? null,
			criadoEm: a.criadoEm.toISOString(),
		})),
	};
}

function porPrazo(a: LinhaCriativo, b: LinhaCriativo) {
	return (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") || a.nome.localeCompare(b.nome, "pt-BR");
}
