import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as authSchema from "@/db/auth-schema";
import { membro } from "@/db/schema";
import { emailLinkDeAcesso, emailRedefinirSenha } from "@/lib/email/modelos";
import { enfileirarEmail } from "@/lib/fila";

export const ERRO_DESATIVADO = "ACESSO_DESATIVADO";

export const auth = betterAuth({
	appName: "Girapix",
	database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
	emailAndPassword: {
		enabled: true,
		// Sem cadastro aberto: contas nascem do convite ou do script scripts/criar-direcao.ts.
		disableSignUp: true,
		minPasswordLength: 8,
		resetPasswordTokenExpiresIn: 60 * 60,
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: async ({ user, url }) => {
			await enfileirarEmail(emailRedefinirSenha({ para: user.email, nome: user.name, url }));
		},
	},
	session: {
		expiresIn: 60 * 60 * 24 * 30, // 30 dias ("Manter conectado")
		updateAge: 60 * 60 * 24,
	},
	databaseHooks: {
		session: {
			create: {
				// Vale para senha, link por e-mail e qualquer outro meio: só membro ativo ganha sessão.
				before: async (sessao) => {
					const [m] = await db.select({ ativo: membro.ativo }).from(membro).where(eq(membro.userId, sessao.userId));
					if (!m?.ativo) throw new APIError("FORBIDDEN", { message: ERRO_DESATIVADO, code: ERRO_DESATIVADO });
				},
				after: async (sessao) => {
					await db.update(membro).set({ ultimoAcessoEm: new Date() }).where(eq(membro.userId, sessao.userId));
				},
			},
		},
	},
	plugins: [
		magicLink({
			disableSignUp: true,
			expiresIn: 60 * 10,
			storeToken: "hashed",
			sendMagicLink: async ({ email, url }) => {
				await enfileirarEmail(emailLinkDeAcesso({ para: email, url }));
			},
		}),
		nextCookies(),
	],
});
