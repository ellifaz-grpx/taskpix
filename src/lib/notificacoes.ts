import "server-only";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { cliente, contrato, criativo, membro, notificacao, pauta, preferenciaNotificacao, projeto } from "@/db/schema";
import { padraoDeNotificacoes } from "@/lib/configuracoes";
import { emailNotificacao } from "@/lib/email/modelos";
import { EVENTOS, type Evento } from "@/lib/eventos";
import { enfileirarEmail } from "@/lib/fila";
import type { Area } from "@/lib/fluxo";

export type { Evento } from "@/lib/eventos";

/** `onde`: segunda linha (cliente, pauta, motivo…). Vai em dados.onde. */
type Aviso = { evento: Evento; titulo: string; href: string; onde?: string | null; dados?: Record<string, unknown> };

type Executor = Pick<typeof db, "select" | "insert">;

const urlBase = () => process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

/** Preferências gravadas; o que não está gravado segue o padrão do evento. */
async function preferencias(ex: Executor, ids: string[], evento: Evento) {
	const gravadas = await ex
		.select({
			membroId: preferenciaNotificacao.membroId,
			sistema: preferenciaNotificacao.sistema,
			email: preferenciaNotificacao.email,
		})
		.from(preferenciaNotificacao)
		.where(and(inArray(preferenciaNotificacao.membroId, ids), eq(preferenciaNotificacao.evento, evento)));
	const m = new Map(gravadas.map((g) => [g.membroId, g]));
	const padrao = (await padraoDeNotificacoes())[evento];
	return ids.map((id) => ({
		id,
		sistema: m.get(id)?.sistema ?? padrao.sistema,
		email: m.get(id)?.email ?? padrao.email,
	}));
}

/**
 * Notifica cada pessoa (sem repetir e sem avisar quem fez a ação) pelo sininho e/ou por e-mail,
 * conforme a preferência de cada uma. A regra de "quem recebe" fica em quem chama.
 */
export async function notificar(
	para: (string | null | undefined)[],
	aviso: Aviso,
	quemFez?: string | null,
	ex: Executor = db,
) {
	const ids = [...new Set(para.filter((x): x is string => !!x && x !== quemFez))];
	if (!ids.length) return;
	// Só pessoas ativas.
	const ativos = await ex
		.select({ id: membro.id, nome: membro.nome, apelido: membro.apelido, email: user.email })
		.from(membro)
		.innerJoin(user, eq(user.id, membro.userId))
		.where(and(inArray(membro.id, ids), eq(membro.ativo, true)));
	if (!ativos.length) return;
	const prefs = await preferencias(
		ex,
		ativos.map((a) => a.id),
		aviso.evento,
	);
	const dados = { ...(aviso.dados ?? {}), ...(aviso.onde ? { onde: aviso.onde } : {}) };
	const linhas = prefs
		.filter((p) => p.sistema)
		.map((p) => ({
			membroId: p.id,
			evento: aviso.evento,
			titulo: aviso.titulo,
			href: aviso.href,
			dados: Object.keys(dados).length ? dados : null,
		}));
	if (linhas.length) await ex.insert(notificacao).values(linhas);
	for (const p of prefs.filter((x) => x.email)) {
		const a = ativos.find((x) => x.id === p.id);
		if (!a?.email) continue;
		await enfileirarEmail(
			emailNotificacao({
				para: a.email,
				nome: a.apelido || a.nome,
				titulo: aviso.titulo,
				onde: aviso.onde,
				url: `${urlBase()}${aviso.href}`,
			}),
		);
	}
}

/** Liga ou desliga um canal de um evento para a pessoa. */
export async function salvarPreferencia(membroId: string, evento: Evento, canal: "sistema" | "email", valor: boolean) {
	const atual = (await preferencias(db, [membroId], evento))[0] as { sistema: boolean; email: boolean };
	const novo = { ...atual, [canal]: valor };
	await db
		.insert(preferenciaNotificacao)
		.values({ membroId, evento, sistema: novo.sistema, email: novo.email })
		.onConflictDoUpdate({
			target: [preferenciaNotificacao.membroId, preferenciaNotificacao.evento],
			set: { sistema: novo.sistema, email: novo.email },
		});
}

export async function minhasPreferencias(membroId: string) {
	const gravadas = await db.select().from(preferenciaNotificacao).where(eq(preferenciaNotificacao.membroId, membroId));
	const m = new Map(gravadas.map((g) => [g.evento, g]));
	const padrao = await padraoDeNotificacoes();
	return (Object.keys(EVENTOS) as Evento[]).map((evento) => ({
		evento,
		sistema: m.get(evento)?.sistema ?? padrao[evento].sistema,
		email: m.get(evento)?.email ?? padrao[evento].email,
	}));
}

/** Pessoas ativas com o perfil (Direção, gestores). */
export async function pessoasDosPerfis(perfis: ("direcao" | "gestor" | "colaborador")[], ex: Executor = db) {
	const r = await ex
		.select({ id: membro.id })
		.from(membro)
		.where(and(eq(membro.ativo, true), inArray(membro.perfil, perfis)));
	return r.map((x) => x.id);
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

/**
 * Avisos de prazo ("Está atrasado", "Contrato vence em…") só valem enquanto o item existe: com ele, a pauta,
 * o projeto ou o cliente na lixeira (ou já apagado de vez), o aviso some. Se o item for restaurado, volta.
 */
const avisoDePrazoVale = sql`case ${notificacao.evento}
	when 'criativo_atrasado' then exists (
		select 1 from ${criativo}
		inner join ${pauta} on ${pauta.id} = ${criativo.pautaId}
		inner join ${projeto} on ${projeto.id} = ${pauta.projetoId}
		inner join ${cliente} on ${cliente.id} = ${projeto.clienteId}
		where ${criativo.id} = (${notificacao.dados}->>'criativoId')::uuid
			and ${criativo.excluidoEm} is null and ${pauta.excluidoEm} is null
			and ${projeto.excluidoEm} is null and ${cliente.excluidoEm} is null
	)
	when 'contrato_vencendo' then exists (
		select 1 from ${contrato}
		inner join ${cliente} on ${cliente.id} = ${contrato.clienteId}
		where ${contrato.id} = (${notificacao.dados}->>'contratoId')::uuid
			and ${contrato.excluidoEm} is null and ${cliente.excluidoEm} is null
	)
	else true end`;

export async function naoLidas(membroId: string) {
	const [r] = await db
		.select({ n: count() })
		.from(notificacao)
		.where(and(eq(notificacao.membroId, membroId), isNull(notificacao.lidaEm), avisoDePrazoVale));
	return r?.n ?? 0;
}

export async function minhasNotificacoes(membroId: string, limite = 100) {
	return db
		.select({
			id: notificacao.id,
			evento: notificacao.evento,
			titulo: notificacao.titulo,
			href: notificacao.href,
			dados: notificacao.dados,
			lidaEm: notificacao.lidaEm,
			criadoEm: notificacao.criadoEm,
		})
		.from(notificacao)
		.where(and(eq(notificacao.membroId, membroId), avisoDePrazoVale))
		.orderBy(desc(notificacao.criadoEm))
		.limit(limite);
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
