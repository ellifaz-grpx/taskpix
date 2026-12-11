"use client";

/** Envia o arquivo direto para a URL assinada (R2 ou modo local), com progresso. */
export function enviarParaUrl(url: string, arquivo: File, progresso?: (pct: number) => void) {
	return new Promise<void>((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open("PUT", url);
		xhr.setRequestHeader("Content-Type", arquivo.type || "application/octet-stream");
		xhr.upload.onprogress = (e) => e.lengthComputable && progresso?.(Math.round((e.loaded / e.total) * 100));
		xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`HTTP ${xhr.status}`)));
		xhr.onerror = () => reject(new Error("rede"));
		xhr.send(arquivo);
	});
}

export const tamanhoLegivel = (b: number | null | undefined) => {
	if (!b) return "";
	if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
	if (b < 1024 ** 3) return `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
	return `${(b / 1024 ** 3).toFixed(1).replace(".", ",")} GB`;
};
