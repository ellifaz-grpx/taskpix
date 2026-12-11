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

const horaMin = new Intl.DateTimeFormat("pt-BR", {
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
	timeZone: FUSO,
});
const diaIso = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: FUSO });

/** Diferença em dias de calendário (fuso de São Paulo): positivo = `d` está no futuro. */
export function diasAte(d: Date, agora = new Date()) {
	const dia = (x: Date) => Date.parse(`${diaIso.format(x)}T00:00:00Z`);
	return Math.round((dia(d) - dia(agora)) / 86_400_000);
}

/** "hoje, 9:12" · "ontem" · "há 3 dias" · "10 dez" */
export function quandoPassado(d: Date, agora = new Date()) {
	const n = -diasAte(d, agora);
	if (n <= 0) return `hoje, ${horaMin.format(d).replace(/^0/, "")}`;
	if (n === 1) return "ontem";
	if (n < 7) return `há ${n} dias`;
	return dataCurta(d);
}

/** "Expira hoje" · "Expira amanhã" · "Expira em 5 dias" */
export function expiraEm(d: Date, agora = new Date()) {
	const n = diasAte(d, agora);
	return n <= 0 ? "Expira hoje" : n === 1 ? "Expira amanhã" : `Expira em ${n} dias`;
}

/** "17 de dezembro" */
export const diaEMes = (d: Date) =>
	new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: FUSO }).format(d);
