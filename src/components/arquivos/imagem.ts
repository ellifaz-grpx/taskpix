"use client";

/**
 * Reduz a imagem no navegador e devolve uma data URL (logo e capa do cliente ficam no próprio cadastro).
 * Logo: cabe em 256 × 256, PNG (mantém a transparência). Capa: corta para 1500 × 500, JPEG.
 */
export async function reduzirImagem(arquivo: File, tipo: "logo" | "capa"): Promise<string> {
	if (!arquivo.type.startsWith("image/")) throw new Error("Envie uma imagem (PNG, JPG ou SVG).");
	const img = await carregar(arquivo);
	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Seu navegador não conseguiu ler a imagem.");
	if (tipo === "logo") {
		const escala = Math.min(1, 256 / Math.max(img.width, img.height));
		canvas.width = Math.max(1, Math.round(img.width * escala));
		canvas.height = Math.max(1, Math.round(img.height * escala));
		ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
		return canvas.toDataURL("image/png");
	}
	canvas.width = 1500;
	canvas.height = 500;
	const escala = Math.max(1500 / img.width, 500 / img.height);
	const w = img.width * escala;
	const h = img.height * escala;
	ctx.drawImage(img, (1500 - w) / 2, (500 - h) / 2, w, h);
	return canvas.toDataURL("image/jpeg", 0.82);
}

function carregar(arquivo: File) {
	return new Promise<HTMLImageElement>((resolve, reject) => {
		const url = URL.createObjectURL(arquivo);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			resolve(img);
		};
		img.onerror = () => reject(new Error("Não conseguimos abrir esta imagem."));
		img.src = url;
	});
}
