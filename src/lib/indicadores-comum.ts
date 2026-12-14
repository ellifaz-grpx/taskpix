/**
 * Indicadores (design/Indicadores, M-Indicadores): cálculos puros, sem banco.
 * A base é o histórico de passos de cada criativo (criativo_transicao).
 *
 * - Entregue: a primeira vez que o criativo foi enviado ao cliente (Aprovação) ou, por atalho, passou para a Entrega.
 * - Pontualidade: entregues até o prazo do criativo ÷ entregues. Sem prazo conta como no prazo.
 * - Atraso médio: dias de atraso, em média, dos entregues fora do prazo.
 * - Refação: dos enviados ao portal pela primeira vez no período, quantos voltaram com ajuste do cliente.
 * - Aprovados de primeira: dos que tiveram a primeira resposta do cliente no período, quantos foram aprovados nela.
 * - Tempo de aprovação: dias entre o envio ao portal e a resposta do cliente, em média.
 */
import { faseDo, type StatusCriativo } from "@/lib/fluxo";
import { diasEntre, isoDoDia } from "@/lib/formato";

export type Transicao = { para: StatusCriativo; tipo: string; por: string | null; em: Date };
export type CriativoBase = {
	id: string;
	clienteId: string;
	prazo: string | null;
	responsavelId: string | null;
	/** Em ordem de data. */
	transicoes: Transicao[];
};
export type DecisaoBase = { decisao: "aprovado" | "ajuste"; motivo: string | null; em: Date };

/** Período fechado-aberto em dias (AAAA-MM-DD): início entra, fim não. */
export type Periodo = { inicio: string; fim: string };

export type Resumo = {
	entregues: number;
	noPrazo: number;
	pontualidade: number | null;
	atrasoMedio: number | null;
	enviados: number;
	comAjuste: number;
	refacao: number | null;
	respondidos: number;
	deprimeira: number;
	aprovadosPrimeira: number | null;
	tempoAprovacao: number | null;
};

const DIA = 86_400_000;
const dentro = (d: string, p: Periodo) => d >= p.inicio && d < p.fim;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
const um = (v: number) => Math.round(v * 10) / 10;
const ENTREGA: StatusCriativo[] = ["aprovacao", "entrega", "agendamento", "concluido"];
const RESPOSTA = ["ajuste_cliente", "aprovado_cliente"];

export function resumir(criativos: CriativoBase[], p: Periodo): Resumo {
	let entregues = 0;
	let noPrazo = 0;
	let atrasados = 0;
	let somaAtraso = 0;
	let enviados = 0;
	let comAjuste = 0;
	let respondidos = 0;
	let deprimeira = 0;
	let somaEspera = 0;
	let esperas = 0;
	for (const c of criativos) {
		const ts = c.transicoes;
		const entrega = ts.find((t) => ENTREGA.includes(t.para));
		if (entrega) {
			const dia = isoDoDia(entrega.em);
			if (dentro(dia, p)) {
				entregues++;
				const atraso = c.prazo ? diasEntre(c.prazo, dia) : 0;
				if (atraso > 0) {
					atrasados++;
					somaAtraso += atraso;
				} else noPrazo++;
			}
		}
		const envio = ts.find((t) => t.para === "aprovacao");
		if (envio && dentro(isoDoDia(envio.em), p)) {
			enviados++;
			if (ts.some((t) => t.tipo === "ajuste_cliente")) comAjuste++;
		}
		const respostas = ts.filter((t) => RESPOSTA.includes(t.tipo));
		const primeira = respostas[0];
		if (primeira && dentro(isoDoDia(primeira.em), p)) {
			respondidos++;
			if (primeira.tipo === "aprovado_cliente") deprimeira++;
		}
		for (const r of respostas) {
			if (!dentro(isoDoDia(r.em), p)) continue;
			const antes = ts.filter((t) => t.para === "aprovacao" && t.em <= r.em).at(-1);
			if (!antes) continue;
			somaEspera += (r.em.getTime() - antes.em.getTime()) / DIA;
			esperas++;
		}
	}
	return {
		entregues,
		noPrazo,
		pontualidade: pct(noPrazo, entregues),
		atrasoMedio: atrasados ? um(somaAtraso / atrasados) : null,
		enviados,
		comAjuste,
		refacao: pct(comAjuste, enviados),
		respondidos,
		deprimeira,
		aprovadosPrimeira: pct(deprimeira, respondidos),
		tempoAprovacao: esperas ? um(somaEspera / esperas) : null,
	};
}

/** Quem trabalhou no criativo: quem moveu algum passo, mais o responsável atual. */
export function participantes(c: CriativoBase) {
	const s = new Set<string>();
	for (const t of c.transicoes) if (t.por) s.add(t.por);
	if (c.responsavelId) s.add(c.responsavelId);
	return s;
}

export const GRUPOS_DE_TEMPO = [
	{ id: "planejamento", nome: "Planejamento" },
	{ id: "captacao", nome: "Captação" },
	{ id: "criacao", nome: "Criação" },
	{ id: "aprovacao", nome: "Aprovação do cliente" },
	{ id: "entrega", nome: "Entrega e agendamento" },
] as const;
type Grupo = (typeof GRUPOS_DE_TEMPO)[number]["id"];

const grupoDo = (s: StatusCriativo): Grupo | null =>
	s === "concluido" ? null : s === "aprovacao" ? "aprovacao" : (faseDo(s) as Grupo);

/** Dias médios em cada fase, por criativo, contando os trechos que terminaram no período. */
export function tempoPorFase(criativos: CriativoBase[], p: Periodo) {
	const soma: Record<Grupo, number> = { planejamento: 0, captacao: 0, criacao: 0, aprovacao: 0, entrega: 0 };
	const quem: Record<Grupo, Set<string>> = {
		planejamento: new Set(),
		captacao: new Set(),
		criacao: new Set(),
		aprovacao: new Set(),
		entrega: new Set(),
	};
	for (const c of criativos) {
		const ts = c.transicoes;
		for (let i = 0; i < ts.length - 1; i++) {
			const a = ts[i] as Transicao;
			const b = ts[i + 1] as Transicao;
			const g = grupoDo(a.para);
			if (!g || !dentro(isoDoDia(b.em), p)) continue;
			soma[g] += (b.em.getTime() - a.em.getTime()) / DIA;
			quem[g].add(c.id);
		}
	}
	const linhas = GRUPOS_DE_TEMPO.map((g) => ({
		...g,
		dias: quem[g.id].size ? um(soma[g.id] / quem[g.id].size) : 0,
	}));
	const maior = Math.max(...linhas.map((l) => l.dias));
	return linhas.map((l) => ({ ...l, gargalo: maior > 0 && l.dias === maior }));
}

/** Motivos dos pedidos de ajuste no período, em % do total. */
export function motivos(decisoes: DecisaoBase[], p: Periodo) {
	const ajustes = decisoes.filter((d) => d.decisao === "ajuste" && dentro(isoDoDia(d.em), p));
	const conta = new Map<string, number>();
	for (const d of ajustes) conta.set(d.motivo ?? "Sem motivo", (conta.get(d.motivo ?? "Sem motivo") ?? 0) + 1);
	return [...conta.entries()]
		.map(([nome, n]) => ({ nome, n, pct: Math.round((n / ajustes.length) * 100) }))
		.sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome));
}

// ── Períodos ────────────────────────────────────────────────────────────

export const PERIODOS = [
	{ id: "mes", nome: "Este mês", meses: 1 },
	{ id: "3m", nome: "Últimos 3 meses", meses: 3 },
	{ id: "6m", nome: "Últimos 6 meses", meses: 6 },
	{ id: "ano", nome: "Este ano", meses: 0 },
] as const;
export type IdPeriodo = (typeof PERIODOS)[number]["id"];

const MESES = [
	"janeiro",
	"fevereiro",
	"março",
	"abril",
	"maio",
	"junho",
	"julho",
	"agosto",
	"setembro",
	"outubro",
	"novembro",
	"dezembro",
];
const CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/** Primeiro dia do mês de `iso` deslocado `n` meses. */
export function inicioDoMes(iso: string, n = 0) {
	const a = Number(iso.slice(0, 4));
	const m = Number(iso.slice(5, 7)) - 1 + n;
	const ano = a + Math.floor(m / 12);
	const mes = ((m % 12) + 12) % 12;
	return `${ano}-${String(mes + 1).padStart(2, "0")}-01`;
}

const mesNome = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1] as string;
const maiusc = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const mesCurto = (iso: string) => CURTOS[Number(iso.slice(5, 7)) - 1] as string;

function rotulo(p: Periodo) {
	const ultimo = inicioDoMes(p.fim, -1);
	if (p.inicio === ultimo) return `${maiusc(mesNome(p.inicio))} ${p.inicio.slice(0, 4)}`;
	const mesmoAno = p.inicio.slice(0, 4) === ultimo.slice(0, 4);
	return `${maiusc(mesNome(p.inicio))}${mesmoAno ? "" : ` ${p.inicio.slice(0, 4)}`} a ${mesNome(ultimo)} ${ultimo.slice(0, 4)}`;
}
function rotuloCurto(p: Periodo) {
	const ultimo = inicioDoMes(p.fim, -1);
	return p.inicio === ultimo ? mesNome(p.inicio) : `${mesNome(p.inicio)} a ${mesNome(ultimo)}`;
}

/** Período escolhido (até o fim do mês de hoje) e o anterior, do mesmo tamanho. */
export function periodos(id: IdPeriodo, hoje: string) {
	const fim = inicioDoMes(hoje, 1);
	const def = PERIODOS.find((x) => x.id === id) ?? PERIODOS[0];
	const meses = def.meses || Number(hoje.slice(5, 7));
	const atual = { inicio: inicioDoMes(hoje, 1 - meses), fim };
	const anterior =
		id === "ano"
			? { inicio: inicioDoMes(atual.inicio, -12), fim: inicioDoMes(fim, -12) }
			: { inicio: inicioDoMes(atual.inicio, -meses), fim: atual.inicio };
	return {
		atual,
		anterior,
		meses,
		titulo: `${rotulo(atual)} · comparado com ${id === "ano" ? `o mesmo período de ${anterior.inicio.slice(0, 4)}` : rotuloCurto(anterior)}`,
		vs: id === "ano" ? anterior.inicio.slice(0, 4) : rotuloCurto(anterior),
	};
}

/** Os 6 meses que terminam no mês de `fim` (exclusivo). */
export const seisMeses = (fim: string): Periodo[] =>
	Array.from({ length: 6 }, (_, i) => ({ inicio: inicioDoMes(fim, i - 6), fim: inicioDoMes(fim, i - 5) }));

// ── Metas e selos ──────────────────────────────────────────────────────

export type Selo = "ok" | "perto" | "fora";
export const SELOS: Record<Selo, { nome: string; bg: string; fg: string }> = {
	ok: { nome: "Na meta", bg: "#F0FDF4", fg: "#166534" },
	perto: { nome: "Perto", bg: "#FFF7ED", fg: "#9A3412" },
	fora: { nome: "Fora", bg: "#FEF2F2", fg: "#B91C1C" },
};

/**
 * Perto da meta: até 10 pontos abaixo (% maior é melhor), até 5 pontos acima (% menor é melhor),
 * até meio dia acima (dias) ou 85% da meta (quantidade).
 */
export function seloDe(v: number | null, meta: number, tipo: "pct_maior" | "pct_menor" | "dias" | "qtd"): Selo | null {
	if (v === null) return null;
	if (tipo === "pct_maior") return v >= meta ? "ok" : v >= meta - 10 ? "perto" : "fora";
	if (tipo === "pct_menor") return v <= meta ? "ok" : v <= meta + 5 ? "perto" : "fora";
	if (tipo === "dias") return v <= meta ? "ok" : v <= meta + 0.5 ? "perto" : "fora";
	return v >= meta ? "ok" : v >= meta * 0.85 ? "perto" : "fora";
}
