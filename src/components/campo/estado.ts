"use client";

import type { CriativoDeCampo } from "@/lib/campo";
import { PASSOS } from "@/lib/fluxo";
import { lerMarcas, type Operacao } from "./fila";

/** Pode mexer em campo: criativo em Captação e fora da lixeira ou de cliente arquivado. */
export function situacao(c: Pick<CriativoDeCampo, "status" | "editavel">, concluidaAqui: boolean) {
	if (!c.editavel) return { pode: false, aviso: "Este criativo está só para consulta (lixeira ou cliente arquivado)." };
	if (concluidaAqui) return { pode: false, aviso: null };
	if (c.status !== "captacao")
		return {
			pode: false,
			aviso: `Este criativo já está em ${c.status === "concluido" ? "Concluído" : PASSOS[c.status].rotulo}. A captação não pode mais ser mudada aqui.`,
		};
	return { pode: true, aviso: null };
}

/** Cenas com o que foi marcado no celular depois que a página veio do servidor. */
export function cenasComMarcas(c: CriativoDeCampo, geradoEm: number) {
	const m = lerMarcas(c.id);
	return c.cenas.map((cena, i) => {
		const local = m.cenas?.[i];
		return local && local.em > geradoEm ? { ...cena, gravado: local.gravado } : cena;
	});
}

export function concluidaNoCelular(c: CriativoDeCampo, geradoEm: number, ops: Operacao[]) {
	const m = lerMarcas(c.id);
	return (
		(!!m.concluidoEm && m.concluidoEm > geradoEm && c.status === "captacao") ||
		ops.some((o) => o.criativoId === c.id && o.tipo === "concluir")
	);
}
