"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, ERRO_DESATIVADO } from "@/lib/auth";

export type EstadoEntrar = { erro?: string; email?: string };

const Entrada = z.object({
	email: z.email("Confira o e-mail."),
	senha: z.string().min(1, "Digite sua senha."),
	manter: z.literal("on").optional(),
	voltar: z.string().optional(),
});

export async function entrar(_: EstadoEntrar, formData: FormData): Promise<EstadoEntrar> {
	const dados = Entrada.safeParse(Object.fromEntries(formData));
	const email = String(formData.get("email") ?? "");
	if (!dados.success) return { erro: dados.error.issues[0]?.message, email };

	const h = await headers();
	try {
		await auth.api.signInEmail({
			body: { email: dados.data.email, password: dados.data.senha, rememberMe: dados.data.manter === "on" },
			headers: h,
		});
	} catch (e) {
		if (e instanceof APIError) {
			// O hook de sessão recusa quem está desativado (src/lib/auth.ts).
			if (e.body?.code === ERRO_DESATIVADO)
				return { erro: "Seu acesso está desativado. Fale com a Direção da Girapix.", email };
			return { erro: "E-mail ou senha incorretos.", email };
		}
		throw e;
	}

	const voltar = dados.data.voltar;
	redirect(voltar?.startsWith("/") && !voltar.startsWith("//") ? voltar : "/");
}
