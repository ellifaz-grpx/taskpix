/**
 * Cria a primeira pessoa da Direção pela linha de comando.
 *
 *   pnpm criar-direcao --nome "Débora Girardi" --email debora@girapix.com.br
 *   (no container: node dist/criar-direcao.mjs --nome ... --email ...)
 *
 * A senha é pedida no terminal (ou em CRIAR_DIRECAO_SENHA, para automação).
 */
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: { nome: { type: "string" }, email: { type: "string" } } });
if (!values.nome || !values.email) {
	console.error('Uso: pnpm criar-direcao --nome "Nome Sobrenome" --email pessoa@girapix.com.br');
	process.exit(1);
}

const senha = process.env.CRIAR_DIRECAO_SENHA ?? (await perguntarSenha());

const { criarConta } = await import("@/lib/contas");
const { db } = await import("@/db");
try {
	const m = await criarConta({ nome: values.nome, email: values.email, senha, perfil: "direcao" });
	console.log(`Pronto: ${m.nome} entra como Direção com ${values.email}.`);
} catch (e) {
	console.error(e instanceof Error ? e.message : e);
	process.exitCode = 1;
} finally {
	await db.$client.end();
}

async function perguntarSenha() {
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	const s = await rl.question("Senha (mín. 8 caracteres, com letra e número): ");
	rl.close();
	return s;
}
