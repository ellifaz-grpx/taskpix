"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executar } from "@/lib/acoes";
import * as equipe from "@/lib/equipe";
import { AREAS } from "@/lib/fluxo";
import { PERFIS } from "@/lib/permissoes";
import { exigir } from "@/lib/sessao";

const CAMINHO = "/equipe/acessos";

async function eu() {
	const m = await exigir("equipe.gerenciar");
	return { membroId: m.membroId, perfil: m.perfil, nome: m.nome };
}

const Id = z.uuid();
const Perfil = z.enum(PERFIS);
const Areas = z.array(z.enum(AREAS));
const Horas = z.coerce.number().int("Use horas inteiras.").min(1, "Mínimo de 1 hora.").max(60, "Máximo de 60 horas.");
const Repasse = z.union([
	z.object({ tipo: z.literal("bandeja") }),
	z.object({ tipo: z.literal("pessoa"), membroId: Id }),
]);

const Convite = z.object({
	nome: z.string().trim().min(2, "Escreva o nome da pessoa."),
	email: z.email("Confira o e-mail."),
	perfil: Perfil,
	areas: Areas,
	horasSemana: Horas,
	projetoInicialId: z.union([Id, z.literal("")]).optional(),
});

export async function convidar(dados: z.input<typeof Convite>) {
	return executar(async () => {
		const ator = await eu();
		const d = Convite.safeParse(dados);
		if (!d.success) throw new equipe.ErroDeEquipe(d.error.issues[0]?.message ?? "Confira os dados.");
		const r = await equipe.convidar(ator, d.data);
		revalidatePath(CAMINHO);
		return r;
	});
}

export async function reenviar(conviteId: string) {
	return executar(async () => {
		const r = await equipe.reenviarConvite(await eu(), Id.parse(conviteId));
		revalidatePath(CAMINHO);
		return r;
	});
}

export async function copiarLink(conviteId: string) {
	return executar(async () => equipe.linkDoConvite(await eu(), Id.parse(conviteId)));
}

export async function cancelar(conviteId: string) {
	return executar(async () => {
		await equipe.cancelarConvite(await eu(), Id.parse(conviteId));
		revalidatePath(CAMINHO);
	});
}

export async function mudarPerfil(membroId: string, perfil: string) {
	return executar(async () => {
		await equipe.mudarPerfil(await eu(), Id.parse(membroId), Perfil.parse(perfil));
		revalidatePath(CAMINHO);
	});
}

export async function editarAreasEHoras(membroId: string, areas: string[], horas: number) {
	return executar(async () => {
		const h = Horas.safeParse(horas);
		if (!h.success) throw new equipe.ErroDeEquipe(h.error.issues[0]?.message ?? "Confira as horas.");
		await equipe.editarAreasEHoras(await eu(), Id.parse(membroId), Areas.parse(areas), h.data);
		revalidatePath(CAMINHO);
	});
}

/** Para o diálogo de desativar/reatribuir: quantos criativos e para quem dá para passar. */
export async function dadosDoRepasse(membroId: string) {
	return executar(async () => {
		await eu();
		const id = Id.parse(membroId);
		const [lista, pessoas] = await Promise.all([equipe.criativosEmAndamento(id), equipe.pessoasParaRepasse(id)]);
		return { emAndamento: lista.length, pessoas };
	});
}

export async function desativar(membroId: string, para: z.input<typeof Repasse>) {
	return executar(async () => {
		const r = await equipe.desativar(await eu(), Id.parse(membroId), Repasse.parse(para));
		revalidatePath(CAMINHO);
		return r;
	});
}

export async function reatribuir(membroId: string, para: z.input<typeof Repasse>) {
	return executar(async () => {
		const n = await equipe.reatribuirCriativos(await eu(), Id.parse(membroId), Repasse.parse(para));
		revalidatePath(CAMINHO);
		return n;
	});
}

export async function reativar(membroId: string) {
	return executar(async () => {
		await equipe.reativar(await eu(), Id.parse(membroId));
		revalidatePath(CAMINHO);
	});
}
