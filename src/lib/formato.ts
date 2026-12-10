/** Formatos pt-BR do sistema (CLAUDE.md → Convenções). Fuso America/Sao_Paulo. */
import type { Area } from "./fluxo";

export const FUSO = "America/Sao_Paulo";

export const ROTULO_AREA: Record<Area, string> = {
	planejamento: "Planejamento",
	captacao: "Captação",
	criacao: "Criação",
	atendimento: "Atendimento",
	trafego: "Tráfego",
};

const diaMes = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: FUSO });
const completa = new Intl.DateTimeFormat("pt-BR", {
	day: "2-digit",
	month: "2-digit",
	year: "numeric",
	timeZone: FUSO,
});
const extenso = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: FUSO });
const hora = new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hourCycle: "h23", timeZone: FUSO });
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/** "10 dez" */
export const dataCurta = (d: Date) => diaMes.format(d).replace(".", "").replace(" de ", " ");
/** "10/12/2026" */
export const dataCompleta = (d: Date) => completa.format(d);
/** "quinta-feira, 10 de dezembro" */
export const dataPorExtenso = (d: Date) => extenso.format(d);
/** "R$ 4.800" (sem centavos). Normaliza o espaço especial do Intl. */
export const reais = (v: number) => moeda.format(v).replace(/ /g, " ");

/** "quinta-feira…" → "Quinta-feira…" */
export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function saudacao(d: Date) {
	const h = Number(hora.format(d));
	return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}
