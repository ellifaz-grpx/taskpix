"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import * as lixeira from "@/lib/lixeira";
import { exigirSessaoAcao } from "@/lib/sessao";

const Alvo = z.object({ tipo: z.enum(lixeira.TIPOS_LIXEIRA), id: z.uuid() });
const atualizar = () => revalidatePath("/", "layout");

export async function restaurar(tipo: string, id: string) {
	return executar(async () => {
		const a = Alvo.parse({ tipo, id });
		await lixeira.restaurarDaLixeira(await exigirSessaoAcao(), a.tipo, a.id);
		atualizar();
	});
}

export async function apagarDeVez(tipo: string, id: string) {
	return executar(async () => {
		const a = Alvo.parse({ tipo, id });
		await lixeira.apagarDeVez(await exigirSessaoAcao(), a.tipo, a.id);
		atualizar();
	});
}

export async function esvaziar() {
	return executar(async () => {
		await lixeira.esvaziarLixeira(await exigirSessaoAcao());
		atualizar();
	});
}
