import "server-only";
import { and, eq, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import {
	arquivo,
	auditoria,
	cliente,
	clienteContato,
	clienteStatusHistorico,
	contrato,
	criativo,
	membro,
	pauta,
	preferenciaNotificacao,
	projeto,
	versao,
} from "@/db/schema";
import { apagarDoArmazenamento } from "@/lib/armazenamento";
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

/**
 * Apaga de vez cliente, projeto, pauta e criativo que estão na lixeira há mais de 30 dias,
 * com os arquivos do storage. Fica um registro na auditoria.
 */
export async function purgarLixeira(agora = new Date()) {
	const limite = new Date(agora.getTime() - (await regra("lixeira.dias")) * DIA);
	const velho = <T extends { excluidoEm: unknown }>(t: T) =>
		and(isNotNull(t.excluidoEm as never), lt(t.excluidoEm as never, limite));
	const chaves: string[] = [];
	const apagados = { clientes: 0, projetos: 0, pautas: 0, criativos: 0 };

	await db.transaction(async (tx) => {
		const cs = await tx.select({ id: cliente.id }).from(cliente).where(velho(cliente));
		const clienteIds = cs.map((c) => c.id);
		const ps = await tx
			.select({ id: projeto.id })
			.from(projeto)
			.where(or(velho(projeto), clienteIds.length ? inArray(projeto.clienteId, clienteIds) : undefined));
		const projetoIds = ps.map((p) => p.id);
		const pas = await tx
			.select({ id: pauta.id })
			.from(pauta)
			.where(or(velho(pauta), projetoIds.length ? inArray(pauta.projetoId, projetoIds) : undefined));
		const pautaIds = pas.map((p) => p.id);
		const crs = await tx
			.select({ id: criativo.id })
			.from(criativo)
			.where(or(velho(criativo), pautaIds.length ? inArray(criativo.pautaId, pautaIds) : undefined));
		const criativoIds = crs.map((c) => c.id);
		const versaoIds = criativoIds.length
			? (await tx.select({ id: versao.id }).from(versao).where(inArray(versao.criativoId, criativoIds))).map(
					(v) => v.id,
				)
			: [];
		const contratoIds = clienteIds.length
			? (await tx.select({ id: contrato.id }).from(contrato).where(inArray(contrato.clienteId, clienteIds))).map(
					(c) => c.id,
				)
			: [];
		const dono = [
			clienteIds.length ? inArray(arquivo.clienteId, clienteIds) : undefined,
			contratoIds.length ? inArray(arquivo.contratoId, contratoIds) : undefined,
			projetoIds.length ? inArray(arquivo.projetoId, projetoIds) : undefined,
			pautaIds.length ? inArray(arquivo.pautaId, pautaIds) : undefined,
			criativoIds.length ? inArray(arquivo.criativoId, criativoIds) : undefined,
			versaoIds.length ? inArray(arquivo.versaoId, versaoIds) : undefined,
		].filter(Boolean);
		if (dono.length) {
			const arqs = await tx
				.select({ chave: arquivo.storageKey })
				.from(arquivo)
				.where(and(or(...dono), isNotNull(arquivo.storageKey)));
			chaves.push(...arqs.map((a) => a.chave as string));
		}

		// Do mais fundo para cima (criativo, pauta e projeto levam o resto por cascade).
		if (criativoIds.length) await tx.delete(criativo).where(inArray(criativo.id, criativoIds));
		if (pautaIds.length) await tx.delete(pauta).where(inArray(pauta.id, pautaIds));
		if (projetoIds.length) await tx.delete(projeto).where(inArray(projeto.id, projetoIds));
		if (clienteIds.length) {
			await tx.delete(arquivo).where(inArray(arquivo.clienteId, clienteIds));
			await tx.delete(contrato).where(inArray(contrato.clienteId, clienteIds));
			await tx.delete(clienteContato).where(inArray(clienteContato.clienteId, clienteIds));
			await tx.delete(clienteStatusHistorico).where(inArray(clienteStatusHistorico.clienteId, clienteIds));
			await tx.delete(cliente).where(inArray(cliente.id, clienteIds));
		}
		const registros = [
			...clienteIds.map((id) => ({ entidade: "cliente", entidadeId: id })),
			...projetoIds.map((id) => ({ entidade: "projeto", entidadeId: id })),
			...pautaIds.map((id) => ({ entidade: "pauta", entidadeId: id })),
			...criativoIds.map((id) => ({ entidade: "criativo", entidadeId: id })),
		];
		if (registros.length)
			await tx.insert(auditoria).values(registros.map((r) => ({ ...r, acao: "apagado_de_vez", dados: { job: true } })));
		Object.assign(apagados, {
			clientes: clienteIds.length,
			projetos: projetoIds.length,
			pautas: pautaIds.length,
			criativos: criativoIds.length,
		});
	});

	// Storage por último: se falhar, o registro já saiu e o arquivo fica órfão (melhor que o contrário).
	let arquivos = 0;
	for (const k of chaves) {
		try {
			await apagarDoArmazenamento(k);
			arquivos++;
		} catch (e) {
			console.error("lixeira.purgar: não apagou do storage", k, e);
		}
	}
	return { ...apagados, arquivos };
}
