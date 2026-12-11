// Roda antes de cada arquivo de teste: aponta o app para o banco de testes.
import { randomBytes } from "node:crypto";

if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.ACESSOS_CHAVE ??= randomBytes(32).toString("base64");
process.env.BETTER_AUTH_SECRET ??= randomBytes(32).toString("base64");
process.env.BETTER_AUTH_URL = "http://localhost:3000";
