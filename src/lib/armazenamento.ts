import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import {
	DeleteObjectCommand,
	GetObjectCommand,
	HeadObjectCommand,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ErroDeRegra } from "@/lib/erros";

/**
 * Arquivos do sistema (contratos, documentos, peças finais, prévias).
 * Produção: Cloudflare R2 pela API S3, com envio direto do navegador por URL assinada.
 * Desenvolvimento sem S3_*: pasta local `.armazenamento/`, servida por /api/arquivos/local com a mesma lógica de URL assinada.
 */

export const LIMITE_BYTES = 2 * 1024 ** 3; // 2 GB por arquivo (docs/01-dominio.md)
const VALIDADE_ENVIO = 15 * 60; // segundos
const VALIDADE_DOWNLOAD = 60 * 60;

const env = () => ({
	endpoint: process.env.S3_ENDPOINT,
	bucket: process.env.S3_BUCKET,
	accessKeyId: process.env.S3_ACCESS_KEY,
	secretAccessKey: process.env.S3_SECRET_KEY,
	region: process.env.S3_REGION || "auto",
});

export function usaS3() {
	const e = env();
	return Boolean(e.endpoint && e.bucket && e.accessKeyId && e.secretAccessKey);
}

let cliente: S3Client | undefined;
function s3() {
	const e = env();
	cliente ??= new S3Client({
		endpoint: e.endpoint,
		region: e.region,
		credentials: { accessKeyId: e.accessKeyId as string, secretAccessKey: e.secretAccessKey as string },
		forcePathStyle: true,
	});
	return { s3: cliente, bucket: e.bucket as string };
}

function exigirConfigurado() {
	if (!usaS3() && process.env.NODE_ENV === "production" && !process.env.ARMAZENAMENTO_LOCAL) {
		throw new ErroDeRegra("O armazenamento de arquivos ainda não foi configurado. Fale com a Direção.");
	}
}

// ── Modo local ─────────────────────────────────────────────────────────
export const pastaLocal = () =>
	path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.ARMAZENAMENTO_LOCAL || ".armazenamento");

export function caminhoLocal(chave: string) {
	const base = pastaLocal();
	const p = path.resolve(/* turbopackIgnore: true */ base, chave);
	if (!p.startsWith(`${base}${path.sep}`)) throw new ErroDeRegra("Arquivo inválido.");
	return p;
}

const segredo = () => process.env.BETTER_AUTH_SECRET ?? "dev";

export function assinaturaLocal(metodo: "PUT" | "GET", chave: string, expira: number) {
	return createHmac("sha256", segredo()).update(`${metodo}\n${chave}\n${expira}`).digest("base64url");
}

export function conferirAssinaturaLocal(metodo: "PUT" | "GET", chave: string, expira: number, assinatura: string) {
	if (!Number.isFinite(expira) || expira < Date.now() / 1000) return false;
	const a = Buffer.from(assinaturaLocal(metodo, chave, expira));
	const b = Buffer.from(assinatura);
	return a.length === b.length && timingSafeEqual(a, b);
}

function urlLocal(metodo: "PUT" | "GET", chave: string, validade: number, nome?: string) {
	const expira = Math.floor(Date.now() / 1000) + validade;
	const q = new URLSearchParams({ k: chave, e: String(expira), a: assinaturaLocal(metodo, chave, expira) });
	if (nome) q.set("n", nome);
	return `/api/arquivos/local?${q}`;
}

// ── API ────────────────────────────────────────────────────────────────

/** "Contrato 2026 (final).pdf" → "contrato-2026-final.pdf" */
export function nomeSeguro(nome: string) {
	const ext = path
		.extname(nome)
		.toLowerCase()
		.replace(/[^.a-z0-9]/g, "");
	const base = path
		.basename(nome, path.extname(nome))
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")
		.slice(0, 80);
	return `${base || "arquivo"}${ext}`;
}

/** Chave única dentro da pasta do dono, ex.: "clientes/<id>/contratos/<id>/<uuid>-contrato.pdf". */
export const novaChave = (pasta: string, nome: string) => `${pasta}/${randomUUID()}-${nomeSeguro(nome)}`;

export async function urlDeEnvio(chave: string, mime: string, tamanho: number) {
	exigirConfigurado();
	if (tamanho > LIMITE_BYTES) {
		throw new ErroDeRegra("Arquivo acima de 2 GB. Coloque na pasta do projeto no Drive e cole o link.");
	}
	if (!usaS3()) {
		await mkdir(path.dirname(caminhoLocal(chave)), { recursive: true });
		return urlLocal("PUT", chave, VALIDADE_ENVIO);
	}
	const { s3: c, bucket } = s3();
	return getSignedUrl(c, new PutObjectCommand({ Bucket: bucket, Key: chave, ContentType: mime }), {
		expiresIn: VALIDADE_ENVIO,
	});
}

/** Tamanho do arquivo guardado, ou null se o envio não chegou. */
export async function tamanhoGuardado(chave: string): Promise<number | null> {
	try {
		if (!usaS3()) return (await stat(caminhoLocal(chave))).size;
		const { s3: c, bucket } = s3();
		const r = await c.send(new HeadObjectCommand({ Bucket: bucket, Key: chave }));
		return r.ContentLength ?? 0;
	} catch {
		return null;
	}
}

export async function urlDeDownload(chave: string, nome: string) {
	if (!usaS3()) return urlLocal("GET", chave, VALIDADE_DOWNLOAD, nome);
	const { s3: c, bucket } = s3();
	return getSignedUrl(
		c,
		new GetObjectCommand({
			Bucket: bucket,
			Key: chave,
			ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
		}),
		{ expiresIn: VALIDADE_DOWNLOAD },
	);
}

/** Usado pelo job da lixeira (Etapa 5). */
export async function apagarDoArmazenamento(chave: string) {
	if (!usaS3()) {
		await unlink(caminhoLocal(chave)).catch(() => {});
		return;
	}
	const { s3: c, bucket } = s3();
	await c.send(new DeleteObjectCommand({ Bucket: bucket, Key: chave }));
}
