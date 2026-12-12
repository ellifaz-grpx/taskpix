"use client";

/** Resposta de prepararEnvio: um envio só (até 16 MB) ou em partes (até 2 GB). */
export type Preparado =
	| { modo: "simples"; chave: string; url: string }
	| { modo: "partes"; chave: string; envioId: string; tamanhoParte: number; urls: string[] };

/** O que confirmarEnvio precisa saber depois do envio. */
export type Enviado = { chave: string; envioId?: string; partes?: number };

/** Envia o arquivo (ou um pedaço) direto para a URL assinada (R2 ou modo local), com progresso em bytes. */
function put(url: string, corpo: Blob, tipo: string | null, progresso?: (bytes: number) => void, sinal?: AbortSignal) {
	return new Promise<void>((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open("PUT", url);
		if (tipo) xhr.setRequestHeader("Content-Type", tipo);
		xhr.upload.onprogress = (e) => progresso?.(e.loaded);
		xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`HTTP ${xhr.status}`)));
		xhr.onerror = () => reject(new Error("rede"));
		xhr.onabort = () => reject(new DOMException("cancelado", "AbortError"));
		sinal?.addEventListener("abort", () => xhr.abort(), { once: true });
		xhr.send(corpo);
	});
}

export function enviarParaUrl(url: string, arquivo: File, progresso?: (pct: number) => void) {
	return put(url, arquivo, arquivo.type || "application/octet-stream", (b) =>
		progresso?.(Math.round((b / Math.max(1, arquivo.size)) * 100)),
	);
}

const AO_MESMO_TEMPO = 4;
const TENTATIVAS = 3;

/**
 * Envia conforme o modo preparado pelo servidor. Em partes: 4 ao mesmo tempo, cada parte tenta 3 vezes.
 * Se uma parte falhar de vez, o envio todo falha (e o chamador cancela no servidor).
 */
export async function enviarArquivo(
	arquivo: File,
	p: Preparado,
	progresso?: (pct: number) => void,
	sinal?: AbortSignal,
): Promise<Enviado> {
	if (p.modo === "simples") {
		await put(
			p.url,
			arquivo,
			arquivo.type || "application/octet-stream",
			(b) => progresso?.(Math.round((b / Math.max(1, arquivo.size)) * 100)),
			sinal,
		);
		return { chave: p.chave };
	}
	const { urls, tamanhoParte } = p;
	const enviados = new Array(urls.length).fill(0);
	const avisar = () =>
		progresso?.(Math.min(99, Math.round((enviados.reduce((a, b) => a + b, 0) / arquivo.size) * 100)));
	let proxima = 0;
	async function trabalhador() {
		while (proxima < urls.length) {
			const i = proxima++;
			const pedaco = arquivo.slice(i * tamanhoParte, (i + 1) * tamanhoParte);
			for (let t = 1; ; t++) {
				try {
					await put(
						urls[i] as string,
						pedaco,
						null,
						(b) => {
							enviados[i] = b;
							avisar();
						},
						sinal,
					);
					enviados[i] = pedaco.size;
					avisar();
					break;
				} catch (e) {
					if (sinal?.aborted || t >= TENTATIVAS) throw e;
					await new Promise((r) => setTimeout(r, 1000 * t));
				}
			}
		}
	}
	await Promise.all(Array.from({ length: Math.min(AO_MESMO_TEMPO, urls.length) }, trabalhador));
	return { chave: p.chave, envioId: p.envioId, partes: urls.length };
}

export const tamanhoLegivel = (b: number | null | undefined) => {
	if (!b) return "";
	if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
	if (b < 1024 ** 3) return `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
	return `${(b / 1024 ** 3).toFixed(1).replace(".", ",")} GB`;
};
