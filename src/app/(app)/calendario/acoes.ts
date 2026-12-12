"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import { agendarPublicacao } from "@/lib/calendario";
import { exigirSessaoAcao } from "@/lib/sessao";

export async function agendar(criativoId: string, quando: string) {
	return executar(async () => {
		const r = await agendarPublicacao(await exigirSessaoAcao(), z.uuid().parse(criativoId), String(quando));
		revalidatePath("/calendario");
		revalidatePath("/criativos", "layout");
		revalidatePath("/");
		return r;
	});
}
