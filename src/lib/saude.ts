/**
 * Saúde e indicadores dos projetos (docs/01-dominio.md → "Projetos e saúde").
 * Funções puras: quem chama busca os dados (src/lib/projetos.ts) e passa aqui.
 *
 * - Em risco: pauta atrasada E ajuste do cliente pendente, OU pontualidade abaixo do limite de risco (70%),
 *   OU criativo atrasado há mais de 3 dias.
 * - Atenção: alguma pauta atrasada, ou pontualidade entre o limite de risco e a meta.
 * - No prazo: nada atrasado e pontualidade na meta.
 * - Concluído: todas as pautas entregues.
 */
import type { StatusCriativo } from "./fluxo";
import { diasEntre, plural } from "./formato";

export type Saude = "em_risco" | "atencao" | "no_prazo" | "concluido";

export const ROTULO_SAUDE: Record<Saude, string> = {
	em_risco: "Em risco",
	atencao: "Atenção",
	no_prazo: "No prazo",
	concluido: "Concluído",
};

/** Ordem de gravidade (para ordenar e para a saúde do cliente). */
export const GRAVIDADE: Record<Saude, number> = { em_risco: 0, atencao: 1, no_prazo: 2, concluido: 3 };

export type Metas = {
	/** Pontualidade mínima, em %. */
	pontualidade: number;
	/** Abaixo disto o projeto está Em risco, em %. */
	riscoPontualidade: number;
	/** Criativo atrasado há mais destes dias deixa o projeto Em risco. */
	riscoAtrasoDias: number;
};

export const METAS_PADRAO: Metas = { pontualidade: 90, riscoPontualidade: 70, riscoAtrasoDias: 3 };

export type PautaParaSaude = {
	prazo: string | null;
	status: "aguardando_direcao" | "ativa" | "concluida";
	/** Dia (AAAA-MM-DD, São Paulo) em que foi concluída. */
	concluidaNoDia: string | null;
};

export type CriativoParaSaude = {
	prazo: string | null;
	status: StatusCriativo;
	/** Voltou com ajuste do cliente e ainda não foi reenviado. */
	ajustePendente: boolean;
	/** Já foi enviado ao portal alguma vez. */
	enviadoAoPortal: boolean;
	/** Já voltou com ajuste do cliente alguma vez. */
	teveAjuste: boolean;
};

export type Indicadores = {
	/** 0 a 100, null sem pautas entregues. */
	pontualidade: number | null;
	/** 0 a 100, null sem criativos enviados ao portal. */
	refacao: number | null;
	/** Dias, null sem pautas entregues fora do prazo. */
	atrasoMedio: number | null;
	pautasEntregues: number;
	pautasNoPrazo: number;
	pautasAtrasadasEntregues: number;
	somaDiasAtraso: number;
	criativosEnviados: number;
	criativosComAjuste: number;
};

export type ResultadoSaude = Indicadores & {
	saude: Saude;
	motivo: string;
	pautasTotal: number;
	pautasAtrasadas: number;
};

export function indicadores(pautas: PautaParaSaude[], criativos: CriativoParaSaude[]): Indicadores {
	let pautasEntregues = 0;
	let pautasNoPrazo = 0;
	let pautasAtrasadasEntregues = 0;
	let somaDiasAtraso = 0;
	for (const p of pautas) {
		if (p.status !== "concluida" || !p.concluidaNoDia) continue;
		pautasEntregues++;
		const atraso = p.prazo ? diasEntre(p.prazo, p.concluidaNoDia) : 0;
		if (atraso > 0) {
			pautasAtrasadasEntregues++;
			somaDiasAtraso += atraso;
		} else pautasNoPrazo++;
	}
	const criativosEnviados = criativos.filter((c) => c.enviadoAoPortal).length;
	const criativosComAjuste = criativos.filter((c) => c.enviadoAoPortal && c.teveAjuste).length;
	return {
		pontualidade: pautasEntregues ? Math.round((pautasNoPrazo / pautasEntregues) * 100) : null,
		refacao: criativosEnviados ? Math.round((criativosComAjuste / criativosEnviados) * 100) : null,
		atrasoMedio: pautasAtrasadasEntregues ? Math.round((somaDiasAtraso / pautasAtrasadasEntregues) * 10) / 10 : null,
		pautasEntregues,
		pautasNoPrazo,
		pautasAtrasadasEntregues,
		somaDiasAtraso,
		criativosEnviados,
		criativosComAjuste,
	};
}

/** Soma os indicadores de vários projetos (média ponderada do portfólio). */
export function somarIndicadores(lista: Indicadores[]): Indicadores {
	const t = lista.reduce(
		(a, i) => ({
			pautasEntregues: a.pautasEntregues + i.pautasEntregues,
			pautasNoPrazo: a.pautasNoPrazo + i.pautasNoPrazo,
			pautasAtrasadasEntregues: a.pautasAtrasadasEntregues + i.pautasAtrasadasEntregues,
			somaDiasAtraso: a.somaDiasAtraso + i.somaDiasAtraso,
			criativosEnviados: a.criativosEnviados + i.criativosEnviados,
			criativosComAjuste: a.criativosComAjuste + i.criativosComAjuste,
		}),
		{
			pautasEntregues: 0,
			pautasNoPrazo: 0,
			pautasAtrasadasEntregues: 0,
			somaDiasAtraso: 0,
			criativosEnviados: 0,
			criativosComAjuste: 0,
		},
	);
	return {
		...t,
		pontualidade: t.pautasEntregues ? Math.round((t.pautasNoPrazo / t.pautasEntregues) * 100) : null,
		refacao: t.criativosEnviados ? Math.round((t.criativosComAjuste / t.criativosEnviados) * 100) : null,
		atrasoMedio: t.pautasAtrasadasEntregues
			? Math.round((t.somaDiasAtraso / t.pautasAtrasadasEntregues) * 10) / 10
			: null,
	};
}

/** "entrega em 12 dias" · "entrega hoje" · "entrega atrasada há 3 dias" */
function frasePrazo(prazo: string | null, hoje: string) {
	if (!prazo) return null;
	const n = diasEntre(hoje, prazo);
	if (n === 0) return "entrega hoje";
	if (n === 1) return "entrega amanhã";
	if (n > 0) return `entrega em ${n} dias`;
	return `entrega atrasada há ${plural(-n, "dia", "dias")}`;
}

const juntar = (partes: string[]) =>
	partes.length <= 1 ? (partes[0] ?? "") : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;

const frase = (partes: string[]) => {
	const t = juntar(partes.filter(Boolean));
	return t ? `${t.charAt(0).toUpperCase()}${t.slice(1)}.` : "";
};

export function calcularSaude(entrada: {
	hoje: string;
	prazoProjeto: string | null;
	pautas: PautaParaSaude[];
	criativos: CriativoParaSaude[];
	metas?: Metas;
}): ResultadoSaude {
	const { hoje, prazoProjeto, pautas, criativos } = entrada;
	const metas = entrada.metas ?? METAS_PADRAO;
	const ind = indicadores(pautas, criativos);
	const base = { ...ind, pautasTotal: pautas.length };

	if (pautas.length > 0 && pautas.every((p) => p.status === "concluida")) {
		return { ...base, pautasAtrasadas: 0, saude: "concluido", motivo: "Todas as pautas entregues." };
	}

	const atrasadas = pautas.filter((p) => p.status !== "concluida" && p.prazo && p.prazo < hoje).length;
	const ajustePendente = criativos.some((c) => c.ajustePendente);
	const maiorAtrasoCriativo = Math.max(
		0,
		...criativos.filter((c) => c.status !== "concluido" && c.prazo).map((c) => diasEntre(c.prazo as string, hoje)),
	);
	const prazo = frasePrazo(prazoProjeto, hoje);
	const txtAtrasadas = atrasadas ? plural(atrasadas, "pauta atrasada", "pautas atrasadas") : "";
	const pont = ind.pontualidade;
	const r = { ...base, pautasAtrasadas: atrasadas };

	const risco: string[] = [];
	if (atrasadas && ajustePendente) risco.push(`${txtAtrasadas} com ajuste do cliente pendente`);
	if (pont !== null && pont < metas.riscoPontualidade) risco.push(`pontualidade de ${pont}%`);
	if (maiorAtrasoCriativo > metas.riscoAtrasoDias)
		risco.push(`criativo atrasado há ${plural(maiorAtrasoCriativo, "dia", "dias")}`);
	if (risco.length) return { ...r, saude: "em_risco", motivo: frase(risco) };

	const atencao: string[] = [];
	if (atrasadas) atencao.push(txtAtrasadas);
	if (pont !== null && pont < metas.pontualidade) atencao.push(`pontualidade de ${pont}%, abaixo da meta`);
	if (atencao.length) return { ...r, saude: "atencao", motivo: frase([...atencao, prazo ?? ""]) };

	if (pautas.length === 0) return { ...r, saude: "no_prazo", motivo: "Nenhuma pauta ainda." };
	return { ...r, saude: "no_prazo", motivo: frase(["nada atrasado", prazo ?? ""]) };
}

/** Saúde do cliente na lista de Clientes: a pior entre os projetos ativos (null sem projetos ativos). */
export function saudeDoCliente(saudes: Saude[]): Saude | null {
	const ativas = saudes.filter((s) => s !== "concluido");
	if (!ativas.length) return null;
	return ativas.reduce((pior, s) => (GRAVIDADE[s] < GRAVIDADE[pior] ? s : pior));
}
