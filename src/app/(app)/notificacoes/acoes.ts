"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import { ErroDeRegra } from "@/lib/erros";
import { ORDEM_EVENTOS, SO_EMAIL } from "@/lib/eventos";
import { marcarComoLida, minhasNotificacoes, salvarPreferencia } from "@/lib/notificacoes";
import { exigirSessaoAcao } from "@/lib/sessao";

/** Para o painel do sininho (abre sem trocar de tela). */
export async function ultimasNotificacoes() {
	return executar(async () => {
		const eu = await exigirSessaoAcao();
		const l = await minhasNotificacoes(eu.membroId, 40);
		return l.map((n) => ({ ...n, lidaEm: n.lidaEm?.toISOString() ?? null, criadoEm: n.criadoEm.toISOString() }));
	});
}

export async function marcarLida(id: string | "todas") {
	return executar(async () => {
		const eu = await exigirSessaoAcao();
		await marcarComoLida(eu.membroId, id === "todas" ? "todas" : z.uuid().parse(id));
		revalidatePath("/", "layout");
	});
}

const Pref = z.object({
	evento: z.enum(ORDEM_EVENTOS as [string, ...string[]]),
	canal: z.enum(["sistema", "email"]),
	valor: z.boolean(),
});

export async function mudarPreferencia(evento: string, canal: "sistema" | "email", valor: boolean) {
	return executar(async () => {
		const eu = await exigirSessaoAcao();
		const r = Pref.safeParse({ evento, canal, valor });
		if (!r.success) throw new ErroDeRegra("Preferência inválida.");
		if (canal === "sistema" && SO_EMAIL.includes(r.data.evento as never))
			throw new ErroDeRegra("O resumo do dia é só por e-mail.");
		await salvarPreferencia(eu.membroId, r.data.evento as never, canal, valor);
		revalidatePath("/notificacoes/preferencias");
	});
}
