import { createReadStream, createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable, Writable } from "node:stream";
import { caminhoLocal, conferirAssinaturaLocal, LIMITE_BYTES, usaS3 } from "@/lib/armazenamento";

/** Só para o modo local (sem S3_*): faz o papel das URLs assinadas do R2. */
function ler(req: Request, metodo: "PUT" | "GET") {
	if (usaS3()) return null;
	const u = new URL(req.url);
	const chave = u.searchParams.get("k") ?? "";
	const ok = conferirAssinaturaLocal(metodo, chave, Number(u.searchParams.get("e")), u.searchParams.get("a") ?? "");
	return ok ? { chave, nome: u.searchParams.get("n") ?? "arquivo", naTela: u.searchParams.get("v") === "1" } : null;
}

const TIPOS: Record<string, string> = {
	".mp4": "video/mp4",
	".mov": "video/quicktime",
	".webm": "video/webm",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".png": "image/png",
	".gif": "image/gif",
	".webp": "image/webp",
	".pdf": "application/pdf",
};

export async function PUT(req: Request) {
	const p = ler(req, "PUT");
	if (!p || !req.body) return new Response("Link inválido ou expirado.", { status: 403 });
	if (Number(req.headers.get("content-length") ?? 0) > LIMITE_BYTES)
		return new Response("Grande demais.", { status: 413 });
	await req.body.pipeTo(Writable.toWeb(createWriteStream(caminhoLocal(p.chave))));
	return new Response(null, { status: 200 });
}

export async function GET(req: Request) {
	const p = ler(req, "GET");
	if (!p) return new Response("Link inválido ou expirado.", { status: 403 });
	const arq = caminhoLocal(p.chave);
	const info = await stat(arq).catch(() => null);
	if (!info) return new Response("Arquivo não encontrado.", { status: 404 });
	const cabecalhos: Record<string, string> = {
		"accept-ranges": "bytes",
		"content-type": TIPOS[path.extname(p.chave).toLowerCase()] ?? "application/octet-stream",
	};
	if (!p.naTela) cabecalhos["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(p.nome)}`;
	// Vídeo: o navegador pede pedaços (Range) para poder pular para o ponto de um comentário.
	const faixa = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") ?? "");
	if (faixa && (faixa[1] || faixa[2])) {
		const inicio = faixa[1] ? Number(faixa[1]) : Math.max(0, info.size - Number(faixa[2]));
		const fim = faixa[1] && faixa[2] ? Math.min(Number(faixa[2]), info.size - 1) : info.size - 1;
		if (inicio >= info.size || inicio > fim) {
			return new Response(null, { status: 416, headers: { "content-range": `bytes */${info.size}` } });
		}
		return new Response(Readable.toWeb(createReadStream(arq, { start: inicio, end: fim })) as ReadableStream, {
			status: 206,
			headers: {
				...cabecalhos,
				"content-length": String(fim - inicio + 1),
				"content-range": `bytes ${inicio}-${fim}/${info.size}`,
			},
		});
	}
	return new Response(Readable.toWeb(createReadStream(arq)) as ReadableStream, {
		headers: { ...cabecalhos, "content-length": String(info.size) },
	});
}
