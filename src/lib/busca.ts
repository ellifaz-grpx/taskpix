import "server-only";
import { and, asc, eq, isNull, type SQL, sql } from "drizzle-orm";
import { db } from "@/db";
import { cliente, criativo, pauta, projeto } from "@/db/schema";
import type { StatusCriativo, TipoCriativo } from "@/lib/fluxo";

/** Busca geral (barra de cima e celular): clientes, projetos, pautas e criativos fora da lixeira. */

const DE = "áàâãäéèêëíìîïóòôõöúùûüçñ";
const PARA = "aaaaaeeeeiiiiooooouuuucn";
/** Compara sem acento e sem maiúscula. */
const sem = (col: SQL | unknown) => sql`translate(lower(${col}), ${DE}, ${PARA})`;
const contem = (col: unknown, termo: string) => sql`${sem(col)} like ${`%${termo}%`}`;

export function normalizar(q: string) {
	return q
		.trim()
		.toLowerCase()
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/[%_\\]/g, "")
		.slice(0, 80);
}

export type ResultadoBusca = Awaited<ReturnType<typeof buscar>>;

export async function buscar(q: string, limite = 6) {
	const termo = normalizar(q);
	if (termo.length < 2) return { termo, criativos: [], pautas: [], projetos: [], clientes: [], total: 0 };
	const digitos = q.replace(/\D/g, "");

	const [criativos, pautas, projetos, clientes] = await Promise.all([
		db
			.select({
				id: criativo.id,
				nome: criativo.nome,
				tipo: criativo.tipo,
				status: criativo.status,
				pauta: pauta.titulo,
				cliente: cliente.nome,
			})
			.from(criativo)
			.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(
				and(
					isNull(criativo.excluidoEm),
					isNull(pauta.excluidoEm),
					isNull(projeto.excluidoEm),
					isNull(cliente.excluidoEm),
					sql`(${contem(criativo.nome, termo)} or ${contem(criativo.tema, termo)})`,
				),
			)
			.orderBy(sql`${criativo.status} = 'concluido'`, asc(criativo.prazo))
			.limit(limite),
		db
			.select({
				id: pauta.id,
				titulo: pauta.titulo,
				status: pauta.status,
				projeto: projeto.nome,
				cliente: cliente.nome,
			})
			.from(pauta)
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(
				and(
					isNull(pauta.excluidoEm),
					isNull(projeto.excluidoEm),
					isNull(cliente.excluidoEm),
					contem(pauta.titulo, termo),
				),
			)
			.orderBy(sql`${pauta.status} = 'concluida'`, asc(pauta.prazo))
			.limit(limite),
		db
			.select({ id: projeto.id, nome: projeto.nome, status: projeto.status, cliente: cliente.nome })
			.from(projeto)
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(and(isNull(projeto.excluidoEm), isNull(cliente.excluidoEm), contem(projeto.nome, termo)))
			.orderBy(asc(projeto.nome))
			.limit(limite),
		db
			.select({ id: cliente.id, nome: cliente.nome, status: cliente.status, razaoSocial: cliente.razaoSocial })
			.from(cliente)
			.where(
				and(
					isNull(cliente.excluidoEm),
					sql`(${contem(cliente.nome, termo)} or ${contem(cliente.razaoSocial, termo)}${
						digitos.length >= 5 ? sql` or ${cliente.documento} like ${`%${digitos}%`}` : sql``
					})`,
				),
			)
			.orderBy(asc(cliente.nome))
			.limit(limite),
	]);
	return {
		termo,
		criativos: criativos.map((c) => ({ ...c, tipo: c.tipo as TipoCriativo, status: c.status as StatusCriativo })),
		pautas,
		projetos,
		clientes,
		total: criativos.length + pautas.length + projetos.length + clientes.length,
	};
}
