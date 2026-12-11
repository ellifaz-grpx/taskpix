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

// ── Datas sem hora (colunas `date` do banco chegam como "AAAA-MM-DD") ──

/** Dia de calendário em São Paulo, "AAAA-MM-DD". */
export const isoDoDia = (d: Date) => diaIso.format(d);

/** "2026-12-21" → Date ao meio-dia UTC (o mesmo dia em qualquer fuso do Brasil). */
export const deIso = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** Dias de `de` até `ate` (positivo = `ate` depois). */
export const diasEntre = (de: string, ate: string) =>
	Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

/** "31 dez 2026" */
export const dataComAno = (iso: string) => `${dataCurta(deIso(iso))} ${iso.slice(0, 4)}`;

/** "1 dia" · "3 dias" */
export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Soma meses a uma data "AAAA-MM-DD". */
export function somarMeses(iso: string, meses: number) {
	const [a, m, d] = iso.split("-").map(Number) as [number, number, number];
	const x = new Date(Date.UTC(a, m - 1 + meses, d));
	return x.toISOString().slice(0, 10);
}

/** Meses inteiros entre duas datas (arredondado). */
export const mesesEntre = (de: string, ate: string) => Math.round(diasEntre(de, ate) / 30.44);

export const iniciais = (nome: string) =>
	nome
		.trim()
		.split(/\s+/)
		.filter((p) => !/^(de|da|do|das|dos|e)$/i.test(p))
		.map((p) => p[0])
		.join("")
		.slice(0, 2)
		.toUpperCase();
