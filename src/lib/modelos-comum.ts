/** Modelos de pauta (design/Modelos, M-Modelos): regras de datas e rótulos, sem dependências de servidor. */
import { somarDias } from "@/lib/calendario-comum";
import type { FormatoCriativo, TipoCriativo } from "@/lib/fluxo";
import { deIso, isoDoDia } from "@/lib/formato";

export const RECORRENCIAS = ["mensal", "trimestral", "sob_demanda"] as const;
export type Recorrencia = (typeof RECORRENCIAS)[number];
export const ROTULO_RECORRENCIA: Record<Recorrencia, string> = {
	mensal: "Mensal",
	trimestral: "Trimestral",
	sob_demanda: "Sob demanda",
};

/** Semanas do mês em que um criativo do modelo pode publicar. */
export const SEMANAS = [1, 2, 3, 4] as const;

/** Horário de publicação sugerido por formato (horário de Brasília). */
export const HORA_PUBLICACAO: Record<FormatoCriativo, number> = {
	reels: 18,
	post: 12,
	carrossel: 10,
	stories: 9,
	anuncio: 8,
};

const MESES = [
	"Janeiro",
	"Fevereiro",
	"Março",
	"Abril",
	"Maio",
	"Junho",
	"Julho",
	"Agosto",
	"Setembro",
	"Outubro",
	"Novembro",
	"Dezembro",
];

/** "2027-01" → "Janeiro 2027". */
export const nomeDoMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;

/** O mês de hoje e os próximos, em "AAAA-MM". */
export function mesesParaEscolher(hojeIso: string, quantos = 4) {
	const [a, m] = hojeIso.split("-").map(Number) as [number, number];
	return Array.from({ length: quantos }, (_, i) => {
		const t = (m - 1 + i) % 12;
		const ano = a + Math.floor((m - 1 + i) / 12);
		return `${ano}-${String(t + 1).padStart(2, "0")}`;
	});
}

/** Primeira segunda-feira do mês (início da semana 1). */
export function primeiraSegunda(mes: string) {
	const d1 = `${mes}-01`;
	const dow = deIso(d1).getUTCDay();
	return somarDias(d1, (8 - dow) % 7);
}

/** Volta N dias úteis (sem sábado e domingo). */
export function diasUteisAntes(iso: string, n: number) {
	let d = iso;
	let falta = n;
	while (falta > 0) {
		d = somarDias(d, -1);
		const w = deIso(d).getUTCDay();
		if (w !== 0 && w !== 6) falta--;
	}
	return d;
}

/** Publicação na quarta-feira da semana escolhida; prazo de produção N dias úteis antes. */
export function datasDoItem(mes: string, semana: number, diasUteis: number) {
	const publicacao = somarDias(primeiraSegunda(mes), (semana - 1) * 7 + 2);
	return { publicacao, prazo: diasUteisAntes(publicacao, diasUteis) };
}

export const momentoDaPublicacao = (dia: string, tipo: TipoCriativo) =>
	new Date(`${dia}T${String(tipo === "tarefa" ? 9 : HORA_PUBLICACAO[tipo]).padStart(2, "0")}:00:00-03:00`);

/** Troca [MÊS] pelo mês escolhido; o resto dos [colchetes] fica para a equipe preencher. */
export const preencherMes = (texto: string, mes: string) =>
	texto.replace(/\[(MÊS|mês|MES|mes)\]/g, nomeDoMes(mes).split(" ")[0] as string);

/** "Plano de mídia mensal" + "2027-01" → "Plano de mídia · Janeiro 2027". */
export const nomeDaPauta = (modelo: string, mes: string) =>
	`${modelo.replace(/\s+(mensal|trimestral)$/i, "")} · ${nomeDoMes(mes)}`;

export const hojeIso = () => isoDoDia(new Date());
