"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import * as arquivos from "@/lib/arquivos";
import { exigirSessaoAcao } from "@/lib/sessao";

/** Envio de arquivos da produção (pauta, criativo, versão). Contratos e projeto têm as ações deles. */
const Dono = z.discriminatedUnion("tipo", [
	z.object({ tipo: z.literal("pauta"), id: z.uuid(), categoria: z.enum(["conteudo", "documento", "referencia"]) }),
	z.object({ tipo: z.literal("criativo"), id: z.uuid(), categoria: z.literal("conteudo") }),
	z.object({ tipo: z.literal("versao"), id: z.uuid(), categoria: z.literal("peca_final") }),
]);
export type DonoProducao = z.infer<typeof Dono>;

const Arquivo = z.object({
	nome: z.string().min(1).max(200),
	mime: z.string().max(200),
	tamanho: z.number().int().min(0),
});
const Enviado = z.object({
	chave: z.string().min(1).max(500),
	nome: z.string().min(1).max(200),
	mime: z.string().max(200),
	envioId: z.string().max(1000).optional(),
	partes: z.number().int().min(1).max(10000).optional(),
});

const atualizar = () => {
	revalidatePath("/pautas", "layout");
	revalidatePath("/criativos", "layout");
	revalidatePath("/projetos", "layout");
	revalidatePath("/clientes", "layout");
};

export async function prepararEnvio(dono: DonoProducao, a: z.input<typeof Arquivo>) {
	return executar(async () => arquivos.prepararEnvio(await exigirSessaoAcao(), Dono.parse(dono), Arquivo.parse(a)));
}

export async function confirmarEnvio(dono: DonoProducao, a: z.input<typeof Enviado>) {
	return executar(async () => {
		const r = await arquivos.confirmarEnvio(await exigirSessaoAcao(), Dono.parse(dono), Enviado.parse(a));
		atualizar();
		return r;
	});
}

export async function cancelarEnvio(dono: DonoProducao, a: { chave: string; envioId: string }) {
	return executar(async () =>
		arquivos.cancelarEnvio(await exigirSessaoAcao(), Dono.parse(dono), {
			chave: z.string().max(500).parse(a.chave),
			envioId: z.string().max(1000).parse(a.envioId),
		}),
	);
}

export async function adicionarLink(dono: DonoProducao, a: { nome: string; url: string }) {
	return executar(async () => {
		const r = await arquivos.adicionarLink(await exigirSessaoAcao(), Dono.parse(dono), {
			nome: z.string().max(200).parse(a.nome),
			url: z.string().max(2000).parse(a.url),
		});
		atualizar();
		return r;
	});
}

export async function linkDoArquivo(arquivoId: string) {
	return executar(async () => arquivos.linkDoArquivo(await exigirSessaoAcao(), z.uuid().parse(arquivoId)));
}

export async function verArquivo(arquivoId: string) {
	return executar(async () => arquivos.verArquivo(await exigirSessaoAcao(), z.uuid().parse(arquivoId)));
}

export async function excluirArquivo(arquivoId: string) {
	return executar(async () => {
		await arquivos.excluirArquivo(await exigirSessaoAcao(), z.uuid().parse(arquivoId));
		atualizar();
	});
}

const Edicao = z.object({ nome: z.string().max(200), url: z.string().max(2000).optional() });

export async function editarArquivo(arquivoId: string, dados: z.input<typeof Edicao>) {
	return executar(async () => {
		await arquivos.editarArquivo(await exigirSessaoAcao(), z.uuid().parse(arquivoId), Edicao.parse(dados));
		atualizar();
	});
}

export async function restaurarArquivo(arquivoId: string) {
	return executar(async () => {
		await arquivos.restaurarArquivo(await exigirSessaoAcao(), z.uuid().parse(arquivoId));
		atualizar();
	});
}
