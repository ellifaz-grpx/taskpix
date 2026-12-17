"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import * as arquivos from "@/lib/arquivos";
import * as criativos from "@/lib/criativos";
import type { DadosAcesso, DadosNovoCriativo, DadosPauta, DadosProjeto } from "@/lib/esquemas";
import * as projetos from "@/lib/projetos";
import { exigir, exigirSessaoAcao } from "@/lib/sessao";

const Id = z.uuid();
const atualizar = (projetoId?: string) => {
	revalidatePath("/projetos", "layout");
	revalidatePath("/clientes", "layout");
	if (projetoId) revalidatePath(`/projetos/${projetoId}`);
};

export async function salvarProjeto(projetoId: string | null, dados: DadosProjeto) {
	return executar(async () => {
		const r = await projetos.salvarProjeto(
			await exigir("cadastro.criar"),
			projetoId ? Id.parse(projetoId) : null,
			dados,
		);
		atualizar(r.id);
		return r;
	});
}

export async function salvarBriefing(projetoId: string, dados: Record<string, string>) {
	return executar(async () => {
		await projetos.salvarBriefing(await exigir("cadastro.criar"), Id.parse(projetoId), dados);
		atualizar(projetoId);
	});
}

export async function excluirProjeto(projetoId: string) {
	return executar(async () => {
		await projetos.excluirProjeto(await exigir("cadastro.criar"), Id.parse(projetoId));
		atualizar(projetoId);
	});
}

export async function restaurarProjeto(projetoId: string) {
	return executar(async () => {
		await projetos.restaurarProjeto(await exigir("cadastro.criar"), Id.parse(projetoId));
		atualizar(projetoId);
	});
}

export async function adicionarMembro(projetoId: string, membroId: string) {
	return executar(async () => {
		await projetos.adicionarMembro(await exigir("cadastro.criar"), Id.parse(projetoId), Id.parse(membroId));
		atualizar(projetoId);
	});
}

export async function removerMembro(projetoId: string, membroId: string) {
	return executar(async () => {
		await projetos.removerMembro(await exigir("cadastro.criar"), Id.parse(projetoId), Id.parse(membroId));
		atualizar(projetoId);
	});
}

export async function criarPauta(projetoId: string, dados: DadosPauta) {
	return executar(async () => {
		const r = await projetos.criarPauta(await exigir("cadastro.criar"), Id.parse(projetoId), dados);
		atualizar(projetoId);
		return r;
	});
}

export async function criarTarefa(projetoId: string, dados: Omit<DadosNovoCriativo, "tipo">) {
	return executar(async () => {
		const r = await criativos.criarTarefaNoProjeto(await exigirSessaoAcao(), Id.parse(projetoId), dados);
		atualizar(projetoId);
		revalidatePath("/criativos", "layout");
		revalidatePath("/pautas", "layout");
		return r;
	});
}

export async function editarPauta(pautaId: string, dados: DadosPauta) {
	return executar(async () => {
		const r = await projetos.editarPauta(await exigir("cadastro.criar"), Id.parse(pautaId), dados);
		atualizar(r.projetoId);
	});
}

export async function excluirPauta(pautaId: string) {
	return executar(async () => {
		const r = await projetos.excluirPauta(await exigir("cadastro.criar"), Id.parse(pautaId));
		atualizar(r.projetoId);
	});
}

export async function restaurarPauta(pautaId: string) {
	return executar(async () => {
		const r = await projetos.restaurarPauta(await exigir("cadastro.criar"), Id.parse(pautaId));
		atualizar(r.projetoId);
	});
}

export async function apagarPautaDeVez(pautaId: string) {
	return executar(async () => {
		const r = await projetos.apagarPautaDeVez(await exigir("lixeira.apagar_antes"), Id.parse(pautaId));
		atualizar(r.projetoId);
	});
}

export async function salvarAcesso(projetoId: string, dados: DadosAcesso) {
	return executar(async () => {
		const r = await projetos.salvarAcesso(await exigirSessaoAcao(), Id.parse(projetoId), dados);
		atualizar(projetoId);
		return r;
	});
}

export async function revelarSenha(acessoId: string) {
	return executar(async () => projetos.revelarSenha(await exigirSessaoAcao(), Id.parse(acessoId)));
}

export async function excluirAcesso(projetoId: string, acessoId: string) {
	return executar(async () => {
		await projetos.excluirAcesso(await exigirSessaoAcao(), Id.parse(acessoId));
		atualizar(projetoId);
	});
}

const Arquivo = z.object({
	nome: z.string().min(1).max(200),
	mime: z.string().max(200),
	tamanho: z.number().int().min(0),
});
const Categoria = z.enum(["documento", "conteudo"]);

export async function prepararEnvio(projetoId: string, categoria: string, a: z.input<typeof Arquivo>) {
	return executar(async () =>
		arquivos.prepararEnvio(
			await exigirSessaoAcao(),
			{ tipo: "projeto", id: Id.parse(projetoId), categoria: Categoria.parse(categoria) },
			Arquivo.parse(a),
		),
	);
}

export async function confirmarEnvio(
	projetoId: string,
	categoria: string,
	a: { chave: string; nome: string; mime: string; envioId?: string; partes?: number },
) {
	return executar(async () => {
		const r = await arquivos.confirmarEnvio(
			await exigirSessaoAcao(),
			{ tipo: "projeto", id: Id.parse(projetoId), categoria: Categoria.parse(categoria) },
			a,
		);
		atualizar(projetoId);
		return r;
	});
}

export async function adicionarLink(projetoId: string, a: { nome: string; url: string }) {
	return executar(async () => {
		const r = await arquivos.adicionarLink(await exigirSessaoAcao(), Id.parse(projetoId), a);
		atualizar(projetoId);
		return r;
	});
}

export async function linkDoArquivo(arquivoId: string) {
	return executar(async () => arquivos.linkDoArquivo(await exigirSessaoAcao(), Id.parse(arquivoId)));
}
