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
const { enviarLembretesDoPortal } = await import("@/lib/portal");
const rotinas = await import("@/lib/rotinas");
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

// Lembrete do portal: e-mail ao cliente com criativo esperando há N dias (portal.lembrete_dias, padrão 2).
await boss.schedule(FILAS.portalLembrete, "0 9 * * *", null, { tz: "America/Sao_Paulo" });
await boss.work(FILAS.portalLembrete, async () => {
	const r = await enviarLembretesDoPortal();
	console.log(`portal.lembrete: ${r.resumo} (${r.verificados} link(s) verificados, ${r.dias} dias).`);
});

// Rotinas da Etapa 5. Todas podem rodar de novo no mesmo dia sem repetir aviso.
const rotina = async (fila: string, quando: string, fn: () => Promise<unknown>) => {
	await boss.schedule(fila, quando, null, { tz: "America/Sao_Paulo" });
	await boss.work(fila, async () => console.log(`${fila}:`, JSON.stringify(await fn())));
};
await rotina(FILAS.atrasos, "0 8 * * *", () => rotinas.avisarAtrasos());
await rotina(FILAS.contratos, "0 8 * * *", () => rotinas.avisarContratos());
await rotina(FILAS.resumo, "0 8 * * *", () => rotinas.enviarResumosDoDia());
await rotina(FILAS.lixeira, "0 4 * * *", () => rotinas.purgarLixeira());

// Google Drive: pastas automáticas (cliente › projeto › pauta › criativo). Só roda com GOOGLE_DRIVE_CREDENCIAIS.
const { conectarDrive } = await import("@/lib/drive");
const drive = conectarDrive();
if (drive) {
	const { sincronizarDrive } = await import("@/lib/drive-sincronizar");
	await boss.schedule(FILAS.drive, "* * * * *", null, { tz: "America/Sao_Paulo", singletonKey: "drive" });
	await boss.work(FILAS.drive, async () => {
		const r = await sincronizarDrive(drive);
		if (r.criadas || r.adotadas || r.renomeadas || r.erros.length) console.log(`${FILAS.drive}:`, JSON.stringify(r));
	});
	console.log("Google Drive ligado.");
} else console.log("Google Drive desligado (sem GOOGLE_DRIVE_CREDENCIAIS).");

console.log("Worker da Girapix rodando.");
const parar = async () => {
	await boss.stop({ graceful: true });
	await db.$client.end();
	process.exit(0);
};
process.on("SIGTERM", parar);
process.on("SIGINT", parar);
