"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import { salvarPastaDrive } from "@/lib/pasta-drive";
import type { NivelPasta } from "@/lib/pasta-drive-comum";
import { exigirSessaoAcao } from "@/lib/sessao";

export async function salvarPasta(nivel: NivelPasta, id: string, url: string) {
	return executar(async () => {
		const n = z.enum(["cliente", "projeto", "pauta", "criativo"]).parse(nivel);
		const r = await salvarPastaDrive(await exigirSessaoAcao(), n, z.uuid().parse(id), url);
		revalidatePath("/", "layout");
		return r;
	});
}
