"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import {
	type DadosItemModelo,
	type DadosModelo,
	type DadosUsoDoModelo,
	duplicarModelo,
	excluirModelo,
	removerItem,
	salvarItem,
	salvarModelo,
	usarModelo,
} from "@/lib/modelos";
import { exigirSessaoAcao } from "@/lib/sessao";

const id = (v: string) => z.uuid().parse(v);

export async function salvar(modeloId: string | null, dados: DadosModelo) {
	return executar(async () => {
		const r = await salvarModelo(await exigirSessaoAcao(), modeloId ? id(modeloId) : null, dados);
		revalidatePath("/modelos");
		return r;
	});
}

export async function duplicar(modeloId: string) {
	return executar(async () => {
		const r = await duplicarModelo(await exigirSessaoAcao(), id(modeloId));
		revalidatePath("/modelos");
		return r;
	});
}

export async function excluir(modeloId: string) {
	return executar(async () => {
		await excluirModelo(await exigirSessaoAcao(), id(modeloId));
		revalidatePath("/modelos");
	});
}

export async function salvarCriativo(modeloId: string, itemId: string | null, dados: DadosItemModelo) {
	return executar(async () => {
		await salvarItem(await exigirSessaoAcao(), id(modeloId), itemId ? id(itemId) : null, dados);
		revalidatePath("/modelos");
	});
}

export async function removerCriativo(modeloId: string, itemId: string) {
	return executar(async () => {
		await removerItem(await exigirSessaoAcao(), id(modeloId), id(itemId));
		revalidatePath("/modelos");
	});
}

export async function usar(modeloId: string, dados: DadosUsoDoModelo) {
	return executar(async () => {
		const r = await usarModelo(await exigirSessaoAcao(), id(modeloId), dados);
		revalidatePath("/", "layout");
		return r;
	});
}
