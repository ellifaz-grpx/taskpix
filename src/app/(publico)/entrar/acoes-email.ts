"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { motivoSenhaFraca } from "@/lib/contas";

export type EstadoPedido = { erro?: string; enviado?: boolean };

const Email = z.object({ email: z.email("Confira o e-mail.") });

/** Esqueci minha senha. Sempre responde igual, para não revelar quem tem conta. */
export async function pedirRedefinicao(_: EstadoPedido, formData: FormData): Promise<EstadoPedido> {
	const d = Email.safeParse(Object.fromEntries(formData));
	if (!d.success) return { erro: d.error.issues[0]?.message };
	await auth.api.requestPasswordReset({
		body: { email: d.data.email, redirectTo: "/redefinir-senha" },
		headers: await headers(),
	});
	return { enviado: true };
}

/** Receber link de acesso por e-mail (entra sem senha). Também responde sempre igual. */
export async function pedirLinkDeAcesso(_: EstadoPedido, formData: FormData): Promise<EstadoPedido> {
	const d = Email.safeParse(Object.fromEntries(formData));
	if (!d.success) return { erro: d.error.issues[0]?.message };
	try {
		await auth.api.signInMagicLink({
			body: { email: d.data.email, callbackURL: "/", errorCallbackURL: "/entrar?erro=link" },
			headers: await headers(),
		});
	} catch (e) {
		// Com cadastro desligado, e-mail sem conta dá erro: tratamos igual ao sucesso.
		if (!(e instanceof APIError)) throw e;
	}
	return { enviado: true };
}

export type EstadoRedefinir = { erro?: string; pronto?: boolean };

export async function redefinirSenha(_: EstadoRedefinir, formData: FormData): Promise<EstadoRedefinir> {
	const token = String(formData.get("token") ?? "");
	const senha = String(formData.get("senha") ?? "");
	const repetir = String(formData.get("repetir") ?? "");
	const fraca = motivoSenhaFraca(senha);
	if (fraca) return { erro: fraca };
	if (senha !== repetir) return { erro: "As senhas não são iguais." };
	try {
		await auth.api.resetPassword({ body: { newPassword: senha, token } });
	} catch (e) {
		if (e instanceof APIError) return { erro: "Este link expirou ou já foi usado. Peça um novo." };
		throw e;
	}
	return { pronto: true };
}
