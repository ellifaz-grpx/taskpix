"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import type { PadraoNotificacao } from "@/lib/configuracoes";
import * as cfg from "@/lib/configuracoes";
import { TIPOS_DE_LISTA, type TipoLista } from "@/lib/configuracoes-comum";
import type { Passo, TipoCriativo } from "@/lib/fluxo";
import { exigirSessaoAcao } from "@/lib/sessao";

const pronto = () => revalidatePath("/", "layout");
const Id = z.uuid();
const Tipo = z.enum(Object.keys(TIPOS_DE_LISTA) as [TipoLista, ...TipoLista[]]);

export async function salvarRegras(v: Record<string, number>) {
	return executar(async () => {
		await cfg.salvarRegras(await exigirSessaoAcao(), v);
		pronto();
	});
}
export async function salvarPortal(v: Record<string, boolean>) {
	return executar(async () => {
		await cfg.salvarPortal(await exigirSessaoAcao(), v);
		pronto();
	});
}
export async function salvarEmpresa(v: { nome: string; cnpj: string; email: string }) {
	return executar(async () => {
		await cfg.salvarEmpresa(await exigirSessaoAcao(), v);
		pronto();
	});
}
export async function salvarNotificacoes(v: Partial<PadraoNotificacao>) {
	return executar(async () => {
		await cfg.salvarPadraoNotificacoes(await exigirSessaoAcao(), v);
		pronto();
	});
}
export async function salvarHoras(c: { passo: Passo; tipo: TipoCriativo; horas: number }[]) {
	return executar(async () => {
		await cfg.salvarHoras(await exigirSessaoAcao(), c);
		pronto();
	});
}
export async function adicionarItem(tipo: TipoLista, valor: string) {
	return executar(async () => {
		const r = await cfg.adicionarItem(await exigirSessaoAcao(), Tipo.parse(tipo), String(valor));
		pronto();
		return r;
	});
}
export async function renomearItem(id: string, valor: string) {
	return executar(async () => {
		await cfg.renomearItem(await exigirSessaoAcao(), Id.parse(id), String(valor));
		pronto();
	});
}
export async function ativarItem(id: string, ativo: boolean) {
	return executar(async () => {
		await cfg.ativarItem(await exigirSessaoAcao(), Id.parse(id), !!ativo);
		pronto();
	});
}
export async function reordenarLista(tipo: TipoLista, ids: string[]) {
	return executar(async () => {
		await cfg.reordenarLista(await exigirSessaoAcao(), Tipo.parse(tipo), z.array(Id).parse(ids));
		pronto();
	});
}
