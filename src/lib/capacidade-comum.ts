import { faseDo, ORDEM_PASSOS, PASSOS, type Passo, type StatusCriativo, type TipoCriativo } from "@/lib/fluxo";
import { deIso, isoDoDia } from "@/lib/formato";

/** Partes da capacidade que servem ao servidor e à tela. */

export type TabelaHoras = Partial<Record<Passo, Partial<Record<TipoCriativo, number>>>>;

/** Onde a vez de uma pessoa acaba: na próxima bandeja ou no portal (tempo do cliente). */
const PARADAS: Passo[] = ["preparacao", "organizacao", "aprovacao"];

/**
 * Passos que a pessoa responsável ainda tem pela frente: do passo atual até a próxima bandeja ou o portal.
 * Num passo de bandeja, é o trecho de quem puxar.
 */
export function trecho(status: StatusCriativo): Passo[] {
	if (status === "concluido") return [];
	const i = ORDEM_PASSOS.indexOf(status);
	const r: Passo[] = [];
	for (let k = i; k < ORDEM_PASSOS.length; k++) {
		const p = ORDEM_PASSOS[k] as Passo;
		if (k > i && PARADAS.includes(p)) break;
		r.push(p);
	}
	return r;
}

/** Horas que faltam, por fase, para o trecho do criativo. */
export function horasDoTrecho(status: StatusCriativo, tipo: TipoCriativo, tabela: TabelaHoras) {
	const porFase = { planejamento: 0, captacao: 0, criacao: 0, entrega: 0 };
	for (const p of trecho(status)) {
		if (!PASSOS[p].contaHoras) continue;
		porFase[faseDo(p)] += tabela[p]?.[tipo] ?? 0;
	}
	return { porFase, total: porFase.planejamento + porFase.captacao + porFase.criacao + porFase.entrega };
}

const DIA = 86_400_000;
export const somar = (iso: string, n: number) => isoDoDia(new Date(deIso(iso).getTime() + n * DIA));
/** 0 = domingo. */
const dow = (iso: string) => deIso(iso).getUTCDay();
/** Segunda-feira da semana do dia. */
export const segundaDe = (iso: string) => somar(iso, -((dow(iso) + 6) % 7));
/** Semana que a equipe está planejando: a de hoje; no sábado e no domingo, a próxima. */
export const semanaAtual = (hoje: string) =>
	dow(hoje) === 0 || dow(hoje) === 6 ? segundaDe(somar(hoje, 2)) : segundaDe(hoje);

export type Selo = "folga" | "limite" | "sobrecarga";
export const SELOS: Record<Selo, { rotulo: string; bg: string; fg: string }> = {
	folga: { rotulo: "Com folga", bg: "#F0FDF4", fg: "#166534" },
	limite: { rotulo: "No limite", bg: "#FFF7ED", fg: "#9A3412" },
	sobrecarga: { rotulo: "Sobrecarregado", bg: "#FEF2F2", fg: "#B91C1C" },
};
export const seloDe = (pct: number, alerta = 100): Selo =>
	pct > alerta ? "sobrecarga" : pct >= 80 ? "limite" : "folga";

/** "6h" · "4,5h" */
export const fmtHoras = (h: number) => `${(Math.round(h * 10) / 10).toLocaleString("pt-BR")}h`;
