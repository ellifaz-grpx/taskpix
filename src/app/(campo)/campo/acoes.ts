"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import * as campo from "@/lib/campo";
import { exigirSessaoAcao } from "@/lib/sessao";

/** Ações da captação em campo. Todas podem chegar repetidas (a fila do celular reenvia), então são idempotentes. */
const Id = z.uuid();
const atualizar = () => {
	revalidatePath("/campo", "layout");
	revalidatePath("/pautas", "layout");
	revalidatePath("/criativos", "layout");
};

export async function marcarCena(criativoId: string, indice: number, gravado: boolean) {
	return executar(async () => {
		await campo.marcarCena(
			await exigirSessaoAcao(),
			Id.parse(criativoId),
			z.number().int().min(0).parse(indice),
			z.boolean().parse(gravado),
		);
		atualizar();
	});
}

export async function concluirCaptacao(criativoId: string) {
	return executar(async () => {
		const eu = await exigirSessaoAcao();
		const r = await campo.concluirCaptacao({ ...eu, nome: eu.apelido || eu.nome }, Id.parse(criativoId));
		atualizar();
		return r;
	});
}

export async function salvarCaptacao(criativoId: string, dados: z.input<typeof campo.Captacao>) {
	return executar(async () => {
		await campo.salvarCaptacao(await exigirSessaoAcao(), Id.parse(criativoId), dados);
		atualizar();
	});
}
