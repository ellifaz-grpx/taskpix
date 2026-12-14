/** Link da pasta no Drive (projeto, pauta, criativo). Sem dependências de servidor. */
export type NivelPasta = "cliente" | "projeto" | "pauta" | "criativo";

export const ROTULO_NIVEL: Record<NivelPasta, string> = {
	cliente: "do cliente",
	projeto: "do projeto",
	pauta: "da pauta",
	criativo: "do criativo",
};

export const ehDoDrive = (url: string) => {
	try {
		const h = new URL(url).hostname;
		return h === "drive.google.com" || h === "docs.google.com";
	} catch {
		return false;
	}
};

/** O link que vale: o do próprio nível ou, se vazio, o primeiro de cima. */
export function pastaEfetiva(
	niveis: { nivel: NivelPasta; url: string | null | undefined }[],
): { url: string; de: NivelPasta } | null {
	for (const n of niveis) if (n.url) return { url: n.url, de: n.nivel };
	return null;
}
