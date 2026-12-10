import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as authSchema from "@/db/auth-schema";

export const auth = betterAuth({
	appName: "Girapix",
	database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
	emailAndPassword: {
		enabled: true,
		// Sem cadastro aberto: contas nascem do convite (Etapa 1) ou do script scripts/criar-direcao.ts.
		disableSignUp: true,
		minPasswordLength: 8,
	},
	session: {
		expiresIn: 60 * 60 * 24 * 30, // 30 dias ("Manter conectado")
		updateAge: 60 * 60 * 24,
	},
	plugins: [nextCookies()],
});
