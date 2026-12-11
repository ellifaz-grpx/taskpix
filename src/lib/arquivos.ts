import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { arquivo, contrato, membro, projeto } from "@/db/schema";
import { LIMITE_BYTES, novaChave, tamanhoGuardado, urlDeDownload, urlDeEnvio } from "@/lib/armazenamento";
import { ErroDeRegra } from "@/lib/erros";
import type { Perfil } from "@/lib/fluxo";
import { garantir, pode } from "@/lib/permissoes";
import { ehMembroDoProjeto } from "@/lib/projetos";

export type AtorRegra = { membroId: string; perfil: Perfil };

/** A quem o arquivo pertence. Contrato: só Direção. Projeto: Direção, Gestor ou quem é da equipe. */
export type Dono =
	| { tipo: "contrato"; id: string; categoria: "contrato" | "aditivo" }
	| { tipo: "projeto"; id: string; categoria: "documento" | "conteudo" };

const TIPOS_ACEITOS: Record<Dono["categoria"], RegExp | null> = {
	contrato: /\.(pdf|docx?)$/i,
	aditivo: /\.(pdf|docx?)$/i,
	documento: /\.(pdf|docx?|xlsx?|pptx?)$/i,
	conteudo: null,
};

const MENSAGEM_TIPO: Record<Dono["categoria"], string> = {
	contrato: "Envie o contrato em PDF ou DOCX.",
	aditivo: "Envie o aditivo em PDF ou DOCX.",
	documento: "Envie documentos em PDF, DOCX, XLSX ou PPTX.",
	conteudo: "",
};

async function pastaDoDono(ator: AtorRegra, dono: Dono) {
	if (dono.tipo === "contrato") {
		garantir(ator, "contrato.ver_editar", "Só a Direção vê e edita contratos.");
		const [c] = await db.select({ clienteId: contrato.clienteId }).from(contrato).where(eq(contrato.id, dono.id));
		if (!c) throw new ErroDeRegra("Cadastre as datas do contrato antes de anexar o arquivo.");
		return `clientes/${c.clienteId}/contratos/${dono.id}`;
	}
	const [p] = await db.select({ id: projeto.id }).from(projeto).where(eq(projeto.id, dono.id));
	if (!p) throw new ErroDeRegra("Projeto não encontrado.");
	if (!pode(ator.perfil, "cadastro.criar") && !(await ehMembroDoProjeto(dono.id, ator.membroId))) {
		throw new ErroDeRegra("Só a equipe do projeto envia arquivos aqui.");
	}
	return `projetos/${dono.id}/${dono.categoria === "documento" ? "documentos" : "arquivos"}`;
}

export async function prepararEnvio(ator: AtorRegra, dono: Dono, a: { nome: string; mime: string; tamanho: number }) {
	const pasta = await pastaDoDono(ator, dono);
	const regra = TIPOS_ACEITOS[dono.categoria];
	if (regra && !regra.test(a.nome)) throw new ErroDeRegra(MENSAGEM_TIPO[dono.categoria]);
	if (a.tamanho > LIMITE_BYTES) {
		throw new ErroDeRegra(`"${a.nome}" passa de 2 GB. Coloque na pasta do projeto no Drive e cole o link.`);
	}
	const chave = novaChave(pasta, a.nome);
	return { chave, url: await urlDeEnvio(chave, a.mime || "application/octet-stream", a.tamanho) };
}

/** Depois do envio direto ao storage: confere que chegou e registra. */
export async function confirmarEnvio(ator: AtorRegra, dono: Dono, a: { chave: string; nome: string; mime: string }) {
	const pasta = await pastaDoDono(ator, dono);
	if (!a.chave.startsWith(`${pasta}/`) || a.chave.includes("..")) throw new ErroDeRegra("Envio inválido.");
	const tamanho = await tamanhoGuardado(a.chave);
	if (tamanho === null) throw new ErroDeRegra(`O envio de "${a.nome}" não chegou. Tente de novo.`);
	const [r] = await db
		.insert(arquivo)
		.values({
			...(dono.tipo === "contrato" ? { contratoId: dono.id } : { projetoId: dono.id }),
			categoria: dono.categoria,
			origem: "sistema",
			nome: a.nome.slice(0, 200),
			mime: a.mime || null,
			tamanhoBytes: tamanho,
			storageKey: a.chave,
			enviadoPor: ator.membroId,
		})
		.returning({ id: arquivo.id });
	return r as { id: string };
}

/** Link do Drive ou outro link (material bruto e arquivos grandes). */
export async function adicionarLink(ator: AtorRegra, projetoId: string, a: { nome: string; url: string }) {
	await pastaDoDono(ator, { tipo: "projeto", id: projetoId, categoria: "conteudo" });
	let url: URL;
	try {
		url = new URL(a.url);
	} catch {
		throw new ErroDeRegra("Cole um link completo, começando com https://");
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") throw new ErroDeRegra("Cole um link da web.");
	const drive = /(^|\.)google\.com$/.test(url.hostname);
	const [r] = await db
		.insert(arquivo)
		.values({
			projetoId,
			categoria: "conteudo",
			origem: drive ? "drive" : "link",
			nome: a.nome.trim() || url.hostname,
			url: url.toString(),
			enviadoPor: ator.membroId,
		})
		.returning({ id: arquivo.id });
	return r as { id: string };
}

async function arquivoComDono(ator: AtorRegra, arquivoId: string) {
	const [a] = await db
		.select()
		.from(arquivo)
		.where(and(eq(arquivo.id, arquivoId), isNull(arquivo.excluidoEm)));
	if (!a) throw new ErroDeRegra("Arquivo não encontrado.");
	if (a.contratoId) await pastaDoDono(ator, { tipo: "contrato", id: a.contratoId, categoria: "contrato" });
	else if (a.projetoId) {
		// Ver arquivo do projeto: qualquer pessoa da equipe interna.
	} else throw new ErroDeRegra("Arquivo não encontrado.");
	return a;
}

export async function linkDoArquivo(ator: AtorRegra, arquivoId: string) {
	const a = await arquivoComDono(ator, arquivoId);
	if (a.origem !== "sistema") return a.url as string;
	return urlDeDownload(a.storageKey as string, a.nome);
}

/** Tira da lista. O arquivo some do storage pelo job da lixeira (Etapa 5). */
export async function excluirArquivo(ator: AtorRegra, arquivoId: string) {
	const a = await arquivoComDono(ator, arquivoId);
	if (a.projetoId) await pastaDoDono(ator, { tipo: "projeto", id: a.projetoId, categoria: "documento" });
	await db.update(arquivo).set({ excluidoEm: new Date() }).where(eq(arquivo.id, arquivoId));
	return { projetoId: a.projetoId, contratoId: a.contratoId };
}

export async function arquivosDoProjeto(projetoId: string) {
	return db
		.select({
			id: arquivo.id,
			nome: arquivo.nome,
			categoria: arquivo.categoria,
			origem: arquivo.origem,
			url: arquivo.url,
			tamanhoBytes: arquivo.tamanhoBytes,
			criadoEm: arquivo.criadoEm,
			enviadoPor: membro.nome,
		})
		.from(arquivo)
		.leftJoin(membro, eq(membro.id, arquivo.enviadoPor))
		.where(and(eq(arquivo.projetoId, projetoId), isNull(arquivo.excluidoEm)))
		.orderBy(desc(arquivo.criadoEm));
}
