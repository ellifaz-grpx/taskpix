import "dotenv/config";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const comBanco = !!process.env.TEST_DATABASE_URL;

export default defineConfig({
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
			"server-only": fileURLToPath(new URL("./scripts/sem-server-only.ts", import.meta.url)),
		},
	},
	test: {
		environment: "node",
		include: ["src/**/*.test.ts"],
		// Testes *.db.test.ts usam um Postgres de verdade (TEST_DATABASE_URL). Sem ele, ficam de fora.
		exclude: comBanco ? [] : ["src/**/*.db.test.ts"],
		globalSetup: comBanco ? ["./src/testes/preparar-banco.ts"] : [],
		setupFiles: ["./src/testes/ambiente.ts"],
		fileParallelism: false,
	},
});
