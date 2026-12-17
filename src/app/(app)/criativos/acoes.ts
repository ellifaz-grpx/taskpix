"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import * as criativos from "@/lib/criativos";
import type {
	DadosComentario,
	DadosConteudoCriativo,
	DadosEditarCriativo,
	DadosGestaoCriativo,
	DadosHoras,
} from "@/lib/esquemas";
import type { Acao, EtapaTarefa } from "@/lib/fluxo";
import { exigirSessaoAcao } from "@/lib/sessao";

const Id = z.uuid();
const atualizar = () => {
	revalidatePath("/pautas", "layout");
	revalidatePath("/criativos", "layout");
	revalidatePath("/projetos", "layout");
};

/** A única ação que muda o passo de um criativo: botões, caixa Etapa e arrastar no kanban usam esta. */
export async function moverCriativo(criativoId: string, acao: Acao) {
	return executar(async () => {
		const r = await criativos.moverCriativo(await exigirSessaoAcao(), Id.parse(criativoId), acao);
		atualizar();
		return r;
	});
}

/** Tarefa: leva para a etapa `para` (índice; o total = concluída). */
export async function moverTarefa(criativoId: string, para: number) {
	return executar(async () => {
		const r = await criativos.moverTarefa(await exigirSessaoAcao(), Id.parse(criativoId), z.number().int().parse(para));
		atualizar();
		return r;
	});
}

/** Tarefa: renomear, tirar, incluir ou reordenar as etapas. */
export async function salvarEtapas(criativoId: string, etapas: EtapaTarefa[]) {
	return executar(async () => {
		const r = await criativos.salvarEtapas(await exigirSessaoAcao(), Id.parse(criativoId), etapas);
		atualizar();
		return r;
	});
}

export async function salvarConteudo(criativoId: string, dados: DadosConteudoCriativo) {
	return executar(async () => {
		await criativos.salvarConteudoCriativo(await exigirSessaoAcao(), Id.parse(criativoId), dados);
		atualizar();
	});
}

export async function salvarGestao(criativoId: string, dados: DadosGestaoCriativo) {
	return executar(async () => {
		await criativos.salvarGestaoCriativo(await exigirSessaoAcao(), Id.parse(criativoId), dados);
		atualizar();
	});
}

export async function excluirCriativo(criativoId: string) {
	return executar(async () => {
		const r = await criativos.excluirCriativo(await exigirSessaoAcao(), Id.parse(criativoId));
		atualizar();
		return r;
	});
}

export async function restaurarCriativo(criativoId: string) {
	return executar(async () => {
		const r = await criativos.restaurarCriativo(await exigirSessaoAcao(), Id.parse(criativoId));
		atualizar();
		return r;
	});
}

export async function novaVersao(criativoId: string, oQueMudou: string) {
	return executar(async () => {
		const r = await criativos.novaVersao(
			await exigirSessaoAcao(),
			Id.parse(criativoId),
			z.string().max(300).parse(oQueMudou),
		);
		atualizar();
		return r;
	});
}

export async function comentar(criativoId: string, dados: DadosComentario) {
	return executar(async () => {
		const eu = await exigirSessaoAcao();
		await criativos.comentar(
			{ ...eu, nome: eu.apelido || eu.nome },
			{ tipo: "criativo", id: Id.parse(criativoId) },
			dados,
		);
		atualizar();
	});
}

export async function resolverComentario(comentarioId: string, resolvido: boolean) {
	return executar(async () => {
		await criativos.resolverComentario(await exigirSessaoAcao(), Id.parse(comentarioId), z.boolean().parse(resolvido));
		atualizar();
	});
}

export async function excluirComentario(comentarioId: string) {
	return executar(async () => {
		await criativos.excluirComentario(await exigirSessaoAcao(), Id.parse(comentarioId));
		atualizar();
	});
}

export async function registrarHoras(criativoId: string, dados: DadosHoras) {
	return executar(async () => {
		await criativos.registrarHoras(await exigirSessaoAcao(), Id.parse(criativoId), dados);
		atualizar();
	});
}

export async function excluirHoras(registroId: string) {
	return executar(async () => {
		await criativos.excluirHoras(await exigirSessaoAcao(), Id.parse(registroId));
		atualizar();
	});
}

export async function editarCriativo(criativoId: string, dados: DadosEditarCriativo) {
	return executar(async () => {
		await criativos.editarCriativo(await exigirSessaoAcao(), Id.parse(criativoId), dados);
		atualizar();
	});
}

export async function editarComentario(comentarioId: string, texto: string) {
	return executar(async () => {
		await criativos.editarComentario(await exigirSessaoAcao(), Id.parse(comentarioId), z.string().parse(texto));
		atualizar();
	});
}

export async function restaurarComentario(comentarioId: string) {
	return executar(async () => {
		await criativos.restaurarComentario(await exigirSessaoAcao(), Id.parse(comentarioId));
		atualizar();
	});
}

export async function editarHoras(registroId: string, dados: DadosHoras) {
	return executar(async () => {
		await criativos.editarHoras(await exigirSessaoAcao(), Id.parse(registroId), dados);
		atualizar();
	});
}

export async function restaurarHoras(registroId: string) {
	return executar(async () => {
		await criativos.restaurarHoras(await exigirSessaoAcao(), Id.parse(registroId));
		atualizar();
	});
}
