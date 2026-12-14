import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { cliente, criativo, type membro, pauta, projeto } from "@/db/schema";
import type { Ator } from "@/lib/fluxo";
import { ehDoDrive, pastaEfetiva } from "@/lib/pasta-drive-comum";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const { salvarPastaDrive } = await import("@/lib/pasta-drive");

const ator = (m: typeof membro.$inferSelect): Ator => ({ membroId: m.id, perfil: m.perfil, areas: m.areas });
const PASTA = "https://drive.google.com/drive/folders/abc123";

let gestor: Ator;
let colab: Ator;
let ids: { cliente: string; projeto: string; pauta: string; criativo: string };

beforeEach(async () => {
	await limparBanco();
	gestor = ator(await criarConta({ nome: "Marcos", email: "m@g.com", senha: "senha1234", perfil: "gestor" }));
	colab = ator(
		await criarConta({
			nome: "Ursula",
			email: "u@g.com",
			senha: "senha1234",
			perfil: "colaborador",
			areas: ["criacao"],
		}),
	);
	const c = (await clientes.salvarCliente(gestor, null, { nome: "Café Aroma" })).id;
	const p = (await projetos.salvarProjeto(gestor, null, { clienteId: c, nome: "Redes" })).id;
	const pt = (await projetos.criarPauta(gestor, p, { titulo: "Janeiro" })).id;
	const cr = (await criativos.criarCriativo(gestor, pt, { tipo: "post", tema: "Café" })).id;
	ids = { cliente: c, projeto: p, pauta: pt, criativo: cr };
});

describe("pasta no Drive", () => {
	it("projeto só Direção e Gestor; pauta e criativo, a equipe", async () => {
		await expect(salvarPastaDrive(colab, "projeto", ids.projeto, PASTA)).rejects.toThrow("Só Direção e Gestores");
		await salvarPastaDrive(gestor, "projeto", ids.projeto, PASTA);
		await salvarPastaDrive(colab, "pauta", ids.pauta, `${PASTA}/pauta`);
		await salvarPastaDrive(colab, "criativo", ids.criativo, " https://exemplo.com/pasta ");
		expect((await db.select().from(projeto).where(eq(projeto.id, ids.projeto)))[0]?.driveUrl).toBe(PASTA);
		expect((await db.select().from(pauta).where(eq(pauta.id, ids.pauta)))[0]?.driveUrl).toBe(`${PASTA}/pauta`);
		expect((await db.select().from(criativo).where(eq(criativo.id, ids.criativo)))[0]?.driveUrl).toBe(
			"https://exemplo.com/pasta",
		);
		// Vazio tira o link.
		await salvarPastaDrive(colab, "criativo", ids.criativo, "");
		expect((await db.select().from(criativo).where(eq(criativo.id, ids.criativo)))[0]?.driveUrl).toBeNull();
	});

	it("cliente: só Direção e Gestor; o projeto herda do cliente", async () => {
		await expect(salvarPastaDrive(colab, "cliente", ids.cliente, PASTA)).rejects.toThrow("pasta do cliente");
		await salvarPastaDrive(gestor, "cliente", ids.cliente, PASTA);
		expect((await db.select().from(cliente).where(eq(cliente.id, ids.cliente)))[0]?.driveUrl).toBe(PASTA);
		expect(
			pastaEfetiva([
				{ nivel: "projeto", url: null },
				{ nivel: "cliente", url: PASTA },
			])?.de,
		).toBe("cliente");
	});

	it("recusa link inválido e cliente arquivado", async () => {
		await expect(salvarPastaDrive(gestor, "pauta", ids.pauta, "drive.google.com/x")).rejects.toThrow("https://");
		await expect(salvarPastaDrive(gestor, "pauta", ids.pauta, "http://inseguro.com")).rejects.toThrow("https://");
		await db.update(cliente).set({ status: "arquivado" }).where(eq(cliente.id, ids.cliente));
		await expect(salvarPastaDrive(gestor, "pauta", ids.pauta, PASTA)).rejects.toThrow("arquivado");
	});

	it("herança: criativo → pauta → projeto", () => {
		expect(
			pastaEfetiva([
				{ nivel: "criativo", url: null },
				{ nivel: "pauta", url: null },
				{ nivel: "projeto", url: PASTA },
			]),
		).toEqual({
			url: PASTA,
			de: "projeto",
		});
		expect(
			pastaEfetiva([
				{ nivel: "criativo", url: "https://a.com" },
				{ nivel: "projeto", url: PASTA },
			])?.de,
		).toBe("criativo");
		expect(pastaEfetiva([{ nivel: "pauta", url: null }])).toBeNull();
		expect(ehDoDrive(PASTA)).toBe(true);
		expect(ehDoDrive("https://dropbox.com/x")).toBe(false);
	});
});
