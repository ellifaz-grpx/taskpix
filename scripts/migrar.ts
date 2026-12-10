/**
 * Aplica as migrations pendentes. Uso: `pnpm db:migrate` (dev) ou `node dist/migrar.mjs` (container).
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle({ client: pool });

try {
	await migrate(db, { migrationsFolder: process.env.MIGRATIONS_DIR ?? "src/db/migrations" });
	console.log("Migrations aplicadas.");
} finally {
	await pool.end();
}
