"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import * as arquivos from "@/lib/arquivos";
import { consultarCep, consultarCnpj } from "@/lib/brasilapi";
import * as clientes from "@/lib/clientes";
import type { DadosCliente, DadosContrato } from "@/lib/esquemas";
import { STATUS_CLIENTE } from "@/lib/esquemas";
import { exigir, exigirSessaoAcao } from "@/lib/sessao";

const Id = z.uuid();

export async function salvarCliente(clienteId: string | null, dados: DadosCliente) {
	return executar(async () => {
		const eu = await exigir("cadastro.criar");
		const r = await clientes.salvarCliente(eu, clienteId ? Id.parse(clienteId) : null, dados);
		revalidatePath("/clientes", "layout");
		return r;
	});
}

export async function mudarStatus(clienteId: string, para: string, motivo?: string) {
	return executar(async () => {
		const eu = await exigir("cliente.mudar_status");
		const r = await clientes.mudarStatusCliente(eu, Id.parse(clienteId), z.enum(STATUS_CLIENTE).parse(para), motivo);
		revalidatePath("/", "layout");
		return r;
	});
}

export async function buscarCnpj(cnpj: string) {
	return executar(async () => {
		await exigir("cadastro.criar");
		return consultarCnpj(cnpj);
	});
}

export async function buscarCep(cep: string) {
	return executar(async () => {
		await exigir("cadastro.criar");
		return consultarCep(cep);
	});
}

export async function salvarContrato(clienteId: string, dados: DadosContrato) {
	return executar(async () => {
		const eu = await exigir("contrato.ver_editar");
		const r = await clientes.salvarContrato(eu, Id.parse(clienteId), dados);
		revalidatePath("/clientes", "layout");
		return r;
	});
}

const Arquivo = z.object({
	nome: z.string().min(1).max(200),
	mime: z.string().max(200),
	tamanho: z.number().int().min(0),
});

export async function prepararEnvioContrato(contratoId: string, aditivo: boolean, a: z.input<typeof Arquivo>) {
	return executar(async () => {
		const eu = await exigir("contrato.ver_editar");
		return arquivos.prepararEnvio(
			eu,
			{ tipo: "contrato", id: Id.parse(contratoId), categoria: aditivo ? "aditivo" : "contrato" },
			Arquivo.parse(a),
		);
	});
}

export async function confirmarEnvioContrato(
	contratoId: string,
	aditivo: boolean,
	a: { chave: string; nome: string; mime: string; envioId?: string; partes?: number },
) {
	return executar(async () => {
		const eu = await exigir("contrato.ver_editar");
		const r = await arquivos.confirmarEnvio(
			eu,
			{ tipo: "contrato", id: Id.parse(contratoId), categoria: aditivo ? "aditivo" : "contrato" },
			a,
		);
		revalidatePath("/clientes", "layout");
		return r;
	});
}

export async function linkDoArquivo(arquivoId: string) {
	return executar(async () => arquivos.linkDoArquivo(await exigirSessaoAcao(), Id.parse(arquivoId)));
}

export async function excluirCliente(clienteId: string) {
	return executar(async () => {
		await clientes.excluirCliente(await exigir("cliente.excluir"), Id.parse(clienteId));
		revalidatePath("/", "layout");
	});
}

export async function restaurarCliente(clienteId: string) {
	return executar(async () => {
		await clientes.restaurarCliente(await exigir("cliente.excluir"), Id.parse(clienteId));
		revalidatePath("/", "layout");
	});
}

export async function excluirContrato(contratoId: string) {
	return executar(async () => {
		await clientes.excluirContrato(await exigir("contrato.ver_editar"), Id.parse(contratoId));
		revalidatePath("/", "layout");
	});
}

export async function restaurarContrato(contratoId: string) {
	return executar(async () => {
		await clientes.excluirContrato(await exigir("contrato.ver_editar"), Id.parse(contratoId), false);
		revalidatePath("/", "layout");
	});
}
