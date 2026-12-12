"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { executar } from "@/lib/acoes";
import * as portal from "@/lib/portal";

/** Ações públicas do portal: sem login, sempre validadas pelo token do link. */

async function ipDoCliente() {
	const h = await headers();
	return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export async function decidir(token: string, nome: string, decisao: portal.DadosDecisaoPortal) {
	return executar(async () => {
		const r = await portal.decidirNoPortal(String(token), String(nome), [decisao], await ipDoCliente());
		revalidatePath(`/p/${token}`);
		return r;
	});
}

export async function aprovarRestantes(token: string, nome: string, versaoIds: string[]) {
	return executar(async () => {
		const ids = Array.isArray(versaoIds) ? versaoIds.slice(0, 100) : [];
		const r = await portal.decidirNoPortal(
			String(token),
			String(nome),
			ids.map((versaoId) => ({ decisao: "aprovado" as const, versaoId: String(versaoId) })),
			await ipDoCliente(),
			{ ignorarJaDecididos: true },
		);
		revalidatePath(`/p/${token}`);
		return r;
	});
}

export async function pedirNovoLink(token: string, nome: string) {
	return executar(async () => {
		await portal.pedirNovoLink(String(token), String(nome ?? ""));
	});
}
