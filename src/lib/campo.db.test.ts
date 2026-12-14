import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { cliente, criativo, type membro } from "@/db/schema";
import type { Ator } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const campo = await import("@/lib/campo");

const ator = (m: typeof membro.$inferSelect): Ator => ({ membroId: m.id, perfil: m.perfil, areas: m.areas });
const CENAS = [
	{ rotulo: "0:00", texto: "Gancho", nota: "" },
	{ rotulo: "0:03", texto: "Fachada", nota: "Luz natural" },
	{ rotulo: "0:10", texto: "Chamada", nota: "" },
];

let gestor: Ator;
let carla: Ator & { nome: string };
let ids: { cliente: string; pauta: string; criativo: string };

beforeEach(async () => {
	await limparBanco();
	gestor = ator(await criarConta({ nome: "Marcos", email: "m@g.com", senha: "senha1234", perfil: "gestor" }));
	carla = {
		...ator(
			await criarConta({
				nome: "Carla",
				email: "c@g.com",
				senha: "senha1234",
				perfil: "colaborador",
				areas: ["captacao"],
			}),
		),
		nome: "Carla",
	};
	const c = (await clientes.salvarCliente(gestor, null, { nome: "Café Aroma" })).id;
	const p = (await projetos.salvarProjeto(gestor, null, { clienteId: c, nome: "Redes" })).id;
	const pt = (await projetos.criarPauta(gestor, p, { titulo: "Janeiro" })).id;
	const cr = (await criativos.criarCriativo(gestor, pt, { tipo: "reels", tema: "Fachada" })).id;
	await db
		.update(criativo)
		.set({ status: "captacao", responsavelId: carla.membroId, blocos: CENAS })
		.where(eq(criativo.id, cr));
	ids = { cliente: c, pauta: pt, criativo: cr };
});

const lerCriativo = async () => (await db.select().from(criativo).where(eq(criativo.id, ids.criativo)))[0];

describe("captação em campo", () => {
	it("agenda: só os criativos em Captação com a pessoa, com horário, local e cenas", async () => {
		const agora = new Date("2026-12-14T12:00:00-03:00");
		await campo.salvarCaptacao(gestor, ids.criativo, {
			em: "2026-12-14T14:00",
			local: " Rua das Acácias, 120 ",
			contato: "",
		});
		const x = await lerCriativo();
		expect(x?.captacaoEm?.toISOString()).toBe("2026-12-14T17:00:00.000Z");
		expect(x?.captacaoLocal).toBe("Rua das Acácias, 120");
		expect(x?.captacaoContato).toBeNull();

		const a = await campo.agendaDeCampo(carla, agora);
		expect(a.hoje).toBe(1);
		expect(a.itens).toHaveLength(1);
		expect(a.itens[0]).toMatchObject({ quando: "Hoje · 14:00", ehHoje: true, cenas: 3, gravadas: 0 });
		// O gestor não é responsável: agenda vazia.
		expect((await campo.agendaDeCampo(gestor, agora)).itens).toHaveLength(0);
	});

	it("rótulo do horário: hoje, amanhã, outro dia e sem horário", () => {
		const agora = new Date("2026-12-14T12:00:00-03:00");
		expect(campo.quandoDaCaptacao(new Date("2026-12-15T09:30:00-03:00"), agora).rotulo).toBe("Amanhã · 09:30");
		expect(campo.quandoDaCaptacao(new Date("2026-12-18T10:00:00-03:00"), agora).rotulo).toMatch(
			/^sex.*18\/12 · 10:00$/,
		);
		expect(campo.quandoDaCaptacao(null, agora).rotulo).toBe("Sem horário marcado");
	});

	it("marcar cena é idempotente (a fila do celular pode reenviar)", async () => {
		await campo.marcarCena(carla, ids.criativo, 1, true);
		await campo.marcarCena(carla, ids.criativo, 1, true);
		await campo.marcarCena(carla, ids.criativo, 2, true);
		await campo.marcarCena(carla, ids.criativo, 2, false);
		expect((await lerCriativo())?.blocos?.map((b) => !!b.gravado)).toEqual([false, true, false]);
		await expect(campo.marcarCena(carla, ids.criativo, 7, true)).rejects.toThrow("Cena não encontrada");
	});

	it("roteiro de campo traz cenas, dica do briefing e o status", async () => {
		await campo.marcarCena(carla, ids.criativo, 0, true);
		const r = await campo.criativoDeCampo(carla, ids.criativo);
		expect(r?.meu).toBe(true);
		expect(r?.status).toBe("captacao");
		expect(r?.cenas.map((c) => c.gravado)).toEqual([true, false, false]);
		expect(r?.material).toEqual([]);
	});

	it("concluir leva para Decupagem; repetir não faz nada", async () => {
		const r1 = await campo.concluirCaptacao(carla, ids.criativo);
		expect(r1).toEqual({ jaConcluida: false, status: "decupagem" });
		expect((await lerCriativo())?.status).toBe("decupagem");
		const r2 = await campo.concluirCaptacao(carla, ids.criativo);
		expect(r2).toEqual({ jaConcluida: true, status: "decupagem" });
	});

	it("cliente arquivado: não dá para marcar cena nem mudar a captação", async () => {
		await db.update(cliente).set({ status: "arquivado" }).where(eq(cliente.id, ids.cliente));
		await expect(campo.marcarCena(carla, ids.criativo, 0, true)).rejects.toThrow("arquivado");
		await expect(campo.salvarCaptacao(gestor, ids.criativo, { em: "", local: "", contato: "" })).rejects.toThrow(
			"arquivado",
		);
		await expect(
			campo.salvarCaptacao(carla, ids.criativo, { em: "14/12 às 10h", local: "", contato: "" }),
		).rejects.toThrow("inválido");
	});
});
