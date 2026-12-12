"use server";

import { executar } from "@/lib/acoes";
import { buscar } from "@/lib/busca";
import { exigirSessaoAcao } from "@/lib/sessao";

export async function buscarAgora(q: string) {
	return executar(async () => {
		await exigirSessaoAcao();
		return buscar(String(q ?? ""), 5);
	});
}
