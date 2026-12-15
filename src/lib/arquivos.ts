import "server-only";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { arquivo, cliente, contrato, criativo, membro, pauta, projeto, versao } from "@/db/schema";
import {
	cancelarEnvioEmPartes,
	concluirEnvioEmPartes,
	iniciarEnvioEmPartes,
	LIMITE_BYTES,
	novaChave,
	TAMANHO_PARTE,
	tamanhoGuardado,
	urlDeDownload,
	urlDeEnvio,
	urlDeVisualizacao,
} from "@/lib/armazenamento";
import { ErroDeRegra } from "@/lib/erros";
import type { Perfil } from "@/lib/fluxo";
import { garantir, pode } from "@/lib/permissoes";
import { ehMembroDoProjeto } from "@/lib/projetos";

export type AtorRegra = { membroId: string; perfil: Perfil };

/** A quem o arquivo pertence. Contrato: só Direção. Projeto: Direção, Gestor ou quem é da equipe. */
export type Dono =
	| { tipo: "contrato"; id: string; categoria: "contrato" | "aditivo" }
	| { tipo: "projeto"; id: string; categoria: "documento" | "conteudo" }
	| { tipo: "pauta"; id: string; categoria: "conteudo" | "documento" | "referencia" }
	| { tipo: "criativo"; id: string; categoria: "conteudo" }
	| { tipo: "versao"; id: string; categoria: "peca_final" };

const TIPOS_ACEITOS: Record<Dono["categoria"], RegExp | null> = {
	contrato: /\.(pdf|docx?)$/i,
	aditivo: /\.(pdf|docx?)$/i,
	documento: /\.(pdf|docx?|xlsx?|pptx?)$/i,
	conteudo: null,
	referencia: null,
	peca_final: /\.(mp4|mov|webm|jpe?g|png|gif|webp|pdf)$/i,
};

const MENSAGEM_TIPO: Record<Dono["categoria"], string> = {
	contrato: "Envie o contrato em PDF ou DOCX.",
	aditivo: "Envie o aditivo em PDF ou DOCX.",
	documento: "Envie documentos em PDF, DOCX, XLSX ou PPTX.",
	conteudo: "",
	referencia: "",
	peca_final: "Envie a peça em vídeo (MP4, MOV) ou imagem (JPG, PNG, WEBP).",
};

/** Pauta, criativo ou versão: quem produz envia, desde que o cliente não esteja arquivado e nada esteja na lixeira. */
async function pastaDaProducao(ator: AtorRegra, dono: Extract<Dono, { tipo: "pauta" | "criativo" | "versao" }>) {
	garantir(ator, "criativo.produzir");
	const campos = {
		projetoId: projeto.id,
		statusCliente: cliente.status,
		lixeira: sql<boolean>`(${pauta.excluidoEm} is not null or ${projeto.excluidoEm} is not null or ${cliente.excluidoEm} is not null)`,
	};
	type Linha = {
		projetoId: string;
		statusCliente: string;
		lixeira: boolean;
		criativoId?: string;
		criativoExcluido?: Date | null;
	};
	let x: Linha | undefined;
	if (dono.tipo === "pauta") {
		[x] = await db
			.select(campos)
			.from(pauta)
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(eq(pauta.id, dono.id));
	} else {
		const sel = { ...campos, criativoId: criativo.id, criativoExcluido: criativo.excluidoEm };
		const q = db
			.select(sel)
			.from(criativo)
			.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId));
		[x] =
			dono.tipo === "criativo"
				? await q.where(eq(criativo.id, dono.id))
				: await q.innerJoin(versao, eq(versao.criativoId, criativo.id)).where(eq(versao.id, dono.id));
	}
	if (!x) throw new ErroDeRegra("Não encontramos onde guardar este arquivo.");
	if (x.lixeira || x.criativoExcluido) throw new ErroDeRegra("Está na lixeira. Restaure antes.");
	if (x.statusCliente === "arquivado") throw new ErroDeRegra("Cliente arquivado: projeto só para consulta.");
	if (dono.tipo === "pauta") return `projetos/${x.projetoId}/pautas/${dono.id}`;
	if (dono.tipo === "criativo") return `projetos/${x.projetoId}/criativos/${dono.id}`;
	return `projetos/${x.projetoId}/criativos/${x.criativoId}/versoes/${dono.id}`;
}

const colunaDoDono = (dono: Dono) =>
	({
		contrato: { contratoId: dono.id },
		projeto: { projetoId: dono.id },
		pauta: { pautaId: dono.id },
		criativo: { criativoId: dono.id },
		versao: { versaoId: dono.id },
	})[dono.tipo];

async function pastaDoDono(ator: AtorRegra, dono: Dono) {
	if (dono.tipo === "pauta" || dono.tipo === "criativo" || dono.tipo === "versao") return pastaDaProducao(ator, dono);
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

/** Confere se a pessoa pode enviar para este dono e se o tipo do arquivo serve (usado também pelo envio ao Drive). */
export async function conferirEnvio(ator: AtorRegra, dono: Dono, nome: string) {
	await pastaDoDono(ator, dono);
	const regra = TIPOS_ACEITOS[dono.categoria];
	if (regra && !regra.test(nome)) throw new ErroDeRegra(MENSAGEM_TIPO[dono.categoria]);
}

export async function prepararEnvio(ator: AtorRegra, dono: Dono, a: { nome: string; mime: string; tamanho: number }) {
	const pasta = await pastaDoDono(ator, dono);
	const regra = TIPOS_ACEITOS[dono.categoria];
	if (regra && !regra.test(a.nome)) throw new ErroDeRegra(MENSAGEM_TIPO[dono.categoria]);
	if (a.tamanho > LIMITE_BYTES) {
		throw new ErroDeRegra(`"${a.nome}" passa de 2 GB. Coloque na pasta do projeto no Drive e cole o link.`);
	}
	const chave = novaChave(pasta, a.nome);
	const mime = a.mime || "application/octet-stream";
	// Até 16 MB: um envio só. Acima: em partes, várias ao mesmo tempo, com progresso.
	if (a.tamanho <= TAMANHO_PARTE)
		return { modo: "simples" as const, chave, url: await urlDeEnvio(chave, mime, a.tamanho) };
	return { modo: "partes" as const, chave, ...(await iniciarEnvioEmPartes(chave, mime, a.tamanho)) };
}

/** Cancelar um envio em partes que não vai terminar (a pessoa cancelou ou deu erro). */
export async function cancelarEnvio(ator: AtorRegra, dono: Dono, a: { chave: string; envioId: string }) {
	const pasta = await pastaDoDono(ator, dono);
	if (!a.chave.startsWith(`${pasta}/`) || a.chave.includes("..")) throw new ErroDeRegra("Envio inválido.");
	await cancelarEnvioEmPartes(a.chave, a.envioId);
}

/** Depois do envio direto ao storage: confere que chegou e registra. */
export async function confirmarEnvio(
	ator: AtorRegra,
	dono: Dono,
	a: { chave: string; nome: string; mime: string; envioId?: string; partes?: number },
) {
	const pasta = await pastaDoDono(ator, dono);
	if (!a.chave.startsWith(`${pasta}/`) || a.chave.includes("..")) throw new ErroDeRegra("Envio inválido.");
	if (a.envioId) await concluirEnvioEmPartes(a.chave, a.envioId, a.partes ?? 0);
	const tamanho = await tamanhoGuardado(a.chave);
	if (tamanho === null) throw new ErroDeRegra(`O envio de "${a.nome}" não chegou. Tente de novo.`);
	const [r] = await db
		.insert(arquivo)
		.values({
			...colunaDoDono(dono),
			categoria: dono.categoria,
			ordem: await proximaOrdem(dono),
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

async function proximaOrdem(dono: Dono) {
	if (dono.tipo !== "versao" && dono.tipo !== "pauta") return 0;
	const [r] = await db
		.select({ n: count() })
		.from(arquivo)
		.where(
			and(
				dono.tipo === "versao" ? eq(arquivo.versaoId, dono.id) : eq(arquivo.pautaId, dono.id),
				isNull(arquivo.excluidoEm),
			),
		);
	return r?.n ?? 0;
}

/** Link do Drive ou outro link (material bruto e arquivos grandes). */
export async function adicionarLink(ator: AtorRegra, donoOuProjeto: string | Dono, a: { nome: string; url: string }) {
	const dono: Dono =
		typeof donoOuProjeto === "string" ? { tipo: "projeto", id: donoOuProjeto, categoria: "conteudo" } : donoOuProjeto;
	await pastaDoDono(ator, dono);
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
			...colunaDoDono(dono),
			categoria: dono.categoria,
			origem: drive ? "drive" : "link",
			nome: a.nome.trim() || url.hostname,
			url: url.toString(),
			enviadoPor: ator.membroId,
		})
		.returning({ id: arquivo.id });
	return r as { id: string };
}

async function arquivoComDono(ator: AtorRegra, arquivoId: string, comExcluido = false) {
	const [a] = await db
		.select()
		.from(arquivo)
		.where(and(eq(arquivo.id, arquivoId), comExcluido ? undefined : isNull(arquivo.excluidoEm)));
	if (!a) throw new ErroDeRegra("Arquivo não encontrado.");
	if (a.contratoId) await pastaDoDono(ator, { tipo: "contrato", id: a.contratoId, categoria: "contrato" });
	else if (!a.projetoId && !a.pautaId && !a.criativoId && !a.versaoId) throw new ErroDeRegra("Arquivo não encontrado.");
	// Arquivos de projeto, pauta e criativo: qualquer pessoa da equipe interna vê.
	return a;
}

/** Para mostrar a peça na tela (vídeo ou imagem), sem baixar. */
export async function verArquivo(ator: AtorRegra, arquivoId: string) {
	const a = await arquivoComDono(ator, arquivoId);
	if (a.origem !== "sistema") return a.url as string;
	return urlDeVisualizacao(a.storageKey as string);
}

export async function linkDoArquivo(ator: AtorRegra, arquivoId: string) {
	const a = await arquivoComDono(ator, arquivoId);
	if (a.origem !== "sistema") return a.url as string;
	return urlDeDownload(a.storageKey as string, a.nome);
}

/** Quem pode enviar para o mesmo lugar pode renomear, excluir e restaurar. */
async function arquivoParaMexer(ator: AtorRegra, arquivoId: string, comExcluido = false) {
	const a = await arquivoComDono(ator, arquivoId, comExcluido);
	if (a.projetoId) await pastaDoDono(ator, { tipo: "projeto", id: a.projetoId, categoria: "documento" });
	if (a.pautaId) await pastaDoDono(ator, { tipo: "pauta", id: a.pautaId, categoria: "documento" });
	if (a.criativoId) await pastaDoDono(ator, { tipo: "criativo", id: a.criativoId, categoria: "conteudo" });
	if (a.versaoId) await pastaDoDono(ator, { tipo: "versao", id: a.versaoId, categoria: "peca_final" });
	return a;
}

const onde = (a: typeof arquivo.$inferSelect) => ({
	projetoId: a.projetoId,
	contratoId: a.contratoId,
	pautaId: a.pautaId,
	criativoId: a.criativoId,
});

/** Lápis do arquivo: troca o nome (e o endereço, se for link). */
export async function editarArquivo(ator: AtorRegra, arquivoId: string, dados: { nome: string; url?: string }) {
	const a = await arquivoParaMexer(ator, arquivoId);
	const nome = dados.nome.trim();
	if (!nome) throw new ErroDeRegra("Escreva o nome.");
	if (nome.length > 200) throw new ErroDeRegra("Use até 200 caracteres no nome.");
	const mudar: Partial<typeof arquivo.$inferInsert> = { nome };
	if (dados.url !== undefined && a.origem !== "sistema") {
		let url: URL;
		try {
			url = new URL(dados.url.trim());
		} catch {
			throw new ErroDeRegra("Cole um link completo, começando com https://");
		}
		if (url.protocol !== "https:" && url.protocol !== "http:") throw new ErroDeRegra("Cole um link da web.");
		mudar.url = url.toString();
		mudar.origem = /(^|\.)google\.com$/.test(url.hostname) ? "drive" : "link";
	}
	await db.update(arquivo).set(mudar).where(eq(arquivo.id, arquivoId));
	return onde(a);
}

/** Tira da lista. O arquivo some do storage pelo job da lixeira (Etapa 5). */
export async function excluirArquivo(ator: AtorRegra, arquivoId: string) {
	const a = await arquivoParaMexer(ator, arquivoId);
	await db.update(arquivo).set({ excluidoEm: new Date(), excluidoPor: ator.membroId }).where(eq(arquivo.id, arquivoId));
	return onde(a);
}

/** "Desfazer" depois de excluir. */
export async function restaurarArquivo(ator: AtorRegra, arquivoId: string) {
	const a = await arquivoParaMexer(ator, arquivoId, true);
	await db.update(arquivo).set({ excluidoEm: null, excluidoPor: null }).where(eq(arquivo.id, arquivoId));
	return onde(a);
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
