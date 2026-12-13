import "server-only";
import { and, asc, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { cliente, configuracao, criativo, horasEstimadas, membro, pauta, projeto } from "@/db/schema";
import { horasDoTrecho, type Selo, seloDe, semanaAtual, somar, type TabelaHoras } from "@/lib/capacidade-comum";
import {
	type Area,
	areaDoRecebimento,
	type Fase,
	HORAS_PADRAO,
	PASSOS,
	type Passo,
	type StatusCriativo,
	type TipoCriativo,
} from "@/lib/fluxo";
import { isoDoDia } from "@/lib/formato";

export { segundaDe, semanaAtual } from "@/lib/capacidade-comum";

/**
 * Carga da equipe (design/Equipe): soma as horas estimadas do que está com cada pessoa, contra a capacidade
 * da semana (membro.horas_semana). Entram os criativos com prazo na semana; na semana atual, também os
 * atrasados e os sem prazo. As horas se espalham pelos dias úteis que faltam até o prazo.
 */

export async function tabelaDeHoras(): Promise<TabelaHoras> {
	const linhas = await db.select().from(horasEstimadas);
	const t: TabelaHoras = structuredClone(HORAS_PADRAO);
	for (const l of linhas) {
		const p = l.passo as Passo;
		t[p] = { ...(t[p] ?? {}), [l.tipo]: Number(l.horas) };
	}
	return t;
}

async function alertaPct() {
	const [c] = await db
		.select({ valor: configuracao.valor })
		.from(configuracao)
		.where(eq(configuracao.chave, "capacidade.alerta_pct"));
	const n = Number(c?.valor);
	return Number.isFinite(n) && n > 0 ? n : 100;
}

const vivo = and(
	isNull(criativo.excluidoEm),
	isNull(pauta.excluidoEm),
	isNull(projeto.excluidoEm),
	isNull(cliente.excluidoEm),
	ne(cliente.status, "arquivado"),
);

export type CargaPessoa = {
	id: string;
	nome: string;
	nomeCurto: string;
	perfil: "direcao" | "gestor" | "colaborador";
	areas: Area[];
	capacidade: number;
	horas: number;
	pct: number;
	selo: Selo;
	fases: Record<Fase, number>;
	/** Horas de seg a sex. */
	dias: number[];
	naPauta: number;
	atrasados: number;
	proximaEntrega: string | null;
};

export async function cargaDaEquipe(semanaBruta?: string | null, agora = new Date()) {
	const hoje = isoDoDia(agora);
	const atual = semanaAtual(hoje);
	const inicio = semanaBruta && /^\d{4}-\d{2}-\d{2}$/.test(semanaBruta) ? semanaBruta : atual;
	const sexta = somar(inicio, 4);
	const domingo = somar(inicio, 6);
	const ehAtual = inicio === atual;
	const diasUteis = [0, 1, 2, 3, 4].map((k) => somar(inicio, k));

	const [tabela, alerta, pessoas, cs] = await Promise.all([
		tabelaDeHoras(),
		alertaPct(),
		db
			.select({
				id: membro.id,
				nome: membro.nome,
				apelido: membro.apelido,
				perfil: membro.perfil,
				areas: membro.areas,
				horasSemana: membro.horasSemana,
			})
			.from(membro)
			.where(eq(membro.ativo, true))
			.orderBy(asc(membro.nome)),
		db
			.select({
				id: criativo.id,
				tipo: criativo.tipo,
				status: criativo.status,
				prazo: criativo.prazo,
				responsavelId: criativo.responsavelId,
			})
			.from(criativo)
			.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(and(isNotNull(criativo.responsavelId), ne(criativo.status, "concluido"), vivo)),
	]);

	const porPessoa = new Map<string, typeof cs>();
	for (const c of cs) {
		const l = porPessoa.get(c.responsavelId as string) ?? [];
		l.push(c);
		porPessoa.set(c.responsavelId as string, l);
	}

	const cargas: CargaPessoa[] = pessoas.map((p) => {
		const meus = porPessoa.get(p.id) ?? [];
		const fases: Record<Fase, number> = { planejamento: 0, captacao: 0, criacao: 0, entrega: 0 };
		const dias = [0, 0, 0, 0, 0];
		for (const c of meus) {
			const prazo = c.prazo;
			const naSemana = prazo ? prazo >= inicio && prazo <= domingo : false;
			const entra = naSemana || (ehAtual && (!prazo || prazo < inicio));
			if (!entra) continue;
			const h = horasDoTrecho(c.status as StatusCriativo, c.tipo as TipoCriativo, tabela);
			if (!h.total) continue;
			for (const f of Object.keys(fases) as Fase[]) fases[f] += h.porFase[f];
			// Dias em que dá para fazer: de hoje (na semana atual) até o prazo (ou sexta).
			const primeiro = ehAtual && hoje > inicio ? hoje : inicio;
			const ultimo = prazo && prazo < sexta ? prazo : sexta;
			let livres = diasUteis.map((d, i) => (d >= primeiro && d <= ultimo ? i : -1)).filter((i) => i >= 0);
			if (!livres.length) {
				// Atrasado ou prazo antes de hoje: cai no primeiro dia útil que sobra.
				const i = diasUteis.findIndex((d) => d >= primeiro);
				livres = [i >= 0 ? i : 4];
			}
			for (const i of livres) dias[i] = (dias[i] ?? 0) + h.total / livres.length;
		}
		const horas = fases.planejamento + fases.captacao + fases.criacao + fases.entrega;
		const capacidade = p.horasSemana || 40;
		const pct = Math.round((horas / capacidade) * 100);
		const futuros = meus.map((c) => c.prazo).filter((d): d is string => !!d && d >= hoje);
		return {
			id: p.id,
			nome: p.nome,
			nomeCurto: p.apelido || p.nome.split(" ")[0] || p.nome,
			perfil: p.perfil,
			areas: p.areas as Area[],
			capacidade,
			horas,
			pct,
			selo: seloDe(pct, alerta),
			fases,
			dias,
			naPauta: meus.length,
			atrasados: meus.filter((c) => c.prazo && c.prazo < hoje).length,
			proximaEntrega: futuros.sort()[0] ?? null,
		};
	});
	// A Direção só aparece quando tem algo com ela.
	const equipe = cargas.filter((c) => c.perfil !== "direcao" || c.naPauta > 0);
	return { inicio, sexta, atual, ehAtual, hoje, alerta, pessoas: equipe, tabela };
}

export type CargaDaEquipe = Awaited<ReturnType<typeof cargaDaEquipe>>;

/** Criativos esperando nas bandejas, com as horas do trecho e quem sugerir (menor carga da área). */
export async function bandejasComSugestao(carga: CargaDaEquipe) {
	const linhas = await db
		.select({
			id: criativo.id,
			nome: criativo.nome,
			tipo: criativo.tipo,
			status: criativo.status,
			prazo: criativo.prazo,
			cliente: cliente.nome,
		})
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(and(inArray(criativo.status, ["preparacao", "organizacao"]), ne(pauta.status, "aguardando_direcao"), vivo))
		.orderBy(asc(criativo.prazo), asc(criativo.nome));
	return linhas.map((l) => {
		const status = l.status as StatusCriativo;
		const area = areaDoRecebimento(status) as Area;
		const h = horasDoTrecho(status, l.tipo as TipoCriativo, carga.tabela).total;
		const daArea = carga.pessoas.filter((p) => p.areas.includes(area));
		const sugestao = [...(daArea.length ? daArea : carga.pessoas)].sort((a, b) => a.pct - b.pct)[0] ?? null;
		return {
			id: l.id,
			nome: l.nome,
			cliente: l.cliente,
			area,
			passo: PASSOS[status as Passo].rotulo,
			horas: h,
			prazo: l.prazo,
			sugestaoId: sugestao?.id ?? null,
		};
	});
}

/** Para o seletor de responsável: % da semana atual de cada pessoa. */
export async function pctDaSemana() {
	const c = await cargaDaEquipe();
	return Object.fromEntries(c.pessoas.map((p) => [p.id, p.pct])) as Record<string, number>;
}
