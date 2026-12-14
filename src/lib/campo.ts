import { enviaParaDrive } from "@/lib/drive-envio";
import "server-only";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { arquivo, cliente, criativo, pauta, projeto } from "@/db/schema";
import { urlDeVisualizacao } from "@/lib/armazenamento";
import { moverCriativo } from "@/lib/criativos";
import { ErroDeRegra } from "@/lib/erros";
import { type Ator, PROPORCAO, ROTULO_TIPO, type StatusCriativo } from "@/lib/fluxo";
import { isoDoDia } from "@/lib/formato";
import { pastaEfetiva } from "@/lib/pasta-drive-comum";
import { garantir } from "@/lib/permissoes";

/** Captação em campo no celular (design/Captacao-Hoje, Captacao-Roteiro, Captacao-Envio). */

const vivo = and(
	isNull(criativo.excluidoEm),
	isNull(pauta.excluidoEm),
	isNull(projeto.excluidoEm),
	isNull(cliente.excluidoEm),
	ne(cliente.status, "arquivado"),
);

const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const diaCurto = new Intl.DateTimeFormat("pt-BR", {
	weekday: "short",
	day: "2-digit",
	month: "2-digit",
	timeZone: "America/Sao_Paulo",
});

/** "Hoje · 14:00", "Amanhã · 09:00", "sex., 18/12 · 10:00" ou "Sem horário". */
export function quandoDaCaptacao(em: Date | null, agora = new Date()) {
	if (!em) return { rotulo: "Sem horário marcado", dia: null as string | null };
	const d = isoDoDia(em);
	const hoje = isoDoDia(agora);
	const amanha = isoDoDia(new Date(agora.getTime() + 86_400_000));
	const prefixo = d === hoje ? "Hoje" : d === amanha ? "Amanhã" : diaCurto.format(em).replace(/\.$/, "");
	return { rotulo: `${prefixo} · ${hora.format(em)}`, dia: d };
}

/** Criativos em Captação com a pessoa, em ordem de horário (sem horário por último). */
export async function agendaDeCampo(ator: Ator, agora = new Date()) {
	garantir(ator, "criativo.produzir");
	const linhas = await db
		.select({
			id: criativo.id,
			nome: criativo.nome,
			tipo: criativo.tipo,
			blocos: criativo.blocos,
			captacaoEm: criativo.captacaoEm,
			local: criativo.captacaoLocal,
			contato: criativo.captacaoContato,
			cliente: cliente.nome,
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(and(vivo, eq(criativo.responsavelId, ator.membroId), eq(criativo.status, "captacao")))
		.orderBy(asc(criativo.captacaoEm), asc(criativo.prazo));
	const hoje = isoDoDia(agora);
	const amanha = isoDoDia(new Date(agora.getTime() + 86_400_000));
	const itens = linhas
		.map((l) => {
			const q = quandoDaCaptacao(l.captacaoEm, agora);
			const cenas = l.blocos ?? [];
			const gravadas = cenas.filter((c) => c.gravado).length;
			return {
				id: l.id,
				nome: l.nome,
				cliente: l.cliente,
				formato: `${ROTULO_TIPO[l.tipo]} ${PROPORCAO[l.tipo]}`,
				quando: q.rotulo,
				ehHoje: q.dia === hoje,
				local: l.local,
				contato: l.contato,
				cenas: cenas.length,
				gravadas,
				marcadas: cenas.map((c) => !!c.gravado),
				em: l.captacaoEm?.toISOString() ?? null,
			};
		})
		.sort((a, b) => (a.em === b.em ? 0 : a.em === null ? 1 : b.em === null ? -1 : a.em < b.em ? -1 : 1));
	return {
		itens,
		hoje: linhas.filter((l) => l.captacaoEm && isoDoDia(l.captacaoEm) === hoje).length,
		amanha: linhas.filter((l) => l.captacaoEm && isoDoDia(l.captacaoEm) === amanha).length,
	};
}

async function contextoDeCampo(criativoId: string) {
	const [x] = await db
		.select({
			c: criativo,
			pauta: {
				id: pauta.id,
				titulo: pauta.titulo,
				briefing: pauta.briefing,
				referencias: pauta.referencias,
				driveUrl: pauta.driveUrl,
				excluidoEm: pauta.excluidoEm,
			},
			projeto: { driveUrl: projeto.driveUrl, excluidoEm: projeto.excluidoEm },
			cliente: {
				nome: cliente.nome,
				status: cliente.status,
				driveUrl: cliente.driveUrl,
				excluidoEm: cliente.excluidoEm,
			},
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(criativo.id, criativoId));
	if (!x) throw new ErroDeRegra("Criativo não encontrado.");
	return x;
}

/** Roteiro e envio em campo: cenas, referências da pauta, material já enviado e a pasta no Drive. */
export async function criativoDeCampo(ator: Ator, criativoId: string) {
	garantir(ator, "criativo.produzir");
	const x = await contextoDeCampo(criativoId).catch(() => null);
	if (!x) return null;
	const lixeira = !!(x.c.excluidoEm || x.pauta.excluidoEm || x.projeto.excluidoEm || x.cliente.excluidoEm);
	const arquivos = await db
		.select({
			id: arquivo.id,
			nome: arquivo.nome,
			mime: arquivo.mime,
			tamanhoBytes: arquivo.tamanhoBytes,
			categoria: arquivo.categoria,
			criativoId: arquivo.criativoId,
			storageKey: arquivo.storageKey,
			origem: arquivo.origem,
			url: arquivo.url,
		})
		.from(arquivo)
		.where(and(eq(arquivo.pautaId, x.pauta.id), isNull(arquivo.excluidoEm)))
		.orderBy(asc(arquivo.criadoEm));
	const refs = arquivos.filter((a) => a.categoria === "referencia" && !a.criativoId);
	const imagens = await Promise.all(
		refs
			.filter((a) => a.origem === "sistema" && a.storageKey && a.mime?.startsWith("image/"))
			.slice(0, 4)
			.map(async (a) => ({ id: a.id, nome: a.nome, ver: await urlDeVisualizacao(a.storageKey as string) })),
	);
	const material = await db
		.select({ id: arquivo.id, nome: arquivo.nome, mime: arquivo.mime, tamanhoBytes: arquivo.tamanhoBytes })
		.from(arquivo)
		.where(and(eq(arquivo.criativoId, criativoId), eq(arquivo.categoria, "conteudo"), isNull(arquivo.excluidoEm)))
		.orderBy(asc(arquivo.criadoEm));
	const status = x.c.status as StatusCriativo;
	return {
		id: x.c.id,
		nome: x.c.nome,
		tipo: x.c.tipo,
		formato: `${ROTULO_TIPO[x.c.tipo]} ${PROPORCAO[x.c.tipo]}`,
		cliente: x.cliente.nome,
		status,
		meu: x.c.responsavelId === ator.membroId,
		editavel: !lixeira && x.cliente.status !== "arquivado",
		quando: quandoDaCaptacao(x.c.captacaoEm).rotulo,
		local: x.c.captacaoLocal,
		contato: x.c.captacaoContato,
		cenas: (x.c.blocos ?? []).map((b) => ({ rotulo: b.rotulo, texto: b.texto, nota: b.nota, gravado: !!b.gravado })),
		dica: (x.pauta.briefing ?? "").trim().slice(0, 280),
		referencias: { imagens, links: (x.pauta.referencias ?? []).slice(0, 4) },
		material: material.map((m) => ({ ...m, tamanhoBytes: m.tamanhoBytes ?? 0 })),
		noDrive: await enviaParaDrive(x.c.id),
		pasta: pastaEfetiva([
			{ nivel: "criativo", url: x.c.driveUrl },
			{ nivel: "pauta", url: x.pauta.driveUrl },
			{ nivel: "projeto", url: x.projeto.driveUrl },
			{ nivel: "cliente", url: x.cliente.driveUrl },
		]),
	};
}
export type CriativoDeCampo = NonNullable<Awaited<ReturnType<typeof criativoDeCampo>>>;

function exigirEditavel(x: Awaited<ReturnType<typeof contextoDeCampo>>) {
	if (x.c.excluidoEm || x.pauta.excluidoEm || x.projeto.excluidoEm || x.cliente.excluidoEm)
		throw new ErroDeRegra("Este criativo está na lixeira.");
	if (x.cliente.status === "arquivado") throw new ErroDeRegra("Cliente arquivado: projeto só para consulta.");
}

/** Marca ou desmarca uma cena como gravada (vale repetir: o celular pode reenviar depois de ficar sem internet). */
export async function marcarCena(ator: Ator, criativoId: string, indice: number, gravado: boolean) {
	garantir(ator, "criativo.produzir");
	await db.transaction(async (tx) => {
		const [c] = await tx
			.select({ blocos: criativo.blocos })
			.from(criativo)
			.where(eq(criativo.id, criativoId))
			.for("update");
		if (!c) throw new ErroDeRegra("Criativo não encontrado.");
		const x = await contextoDeCampo(criativoId);
		exigirEditavel(x);
		const blocos = c.blocos ?? [];
		if (!Number.isInteger(indice) || indice < 0 || indice >= blocos.length)
			throw new ErroDeRegra("Cena não encontrada.");
		await tx
			.update(criativo)
			.set({ blocos: blocos.map((b, i) => (i === indice ? { ...b, gravado } : b)) })
			.where(eq(criativo.id, criativoId));
	});
}

export const Captacao = z.object({
	/** "AAAA-MM-DDTHH:mm" no horário de Brasília, ou vazio. */
	em: z.string().regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, "Data ou horário inválido."),
	local: z
		.string()
		.trim()
		.max(300)
		.transform((v) => v || null),
	contato: z
		.string()
		.trim()
		.max(200)
		.transform((v) => v || null),
});

/** Quando, onde e com quem: preenchido na tela do criativo, aparece no celular de quem capta. */
export async function salvarCaptacao(ator: Ator, criativoId: string, dados: z.input<typeof Captacao>) {
	garantir(ator, "criativo.produzir");
	const r = Captacao.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(r.error.issues[0]?.message ?? "Confira os dados.");
	const x = await contextoDeCampo(criativoId);
	exigirEditavel(x);
	await db
		.update(criativo)
		.set({
			captacaoEm: r.data.em ? new Date(`${r.data.em}:00-03:00`) : null,
			captacaoLocal: r.data.local,
			captacaoContato: r.data.contato,
		})
		.where(eq(criativo.id, criativoId));
}

/**
 * Concluir captação: avança de Captação para Decupagem pela porta única (moverCriativo).
 * Se já saiu de Captação (reenvio da fila do celular), não faz nada.
 */
export async function concluirCaptacao(ator: Ator & { nome: string }, criativoId: string) {
	const x = await contextoDeCampo(criativoId);
	if (x.c.status !== "captacao") return { jaConcluida: true, status: x.c.status };
	await moverCriativo(ator, criativoId, { tipo: "avancar" });
	return { jaConcluida: false, status: "decupagem" };
}
