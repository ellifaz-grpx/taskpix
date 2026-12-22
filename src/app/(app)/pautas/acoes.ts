"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import * as criativos from "@/lib/criativos";
import type { DadosComentario, DadosConteudoPauta, DadosNovoCriativo } from "@/lib/esquemas";
import { FASES } from "@/lib/fluxo";
import * as pautas from "@/lib/pautas";
import * as portal from "@/lib/portal";
import { exigirSessaoAcao } from "@/lib/sessao";

const Id = z.uuid();
const atualizar = () => {
	revalidatePath("/pautas", "layout");
	revalidatePath("/criativos", "layout");
	revalidatePath("/projetos", "layout");
};
const comNome = async () => {
	const eu = await exigirSessaoAcao();
	return { ...eu, nome: eu.apelido || eu.nome.split(" ")[0] || eu.nome };
};

export async function salvarConteudoPauta(pautaId: string, dados: DadosConteudoPauta) {
	return executar(async () => {
		await pautas.salvarConteudoPauta(await exigirSessaoAcao(), Id.parse(pautaId), dados);
		atualizar();
	});
}

export async function moverPautaParaFase(pautaId: string, fase: string) {
	return executar(async () => {
		const r = await pautas.moverPautaParaFase(await exigirSessaoAcao(), Id.parse(pautaId), z.enum(FASES).parse(fase));
		atualizar();
		return r;
	});
}

export async function pedirLiberacao(pautaId: string, motivo: string) {
	return executar(async () => {
		await pautas.pedirLiberacao(await comNome(), Id.parse(pautaId), z.string().max(500).parse(motivo));
		atualizar();
	});
}

export async function decidirLiberacao(pautaId: string, decisao: "liberado" | "negado", recado: string) {
	return executar(async () => {
		await pautas.decidirLiberacao(
			await comNome(),
			Id.parse(pautaId),
			z.enum(["liberado", "negado"]).parse(decisao),
			z.string().max(500).parse(recado),
		);
		atualizar();
	});
}

export async function comentarNaPauta(pautaId: string, dados: DadosComentario) {
	return executar(async () => {
		await criativos.comentar(await comNome(), { tipo: "pauta", id: Id.parse(pautaId) }, dados);
		atualizar();
	});
}

export async function criarCriativo(pautaId: string, dados: DadosNovoCriativo) {
	return executar(async () => {
		const r = await criativos.criarCriativo(await exigirSessaoAcao(), Id.parse(pautaId), dados);
		atualizar();
		return r;
	});
}

export async function enviarAoPortal(pautaId: string, criativoId?: string) {
	return executar(async () => {
		const r = await portal.enviarAoPortal(
			await exigirSessaoAcao(),
			Id.parse(pautaId),
			criativoId === undefined ? undefined : Id.parse(criativoId),
		);
		atualizar();
		return r;
	});
}
