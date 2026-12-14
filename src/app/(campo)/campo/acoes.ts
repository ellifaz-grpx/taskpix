"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import * as campo from "@/lib/campo";
import * as driveEnvio from "@/lib/drive-envio";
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

const ArquivoNovo = z.object({
	nome: z.string().min(1).max(200),
	mime: z.string().max(200),
	tamanho: z.number().int().min(0),
});

/** Abre o envio do material bruto direto na pasta do criativo no Drive. `dados: null` = usar o R2. */
export async function prepararEnvioDrive(criativoId: string, a: z.input<typeof ArquivoNovo>) {
	return executar(async () =>
		driveEnvio.prepararEnvioDrive(await exigirSessaoAcao(), Id.parse(criativoId), ArquivoNovo.parse(a)),
	);
}

/** Registra no Material bruto o arquivo que o celular acabou de mandar para o Drive. */
export async function confirmarEnvioDrive(criativoId: string, a: { fileId: string; nome: string; mime: string }) {
	return executar(async () => {
		const r = await driveEnvio.confirmarEnvioDrive(
			await exigirSessaoAcao(),
			Id.parse(criativoId),
			z
				.object({ fileId: z.string().min(10).max(200), nome: z.string().min(1).max(200), mime: z.string().max(200) })
				.parse(a),
		);
		atualizar();
		revalidatePath(`/criativos/${criativoId}`);
		return r;
	});
}
