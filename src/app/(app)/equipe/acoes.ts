"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import { atribuirDaBandeja } from "@/lib/criativos";
import { exigirSessaoAcao } from "@/lib/sessao";

export async function atribuir(criativoId: string, membroId: string) {
	return executar(async () => {
		const eu = await exigirSessaoAcao();
		const r = await atribuirDaBandeja(
			{ ...eu, nome: eu.apelido || eu.nome.split(" ")[0] || eu.nome },
			z.uuid().parse(criativoId),
			z.uuid().parse(membroId),
		);
		revalidatePath("/equipe");
		revalidatePath("/pautas", "layout");
		revalidatePath("/criativos", "layout");
		revalidatePath("/");
		return r;
	});
}
