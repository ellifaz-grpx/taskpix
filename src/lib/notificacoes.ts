import "server-only";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { membro, notificacao, preferenciaNotificacao } from "@/db/schema";
import type { Area } from "@/lib/fluxo";

/**
 * Eventos de docs/01-dominio.md → Notificações.
 * Nesta etapa a notificação vai para o sininho. E-mail, preferências e resumo do dia chegam na Etapa 5.
 */
export type Evento =
	| "mencao"
	| "bandeja"
	| "ajuste_cliente"
	| "aprovado_cliente"
	| "liberacao_pedido"
	| "liberacao_decidida"
	| "criativo_atribuido"
	| "novo_link_portal";

type Aviso = { evento: Evento; titulo: string; href: string; dados?: Record<string, unknown> };

type Executor = Pick<typeof db, "select" | "insert">;

/** Grava a notificação para cada pessoa (sem repetir e sem avisar quem fez a ação). */
export async function notificar(
	para: (string | null | undefined)[],
	aviso: Aviso,
	quemFez?: string,
	ex: Executor = db,
) {
	const ids = [...new Set(para.filter((x): x is string => !!x && x !== quemFez))];
	if (!ids.length) return;
	// Quem desligou o evento no sininho não recebe. Sem preferência gravada = recebe.
	const desligados = await ex
		.select({ membroId: preferenciaNotificacao.membroId })
		.from(preferenciaNotificacao)
		.where(
			and(
				inArray(preferenciaNotificacao.membroId, ids),
				eq(preferenciaNotificacao.evento, aviso.evento),
				eq(preferenciaNotificacao.sistema, false),
			),
		);
	const fora = new Set(desligados.map((d) => d.membroId));
	const linhas = ids
		.filter((id) => !fora.has(id))
		.map((membroId) => ({
			membroId,
			evento: aviso.evento,
			titulo: aviso.titulo,
			href: aviso.href,
			dados: aviso.dados ?? null,
		}));
	if (linhas.length) await ex.insert(notificacao).values(linhas);
}

/** Pessoas ativas de uma área (bandeja) ou de um perfil (Direção). */
export async function pessoasDaArea(area: Area, ex: Executor = db) {
	const r = await ex
		.select({ id: membro.id })
		.from(membro)
		.where(and(eq(membro.ativo, true), sql`${area} = any(${membro.areas})`));
	return r.map((x) => x.id);
}

export async function pessoasDaDirecao(ex: Executor = db) {
	const r = await ex
		.select({ id: membro.id })
		.from(membro)
		.where(and(eq(membro.ativo, true), eq(membro.perfil, "direcao")));
	return r.map((x) => x.id);
}

export async function naoLidas(membroId: string) {
	const [r] = await db
		.select({ n: count() })
		.from(notificacao)
		.where(and(eq(notificacao.membroId, membroId), isNull(notificacao.lidaEm)));
	return r?.n ?? 0;
}

export async function minhasNotificacoes(membroId: string) {
	return db
		.select({
			id: notificacao.id,
			evento: notificacao.evento,
			titulo: notificacao.titulo,
			href: notificacao.href,
			lidaEm: notificacao.lidaEm,
			criadoEm: notificacao.criadoEm,
		})
		.from(notificacao)
		.where(eq(notificacao.membroId, membroId))
		.orderBy(desc(notificacao.criadoEm))
		.limit(100);
}

export async function marcarComoLida(membroId: string, id: string | "todas") {
	await db
		.update(notificacao)
		.set({ lidaEm: new Date() })
		.where(
			and(
				eq(notificacao.membroId, membroId),
				isNull(notificacao.lidaEm),
				id === "todas" ? undefined : eq(notificacao.id, id),
			),
		);
}
