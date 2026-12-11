import { createReadStream, createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable, Writable } from "node:stream";
import { caminhoLocal, conferirAssinaturaLocal, LIMITE_BYTES, usaS3 } from "@/lib/armazenamento";

/** Só para o modo local (sem S3_*): faz o papel das URLs assinadas do R2. */
function ler(req: Request, metodo: "PUT" | "GET") {
	if (usaS3()) return null;
	const u = new URL(req.url);
	const chave = u.searchParams.get("k") ?? "";
	const ok = conferirAssinaturaLocal(metodo, chave, Number(u.searchParams.get("e")), u.searchParams.get("a") ?? "");
	return ok ? { chave, nome: u.searchParams.get("n") ?? "arquivo" } : null;
}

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
	return new Response(Readable.toWeb(createReadStream(arq)) as ReadableStream, {
		headers: {
			"content-length": String(info.size),
			"content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(p.nome)}`,
		},
	});
}
