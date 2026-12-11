/**
 * AES-256-GCM com a chave de ACESSOS_CHAVE (32 bytes em base64).
 * Usado nas senhas de clientes (projeto_acesso) e no link do convite.
 * Formato: base64url(iv[12] | tag[16] | dados).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function chave(): Buffer {
	const k = Buffer.from(process.env.ACESSOS_CHAVE ?? "", "base64");
	if (k.length !== 32) throw new Error("ACESSOS_CHAVE precisa ter 32 bytes em base64 (openssl rand -base64 32).");
	return k;
}

export function cifrar(texto: string): string {
	const iv = randomBytes(12);
	const c = createCipheriv("aes-256-gcm", chave(), iv);
	const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
	return Buffer.concat([iv, c.getAuthTag(), dados]).toString("base64url");
}

export function decifrar(cifrado: string): string {
	const b = Buffer.from(cifrado, "base64url");
	const d = createDecipheriv("aes-256-gcm", chave(), b.subarray(0, 12));
	d.setAuthTag(b.subarray(12, 28));
	return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

/** Token longo e aleatório para links (convite, portal). Guarde só o hash. */
export const gerarToken = () => randomBytes(32).toString("base64url");
export const hashDoToken = (token: string) => createHash("sha256").update(token).digest("hex");
