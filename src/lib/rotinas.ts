import "server-only";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { auditoria, cliente, contrato, criativo, membro, pauta, preferenciaNotificacao, projeto } from "@/db/schema";
import { regra } from "@/lib/configuracoes";
import { emailResumoDoDia } from "@/lib/email/modelos";
import { enfileirarEmail } from "@/lib/fila";
import { dataCurta, dataPorExtenso, deIso, diasEntre, isoDoDia, maiuscula, plural } from "@/lib/formato";
import { meuDia } from "@/lib/meu-dia";
import { notificar, pessoasDosPerfis } from "@/lib/notificacoes";

/** Jobs de rotina (docs/05-jobs-e-integracoes.md). Cada um pode rodar mais de uma vez no dia sem repetir aviso. */

const DIA = 86_400_000;
const urlBase = () => process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

/** Já avisou? Os avisos de rotina ficam na auditoria (vale mesmo para quem desligou o sininho). */
async function jaAvisou(entidade: string, entidadeId: string, acao: string) {
	const [r] = await db
		.select({ id: auditoria.id })
		.from(auditoria)
		.where(and(eq(auditoria.entidade, entidade), eq(auditoria.entidadeId, entidadeId), eq(auditoria.acao, acao)))
		.limit(1);
	return !!r;
}
const registrarAviso = (entidade: string, entidadeId: string, acao: string, dados?: Record<string, unknown>) =>
	db.insert(auditoria).values({ entidade, entidadeId, acao, dados: dados ?? null });

// ── criativo.atrasos (8h) ──────────────────────────────────────────────

/** Criativos com prazo de ontem e não publicados: avisa o responsável (sem responsável, o gestor do projeto). */
export async function avisarAtrasos(agora = new Date()) {
	const ontem = isoDoDia(new Date(deIso(isoDoDia(agora)).getTime() - DIA));
	const cs = await db
		.select({
			id: criativo.id,
			nome: criativo.nome,
			responsavelId: criativo.responsavelId,
			gestorId: projeto.gestorId,
			cliente: cliente.nome,
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(
			and(
				eq(criativo.prazo, ontem),
				ne(criativo.status, "concluido"),
				isNull(criativo.excluidoEm),
				isNull(pauta.excluidoEm),
				isNull(projeto.excluidoEm),
				isNull(cliente.excluidoEm),
				ne(cliente.status, "arquivado"),
			),
		);
	let avisos = 0;
	for (const c of cs) {
		const acao = `aviso_atraso_${ontem}`;
		if (await jaAvisou("criativo", c.id, acao)) continue;
		await notificar([c.responsavelId ?? c.gestorId], {
			evento: "criativo_atrasado",
			titulo: `Está atrasado: ${c.nome}`,
			href: `/criativos/${c.id}`,
			onde: `${c.cliente} · venceu ${dataCurta(deIso(ontem))}`,
			dados: { criativoId: c.id },
		});
		await registrarAviso("criativo", c.id, acao);
		avisos++;
	}
	return { avisos };
}

// ── contrato.vencendo (8h) ─────────────────────────────────────────────

/** Contrato vigente de cada cliente que vence dentro do aviso (60 dias): avisa a Direção uma vez por marco (60, 30, 7). */
export async function avisarContratos(agora = new Date()) {
	const hoje = isoDoDia(agora);
	const limite = await regra("aviso.contrato_dias");
	const MARCOS = [...new Set([7, 30, limite])].filter((m) => m <= limite).sort((a, b) => a - b);
	const linhas = await db
		.select({ id: contrato.id, clienteId: contrato.clienteId, fim: contrato.fim, cliente: cliente.nome })
		.from(contrato)
		.innerJoin(cliente, eq(cliente.id, contrato.clienteId))
		.where(and(isNull(contrato.excluidoEm), isNull(cliente.excluidoEm), ne(cliente.status, "arquivado")))
		.orderBy(sql`${contrato.fim} desc`);
	const vigente = new Map<string, (typeof linhas)[number]>();
	for (const l of linhas) if (!vigente.has(l.clienteId)) vigente.set(l.clienteId, l);
	const direcao = await pessoasDosPerfis(["direcao"]);
	let avisos = 0;
	for (const c of vigente.values()) {
		const dias = diasEntre(hoje, c.fim);
		if (dias < 0 || dias > limite) continue;
		const marco = MARCOS.find((m) => dias <= m) as number;
		const acao = `aviso_vencimento_${marco}`;
		if (await jaAvisou("contrato", c.id, acao)) continue;
		await notificar(direcao, {
			evento: "contrato_vencendo",
			titulo:
				dias === 0
					? `Contrato de ${c.cliente} vence hoje`
					: `Contrato de ${c.cliente} vence em ${plural(dias, "dia", "dias")}`,
			href: `/clientes/${c.clienteId}`,
			onde: `Termina em ${dataCurta(deIso(c.fim))}`,
			dados: { contratoId: c.id, marco },
		});
		await registrarAviso("contrato", c.id, acao);
		avisos++;
	}
	return { avisos };
}

// ── resumo.dia (8h) ────────────────────────────────────────────────────

/** E-mail com o dia de quem ativou o resumo (preferência "resumo_dia" por e-mail). */
export async function enviarResumosDoDia(agora = new Date()) {
	const hoje = isoDoDia(agora);
	const pessoas = await db
		.select({
			id: membro.id,
			nome: membro.nome,
			apelido: membro.apelido,
			perfil: membro.perfil,
			areas: membro.areas,
			email: user.email,
		})
		.from(preferenciaNotificacao)
		.innerJoin(membro, eq(membro.id, preferenciaNotificacao.membroId))
		.innerJoin(user, eq(user.id, membro.userId))
		.where(
			and(
				eq(preferenciaNotificacao.evento, "resumo_dia"),
				eq(preferenciaNotificacao.email, true),
				eq(membro.ativo, true),
			),
		);
	let enviados = 0;
	for (const p of pessoas) {
		if (await jaAvisou("membro", p.id, `resumo_${hoje}`)) continue;
		const d = await meuDia({ membroId: p.id, perfil: p.perfil, areas: p.areas }, agora);
		const linhas = [
			[
				plural(d.minhaPauta.length, "criativo com você", "criativos com você"),
				plural(d.bandeja.length, "na sua bandeja", "na sua bandeja"),
				plural(d.atrasados.length, "atrasado", "atrasados"),
				`${d.vencem.length} vence${d.vencem.length === 1 ? "" : "m"} em 3 dias`,
			].join(" · "),
		];
		const itens = [
			...d.urgentes.map((u) => `${u.nome}: ${u.motivo === "atraso" ? "atrasado" : "o cliente pediu ajuste"}`),
			...d.publicacoes
				.filter((x) => !x.amanha)
				.map(
					(x) =>
						`${new Date(x.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })} publica ${x.nome} (${x.cliente})`,
				),
		];
		await enfileirarEmail(
			emailResumoDoDia({
				para: p.email,
				nome: p.apelido || p.nome,
				data: maiuscula(dataPorExtenso(agora)),
				linhas,
				itens,
				url: `${urlBase()}/`,
			}),
		);
		await registrarAviso("membro", p.id, `resumo_${hoje}`);
		enviados++;
	}
	return { enviados };
}

// ── lixeira.purgar (4h) ────────────────────────────────────────────────
/** Apaga de vez o que está na lixeira há mais de 30 dias (ver src/lib/lixeira.ts). */
export { purgarLixeira } from "@/lib/lixeira";
