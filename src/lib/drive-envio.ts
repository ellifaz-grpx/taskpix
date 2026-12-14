import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { arquivo, pastaDrive } from "@/db/schema";
import { conferirEnvio } from "@/lib/arquivos";
import type { AtorRegra } from "@/lib/clientes";
import { conectarDrive, type Drive } from "@/lib/drive";
import { ErroDeRegra } from "@/lib/erros";

/**
 * Material bruto da captação direto na pasta do criativo no Drive compartilhado.
 * O navegador envia para o Google (sessão resumable aberta aqui) e depois confirma; o arquivo
 * entra no Material bruto do criativo como link do Drive. Sem Drive ou sem pasta, o celular usa o R2.
 */

const LIMITE_DRIVE = 10 * 1024 ** 3; // 10 GB: vídeo bruto pode ser grande; o Drive aguenta

let drivePadrao: Drive | null | undefined;
const driveAtual = () => {
	if (drivePadrao === undefined) drivePadrao = conectarDrive();
	return drivePadrao;
};

async function pastaDoCriativo(criativoId: string) {
	const [p] = await db
		.select({ folderId: pastaDrive.folderId })
		.from(pastaDrive)
		.where(and(eq(pastaDrive.nivel, "criativo"), eq(pastaDrive.entidadeId, criativoId)));
	return p?.folderId ?? null;
}

/** O criativo tem pasta no Drive e a integração está ligada? */
export async function enviaParaDrive(criativoId: string, drive = driveAtual()) {
	return !!drive && !!(await pastaDoCriativo(criativoId));
}

/** Abre o envio no Drive. `null` quando não dá (sem Drive ou sem pasta ainda): o celular usa o R2. */
export async function prepararEnvioDrive(
	ator: AtorRegra,
	criativoId: string,
	a: { nome: string; mime: string; tamanho: number },
	drive = driveAtual(),
) {
	const dono = { tipo: "criativo" as const, id: criativoId, categoria: "conteudo" as const };
	await conferirEnvio(ator, dono, a.nome);
	if (!drive) return null;
	const pasta = await pastaDoCriativo(criativoId);
	if (!pasta) return null;
	if (a.tamanho > LIMITE_DRIVE) throw new ErroDeRegra(`"${a.nome}" passa de 10 GB. Envie direto pelo Drive.`);
	const origem = new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000").origin;
	const url = await drive.iniciarEnvio({ ...a, pai: pasta, origem });
	return { url };
}

/** Depois do envio: confere no Google que o arquivo está na pasta do criativo e registra no Material bruto. */
export async function confirmarEnvioDrive(
	ator: AtorRegra,
	criativoId: string,
	a: { fileId: string; nome: string; mime: string },
	drive = driveAtual(),
) {
	const dono = { tipo: "criativo" as const, id: criativoId, categoria: "conteudo" as const };
	await conferirEnvio(ator, dono, a.nome);
	if (!drive) throw new ErroDeRegra("O Google Drive não está ligado.");
	const pasta = await pastaDoCriativo(criativoId);
	const f = await drive.arquivo(a.fileId);
	if (!pasta || !f.parents?.includes(pasta)) throw new ErroDeRegra("Esse arquivo não está na pasta do criativo.");
	const url = `https://drive.google.com/file/d/${f.id}/view`;
	const [ja] = await db
		.select({ id: arquivo.id })
		.from(arquivo)
		.where(and(eq(arquivo.criativoId, criativoId), eq(arquivo.url, url)));
	if (ja) return ja; // reenvio da fila do celular
	const [r] = await db
		.insert(arquivo)
		.values({
			criativoId,
			categoria: "conteudo",
			origem: "drive",
			nome: (f.name || a.nome).slice(0, 200),
			mime: f.mimeType || a.mime || null,
			tamanhoBytes: f.size ? Number(f.size) : null,
			url,
			enviadoPor: ator.membroId,
		})
		.returning({ id: arquivo.id });
	return r as { id: string };
}
