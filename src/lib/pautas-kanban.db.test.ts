import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { cliente, criativo, type membro, pauta } from "@/db/schema";
import type { Ator } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const { pautasDoKanban } = await import("@/lib/pautas");

const ator = (m: typeof membro.$inferSelect): Ator => ({ membroId: m.id, perfil: m.perfil, areas: m.areas });
let gestor: Ator;
let ids: { cliente: string; projeto: string };

beforeEach(async () => {
	await limparBanco();
	gestor = ator(await criarConta({ nome: "Marcos", email: "m@g.com", senha: "senha1234", perfil: "gestor" }));
	const c = (await clientes.salvarCliente(gestor, null, { nome: "Café Aroma" })).id;
	const p = (await projetos.salvarProjeto(gestor, null, { clienteId: c, nome: "Redes" })).id;
	ids = { cliente: c, projeto: p };
});

const novoCriativo = async (pautaId: string, status: string) => {
	const id = (await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: status })).id;
	await db
		.update(criativo)
		.set({ status: status as typeof criativo.$inferSelect.status })
		.where(eq(criativo.id, id));
};

describe("kanban de pautas", () => {
	it("cada pauta na fase do criativo mais atrasado, com a conta por fase", async () => {
		const janeiro = (await projetos.criarPauta(gestor, ids.projeto, { titulo: "Janeiro" })).id;
		await novoCriativo(janeiro, "edicao");
		await novoCriativo(janeiro, "design");
		await novoCriativo(janeiro, "concluido");
		const vazia = (await projetos.criarPauta(gestor, ids.projeto, { titulo: "Fevereiro" })).id;
		const r = await pautasDoKanban();
		expect(r.find((p) => p.id === janeiro)).toMatchObject({
			fase: "captacao",
			criativos: 3,
			publicados: 1,
			porFase: { planejamento: 0, captacao: 1, criacao: 1, entrega: 0 },
		});
		expect(r.find((p) => p.id === vazia)).toMatchObject({ fase: "planejamento", criativos: 0 });
	});

	it("deixa de fora pauta concluída, na lixeira ou de cliente arquivado", async () => {
		const a = (await projetos.criarPauta(gestor, ids.projeto, { titulo: "Março" })).id;
		const b = (await projetos.criarPauta(gestor, ids.projeto, { titulo: "Abril" })).id;
		await db.update(pauta).set({ status: "concluida" }).where(eq(pauta.id, a));
		await db.update(pauta).set({ excluidoEm: new Date() }).where(eq(pauta.id, b));
		expect(await pautasDoKanban()).toHaveLength(0);
		await projetos.criarPauta(gestor, ids.projeto, { titulo: "Maio" });
		expect(await pautasDoKanban()).toHaveLength(1);
		await db.update(cliente).set({ status: "arquivado" }).where(eq(cliente.id, ids.cliente));
		expect(await pautasDoKanban()).toHaveLength(0);
	});
});
