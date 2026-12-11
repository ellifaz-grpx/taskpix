import "server-only";
import { db } from "@/db";
import { membro } from "@/db/schema";
import { auth } from "@/lib/auth";
import type { Area, Perfil } from "@/lib/fluxo";

/** Regra de senha do primeiro acesso: mínimo 8 caracteres, com letra e número. */
export function motivoSenhaFraca(senha: string): string | null {
	if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
	if (!/[A-Za-zÀ-ÿ]/.test(senha) || !/[0-9]/.test(senha)) return "Use letras e números na senha.";
	return null;
}

/**
 * Cria user + conta de e-mail/senha no better-auth e o membro da Girapix.
 * O cadastro público está desligado; só o convite (Etapa 1), o seed e o script da Direção usam isto.
 */
export async function criarConta(dados: {
	nome: string;
	email: string;
	senha: string;
	perfil: Perfil;
	areas?: Area[];
	apelido?: string;
	horasSemana?: number;
	whatsapp?: string;
	fotoUrl?: string;
}) {
	const fraca = motivoSenhaFraca(dados.senha);
	if (fraca) throw new Error(fraca);

	const ctx = await auth.$context;
	const email = dados.email.trim().toLowerCase();
	if (await ctx.internalAdapter.findUserByEmail(email)) throw new Error(`Já existe uma conta com ${email}.`);

	const user = await ctx.internalAdapter.createUser(
		{ name: dados.nome, email, emailVerified: true },
		{ method: "email-password" },
	);
	await ctx.internalAdapter.linkAccount({
		userId: user.id,
		providerId: "credential",
		accountId: user.id,
		password: await ctx.password.hash(dados.senha),
	});
	const [m] = await db
		.insert(membro)
		.values({
			userId: user.id,
			nome: dados.nome,
			apelido: dados.apelido,
			perfil: dados.perfil,
			areas: dados.areas ?? [],
			horasSemana: dados.horasSemana ?? 40,
			whatsapp: dados.whatsapp,
			fotoUrl: dados.fotoUrl,
		})
		.returning();
	return m;
}
