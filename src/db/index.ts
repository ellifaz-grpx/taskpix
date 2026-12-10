import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as authSchema from "./auth-schema";
import * as schema from "./schema";

const globalParaDb = globalThis as unknown as { pool?: Pool };

// Em dev o Next recarrega módulos: reaproveita o pool para não esgotar conexões.
const pool = globalParaDb.pool ?? new Pool({ connectionString: process.env.DATABASE_URL });
if (process.env.NODE_ENV !== "production") globalParaDb.pool = pool;

export const db = drizzle({ client: pool, schema: { ...schema, ...authSchema }, casing: "snake_case" });
export type Db = typeof db;
