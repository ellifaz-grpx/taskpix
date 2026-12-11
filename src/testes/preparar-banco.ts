// Uma vez por execução: aplica as migrations no banco de testes.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

export default async function () {
	const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
	try {
		await migrate(drizzle({ client: pool }), { migrationsFolder: "src/db/migrations" });
	} finally {
		await pool.end();
	}
}
