import "server-only";
import { createSign } from "node:crypto";

/**
 * Cliente mínimo da API do Google Drive (v3), com conta de serviço num Drive compartilhado.
 * Sem biblioteca: o token sai de um JWT assinado com a chave da conta (RS256).
 *
 * Env: GOOGLE_DRIVE_CREDENCIAIS (o JSON da chave, puro ou em base64) e, opcional, GOOGLE_DRIVE_ID
 * (o id do Drive compartilhado; sem ele, usa o único Drive compartilhado que a conta enxerga).
 */

const API = "https://www.googleapis.com/drive/v3";
const PASTA = "application/vnd.google-apps.folder";

type Credenciais = { client_email: string; private_key: string; token_uri?: string };

export type Drive = {
	/** Id do Drive compartilhado (a raiz das pastas dos clientes). */
	raiz(): Promise<string>;
	criarPasta(nome: string, pai: string): Promise<string>;
	renomear(id: string, nome: string): Promise<void>;
	/** A pasta existe, não está na lixeira e a conta consegue escrever nela? */
	acessivel(id: string): Promise<boolean>;
	/**
	 * Abre um envio "resumable" e devolve a URL da sessão: o navegador manda o arquivo direto para o Google
	 * (a sessão aceita CORS da origem informada).
	 */
	iniciarEnvio(a: { nome: string; mime: string; tamanho: number; pai: string; origem: string }): Promise<string>;
	arquivo(id: string): Promise<{ id: string; name: string; size?: string; mimeType: string; parents?: string[] }>;
};

export const urlDaPasta = (id: string) => `https://drive.google.com/drive/folders/${id}`;

/** Id da pasta num link do Drive (drive.google.com/drive/folders/ID, …/u/0/folders/ID, open?id=ID). */
export function idDaPasta(url: string | null | undefined): string | null {
	if (!url) return null;
	try {
		const u = new URL(url);
		if (u.hostname !== "drive.google.com") return null;
		const m = u.pathname.match(/\/folders\/([\w-]{10,})/);
		return m?.[1] ?? u.searchParams.get("id");
	} catch {
		return null;
	}
}

function lerCredenciais(): Credenciais | null {
	const bruto = process.env.GOOGLE_DRIVE_CREDENCIAIS?.trim();
	if (!bruto) return null;
	const json = bruto.startsWith("{") ? bruto : Buffer.from(bruto, "base64").toString("utf8");
	const c = JSON.parse(json) as Credenciais;
	if (!c.client_email || !c.private_key) throw new Error("GOOGLE_DRIVE_CREDENCIAIS sem client_email ou private_key.");
	return c;
}

export const driveConfigurado = () => !!process.env.GOOGLE_DRIVE_CREDENCIAIS?.trim();

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** Cria o cliente do Drive, ou null se não estiver configurado. */
export function conectarDrive(): Drive | null {
	const cred = lerCredenciais();
	if (!cred) return null;
	let token: { valor: string; vence: number } | null = null;
	let raiz: string | null = process.env.GOOGLE_DRIVE_ID?.trim() || null;

	async function acesso() {
		if (token && token.vence > Date.now() + 60_000) return token.valor;
		const agora = Math.floor(Date.now() / 1000);
		const aud = cred?.token_uri ?? "https://oauth2.googleapis.com/token";
		const corpo = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(
			JSON.stringify({
				iss: cred?.client_email,
				scope: "https://www.googleapis.com/auth/drive",
				aud,
				iat: agora,
				exp: agora + 3600,
			}),
		)}`;
		const assinatura = createSign("RSA-SHA256")
			.update(corpo)
			.sign(cred?.private_key ?? "");
		const r = await fetch(aud, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: new URLSearchParams({
				grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
				assertion: `${corpo}.${b64url(assinatura)}`,
			}),
		});
		if (!r.ok) throw new Error(`Google recusou a conta de serviço (${r.status}): ${await r.text()}`);
		const j = (await r.json()) as { access_token: string; expires_in: number };
		token = { valor: j.access_token, vence: Date.now() + j.expires_in * 1000 };
		return token.valor;
	}

	async function chamar<T>(caminho: string, init: RequestInit = {}): Promise<T> {
		const r = await fetch(`${API}${caminho}`, {
			...init,
			headers: { Authorization: `Bearer ${await acesso()}`, "Content-Type": "application/json", ...init.headers },
		});
		if (!r.ok) {
			const e = new Error(`Drive ${init.method ?? "GET"} ${caminho.split("?")[0]}: ${r.status} ${await r.text()}`);
			(e as Error & { status?: number }).status = r.status;
			throw e;
		}
		return (await r.json()) as T;
	}

	return {
		async raiz() {
			if (raiz) return raiz;
			const j = await chamar<{ drives: { id: string; name: string }[] }>("/drives?pageSize=10");
			if (j.drives.length !== 1)
				throw new Error(
					j.drives.length
						? `A conta enxerga ${j.drives.length} Drives compartilhados; defina GOOGLE_DRIVE_ID.`
						: "A conta de serviço não participa de nenhum Drive compartilhado.",
				);
			raiz = (j.drives[0] as { id: string }).id;
			return raiz;
		},
		async criarPasta(nome, pai) {
			const j = await chamar<{ id: string }>("/files?supportsAllDrives=true&fields=id", {
				method: "POST",
				body: JSON.stringify({ name: nome, mimeType: PASTA, parents: [pai] }),
			});
			return j.id;
		},
		async renomear(id, nome) {
			await chamar(`/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=id`, {
				method: "PATCH",
				body: JSON.stringify({ name: nome }),
			});
		},
		async iniciarEnvio(a) {
			const r = await fetch(
				"https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id",
				{
					method: "POST",
					headers: {
						Authorization: `Bearer ${await acesso()}`,
						"Content-Type": "application/json; charset=UTF-8",
						"X-Upload-Content-Type": a.mime || "application/octet-stream",
						"X-Upload-Content-Length": String(a.tamanho),
						Origin: a.origem,
					},
					body: JSON.stringify({ name: a.nome, parents: [a.pai] }),
				},
			);
			const url = r.headers.get("location");
			if (!r.ok || !url) throw new Error(`Drive: não abriu o envio (${r.status}) ${await r.text()}`);
			return url;
		},
		arquivo(id) {
			return chamar(`/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=id,name,size,mimeType,parents`);
		},
		async acessivel(id) {
			try {
				const j = await chamar<{ mimeType: string; trashed: boolean; capabilities?: { canAddChildren?: boolean } }>(
					`/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=mimeType,trashed,capabilities(canAddChildren)`,
				);
				return j.mimeType === PASTA && !j.trashed && j.capabilities?.canAddChildren !== false;
			} catch (e) {
				if ((e as { status?: number }).status === 404 || (e as { status?: number }).status === 403) return false;
				throw e;
			}
		},
	};
}
