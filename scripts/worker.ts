/**
 * Worker do pg-boss: processa a fila e roda os jobs agendados (fuso America/Sao_Paulo).
 * Dev: `pnpm worker` em outro terminal. Produção: dist/worker.mjs (scripts/iniciar.sh).
 */
import "dotenv/config";
import { and, eq, lt } from "drizzle-orm";
import { PgBoss } from "pg-boss";

const { db } = await import("@/db");
const { convite, verification } = await import("@/db/tudo");
const { enviarAgora } = await import("@/lib/email/enviar");
const { FILAS } = await import("@/lib/fila");
type Email = import("@/lib/email/modelos").Email;

const boss = new PgBoss(process.env.DATABASE_URL ?? "");
boss.on("error", (e) => console.error("pg-boss:", e));
await boss.start();
for (const fila of Object.values(FILAS)) await boss.createQueue(fila);

await boss.work<Email>(FILAS.email, async ([job]) => {
	await enviarAgora(job.data);
});

// "Convite expirado" é derivado de expira_em; o job só faz a faxina dos tokens vencidos do better-auth
// (redefinição de senha e link de acesso) e registra quantos convites venceram.
await boss.schedule(FILAS.conviteExpirar, "0 3 * * *", null, { tz: "America/Sao_Paulo" });
await boss.work(FILAS.conviteExpirar, async () => {
	const agora = new Date();
	await db.delete(verification).where(lt(verification.expiresAt, agora));
	const vencidos = await db.$count(convite, and(eq(convite.status, "pendente"), lt(convite.expiraEm, agora)));
	console.log(`convite.expirar: ${vencidos} convite(s) pendente(s) vencido(s).`);
});

console.log("Worker da Girapix rodando.");
const parar = async () => {
	await boss.stop({ graceful: true });
	await db.$client.end();
	process.exit(0);
};
process.on("SIGTERM", parar);
process.on("SIGINT", parar);
