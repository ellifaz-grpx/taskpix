import { sql } from "drizzle-orm";
import { db } from "@/db";

/** Esvazia todas as tabelas do app (não mexe nas do pg-boss nem do drizzle). */
export async function limparBanco() {
	const r = await db.execute<{ tablename: string }>(
		sql`select tablename from pg_tables where schemaname = 'public' and tablename not like '__drizzle%'`,
	);
	if (r.rows.length) await db.execute(sql.raw(`truncate ${r.rows.map((t) => `"${t.tablename}"`).join(", ")} cascade`));
}
