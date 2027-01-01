import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lt, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cliente, criativo, criativoTransicao, pauta, projeto } from "@/db/schema";
import { ErroDeRegra } from "@/lib/erros";
import { primeiraMensagem } from "@/lib/esquemas";
import type { Ator, StatusCriativo, TipoCriativo } from "@/lib/fluxo";
import { isoDoDia } from "@/lib/formato";
import { garantir } from "@/lib/permissoes";

/** Calendário editorial (design/Calendario, M-Calendario): publicações por mês ou por semana. */

export {
	diaDaSemana,
	periodo,
	SITUACOES,
	type SituacaoPublicacao,
	situacaoDe,
	somarDias,
} from "@/lib/calendario-comum";

import { situacaoDe, somarDias } from "@/lib/calendario-comum";

const meiaNoite = (iso: string) => new Date(`${iso}T00:00:00-03:00`);

const foraDaLixeira = and(
	isNull(criativo.excluidoEm),
	isNull(pauta.excluidoEm),
	isNull(projeto.excluidoEm),
	isNull(cliente.excluidoEm),
	ne(cliente.status, "arquivado"),
);

export async function publicacoes(inicio: string, fim: string, clienteId?: string | null) {
	const linhas = await db
		.select({
			id: criativo.id,
			nome: criativo.nome,
			tipo: criativo.tipo,
			status: criativo.status,
			em: criativo.publicacaoEm,
			clienteId: cliente.id,
			cliente: cliente.nome,
			statusCliente: cliente.status,
			pauta: pauta.titulo,
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(
			and(
				gte(criativo.publicacaoEm, meiaNoite(inicio)),
				lt(criativo.publicacaoEm, meiaNoite(somarDias(fim, 1))),
				foraDaLixeira,
				clienteId ? eq(cliente.id, clienteId) : undefined,
			),
		)
		.orderBy(asc(criativo.publicacaoEm), asc(criativo.nome));
	const ids = linhas.map((l) => l.id);
	const ultimas = ids.length
		? await db
				.selectDistinctOn([criativoTransicao.criativoId], {
					criativoId: criativoTransicao.criativoId,
					tipo: criativoTransicao.tipo,
				})
				.from(criativoTransicao)
				// Trocar o formato não é movimento: não pode esconder o ajuste ou a aprovação do cliente.
				.where(and(inArray(criativoTransicao.criativoId, ids), ne(criativoTransicao.tipo, "formato")))
				.orderBy(criativoTransicao.criativoId, desc(criativoTransicao.em))
		: [];
	const ultima = new Map(ultimas.map((u) => [u.criativoId, u.tipo]));
	return linhas.map(({ statusCliente, ...l }) => {
		const em = l.em as Date;
		return {
			...l,
			/** Pode mudar de dia? (não publicado e cliente não bloqueado) */
			movel: l.status !== "concluido" && statusCliente !== "bloqueado",
			tipo: l.tipo as TipoCriativo,
			status: l.status as StatusCriativo,
			em: em.toISOString(),
			dia: isoDoDia(em),
			situacao: situacaoDe(l.status as StatusCriativo, ultima.get(l.id)),
		};
	});
}

export type Publicacao = Awaited<ReturnType<typeof publicacoes>>[number];

/** Criativos ainda sem data de publicação (para "Agendar publicação"). */
export async function semData(clienteId?: string | null) {
	return db
		.select({ id: criativo.id, nome: criativo.nome, cliente: cliente.nome, pauta: pauta.titulo })
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(
			and(
				isNull(criativo.publicacaoEm),
				ne(criativo.status, "concluido"),
				ne(cliente.status, "bloqueado"),
				foraDaLixeira,
				clienteId ? eq(cliente.id, clienteId) : undefined,
			),
		)
		.orderBy(asc(cliente.nome), asc(criativo.nome))
		.limit(200);
}

const Quando = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Escolha o dia e o horário.");

/**
 * Agendar ou reagendar a publicação (botão, diálogo ou arrastar no calendário).
 * Cliente bloqueado não agenda; o que já foi publicado não muda de dia.
 */
export async function agendarPublicacao(ator: Ator, criativoId: string, quandoBruto: string) {
	garantir(ator, "criativo.produzir");
	const r = Quando.safeParse(quandoBruto);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const [x] = await db
		.select({
			status: criativo.status,
			excluido: criativo.excluidoEm,
			pautaExcluida: pauta.excluidoEm,
			projetoExcluido: projeto.excluidoEm,
			clienteExcluido: cliente.excluidoEm,
			statusCliente: cliente.status,
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(criativo.id, criativoId));
	if (!x) throw new ErroDeRegra("Criativo não encontrado.");
	if (x.excluido || x.pautaExcluida || x.projetoExcluido || x.clienteExcluido)
		throw new ErroDeRegra("Este criativo está na lixeira. Restaure antes de mexer.");
	if (x.statusCliente === "arquivado") throw new ErroDeRegra("Cliente arquivado: projeto só para consulta.");
	if (x.statusCliente === "bloqueado") throw new ErroDeRegra("Cliente bloqueado: não dá para agendar publicação.");
	if (x.status === "concluido") throw new ErroDeRegra("Este criativo já foi publicado.");
	const em = new Date(`${r.data}:00-03:00`);
	await db.update(criativo).set({ publicacaoEm: em }).where(eq(criativo.id, criativoId));
	return { dia: isoDoDia(em) };
}
