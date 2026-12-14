/**
 * Fila pg-boss. O app só enfileira; quem processa é o worker (scripts/worker.ts → dist/worker.mjs).
 * Nomes dos jobs em docs/05-jobs-e-integracoes.md.
 */
import { PgBoss } from "pg-boss";
import type { Email } from "./email/modelos";

export const FILAS = {
	email: "email.enviar",
	conviteExpirar: "convite.expirar",
	portalLembrete: "portal.lembrete",
	atrasos: "criativo.atrasos",
	contratos: "contrato.vencendo",
	resumo: "resumo.dia",
	lixeira: "lixeira.purgar",
	drive: "drive.sincronizar",
} as const;

const g = globalThis as unknown as { boss?: Promise<PgBoss> };

/** Instância só para enviar jobs (sem supervisão nem agendamento: isso é do worker). */
function boss() {
	g.boss ??= (async () => {
		const b = new PgBoss({ connectionString: process.env.DATABASE_URL, supervise: false, schedule: false, max: 3 });
		b.on("error", (e) => console.error("pg-boss:", e));
		await b.start();
		await b.createQueue(FILAS.email);
		return b;
	})();
	return g.boss;
}

export async function enfileirarEmail(email: Email) {
	await (await boss()).send(FILAS.email, email, { retryLimit: 5, retryDelay: 30, retryBackoff: true });
}
