import type { StatusCriativo } from "@/lib/fluxo";
import { deIso, isoDoDia } from "@/lib/formato";

/** Partes do calendário que servem ao servidor e à tela. */

export type SituacaoPublicacao = "publicado" | "agendado" | "aprovado" | "aguardando" | "ajuste" | "producao";

export const SITUACOES: Record<SituacaoPublicacao, { rotulo: string; bg: string; fg: string }> = {
	publicado: { rotulo: "Publicado", bg: "#F5F5F4", fg: "#57534E" },
	agendado: { rotulo: "Agendado", bg: "#F0FDFA", fg: "#115E59" },
	aprovado: { rotulo: "Aprovado", bg: "#ECFDF5", fg: "#166534" },
	aguardando: { rotulo: "Aguardando aprovação", bg: "#EFF6FF", fg: "#1E40AF" },
	ajuste: { rotulo: "Ajuste pedido", bg: "#FFF7ED", fg: "#9A3412" },
	producao: { rotulo: "Em produção", bg: "#F5F3FF", fg: "#5B21B6" },
};

/** Concluído = publicado; Agendamento = agendado; Entrega = aprovado pelo cliente; Aprovação = no portal. */
export function situacaoDe(status: StatusCriativo, ultimaTransicao?: string | null): SituacaoPublicacao {
	if (status === "concluido") return "publicado";
	if (status === "agendamento") return "agendado";
	if (status === "entrega") return "aprovado";
	if (status === "aprovacao") return "aguardando";
	if (ultimaTransicao === "ajuste_cliente") return "ajuste";
	return "producao";
}

const DIA = 86_400_000;
export const somarDias = (iso: string, n: number) => isoDoDia(new Date(deIso(iso).getTime() + n * DIA));
/** 0 = domingo. */
export const diaDaSemana = (iso: string) => deIso(iso).getUTCDay();

/** Dias que a grade mostra: o mês inteiro, de domingo a sábado; ou a semana do dia. */
export function periodo(vista: "mes" | "semana", dia: string) {
	if (vista === "semana") {
		const inicio = somarDias(dia, -diaDaSemana(dia));
		return { inicio, fim: somarDias(inicio, 6) };
	}
	const primeiro = `${dia.slice(0, 7)}-01`;
	const [a, m] = primeiro.split("-").map(Number) as [number, number];
	const ultimo = isoDoDia(new Date(Date.UTC(a, m, 0, 12)));
	return {
		inicio: somarDias(primeiro, -diaDaSemana(primeiro)),
		fim: somarDias(ultimo, 6 - diaDaSemana(ultimo)),
	};
}
