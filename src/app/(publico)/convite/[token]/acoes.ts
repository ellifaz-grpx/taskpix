"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { aceitarConvite, ErroDeEquipe } from "@/lib/equipe";

const Dados = z.object({
	token: z.string().min(20),
	senha: z.string(),
	apelido: z.string().max(40).optional(),
	whatsapp: z.string().max(30).optional(),
	// Foto já reduzida no navegador (256 px, JPEG): até ~200 KB em data URL.
	fotoUrl: z.string().startsWith("data:image/").max(280_000, "A foto ficou grande demais. Escolha outra.").optional(),
});

export async function concluirPrimeiroAcesso(dados: z.input<typeof Dados>): Promise<{ erro?: string }> {
	const d = Dados.safeParse(dados);
	if (!d.success) return { erro: d.error.issues[0]?.message ?? "Confira os dados." };
	try {
		const { email } = await aceitarConvite(d.data.token, d.data);
		await auth.api.signInEmail({ body: { email, password: d.data.senha, rememberMe: true }, headers: await headers() });
	} catch (e) {
		if (e instanceof ErroDeEquipe) return { erro: e.message };
		throw e;
	}
	return {};
}
