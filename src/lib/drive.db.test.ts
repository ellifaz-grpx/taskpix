import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { cliente, criativo, type membro, pastaDrive, projeto } from "@/db/schema";
import type { Drive } from "@/lib/drive";
import type { Ator } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const { sincronizarDrive } = await import("@/lib/drive-sincronizar");
const { idDaPasta, urlDaPasta } = await import("@/lib/drive");

/** Drive de mentira: guarda as pastas num Map (id → nome e pai). */
function driveFalso(acessiveis: string[] = []) {
	const pastas = new Map<string, { nome: string; pai: string }>();
	let n = 0;
	const drive: Drive = {
		raiz: async () => "RAIZ",
		criarPasta: async (nome, pai) => {
			const id = `pasta${++n}xxxxxxxx`;
			pastas.set(id, { nome, pai });
			return id;
		},
		renomear: async (id, nome) => {
			const p = pastas.get(id);
			if (p) p.nome = nome;
		},
		acessivel: async (id) => acessiveis.includes(id),
	};
	const caminho = (id: string): string => {
		const p = pastas.get(id);
		return p ? `${p.pai === "RAIZ" ? "" : `${caminho(p.pai)} › `}${p.nome}` : id;
	};
	return { drive, pastas, caminho };
}

const ator = (m: typeof membro.$inferSelect): Ator => ({ membroId: m.id, perfil: m.perfil, areas: m.areas });
let gestor: Ator;
let ids: { cliente: string; projeto: string; pauta: string; criativo: string };

beforeEach(async () => {
	await limparBanco();
	gestor = ator(await criarConta({ nome: "Marcos", email: "m@g.com", senha: "senha1234", perfil: "gestor" }));
	const c = (await clientes.salvarCliente(gestor, null, { nome: "Café Aroma" })).id;
	const p = (await projetos.salvarProjeto(gestor, null, { clienteId: c, nome: "Redes Sociais" })).id;
	const pt = (await projetos.criarPauta(gestor, p, { titulo: "Janeiro" })).id;
	const cr = (await criativos.criarCriativo(gestor, pt, { tipo: "post", tema: "Café" })).id;
	ids = { cliente: c, projeto: p, pauta: pt, criativo: cr };
});

const linkDe = async (id: string) => (await db.select().from(criativo).where(eq(criativo.id, id)))[0]?.driveUrl;

describe("pastas no Drive", () => {
	it("cria cliente › projeto › pauta › criativo e preenche o link de cada um", async () => {
		const f = driveFalso();
		const r = await sincronizarDrive(f.drive);
		expect(r).toMatchObject({ criadas: 4, erros: [] });
		const pc = (await db.select().from(pastaDrive)).find((p) => p.nivel === "criativo");
		expect(f.caminho(pc?.folderId ?? "")).toBe("Café Aroma › Redes Sociais › Janeiro › Post de Café");
		expect(await linkDe(ids.criativo)).toBe(urlDaPasta(pc?.folderId ?? ""));
		// Segunda rodada: nada novo.
		expect(await sincronizarDrive(f.drive)).toMatchObject({ criadas: 0, renomeadas: 0 });
	});

	it("não sobrescreve link colado à mão; adota a pasta se a conta consegue usar", async () => {
		const manual = "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMn";
		await db.update(projeto).set({ driveUrl: manual }).where(eq(projeto.id, ids.projeto));
		await db.update(cliente).set({ driveUrl: "https://exemplo.com/pasta" }).where(eq(cliente.id, ids.cliente));
		const f = driveFalso(["1AbCdEfGhIjKlMn"]);
		const r = await sincronizarDrive(f.drive);
		expect(r).toMatchObject({ criadas: 3, adotadas: 1 });
		expect((await db.select().from(cliente).where(eq(cliente.id, ids.cliente)))[0]?.driveUrl).toBe(
			"https://exemplo.com/pasta",
		);
		const pauta = (await db.select().from(pastaDrive)).find((p) => p.nivel === "pauta");
		expect(f.pastas.get(pauta?.folderId ?? "")?.pai).toBe("1AbCdEfGhIjKlMn");
	});

	it("renomeou no sistema, renomeia a pasta", async () => {
		const f = driveFalso();
		await sincronizarDrive(f.drive);
		await clientes.salvarCliente(gestor, ids.cliente, { nome: "Café Aroma Ltda" });
		expect(await sincronizarDrive(f.drive)).toMatchObject({ renomeadas: 1 });
		const pc = (await db.select().from(pastaDrive)).find((p) => p.nivel === "cliente");
		expect(f.pastas.get(pc?.folderId ?? "")?.nome).toBe("Café Aroma Ltda");
	});

	it("limite por rodada: o resto fica para a próxima, sem filho antes do pai", async () => {
		const f = driveFalso();
		expect(await sincronizarDrive(f.drive, 2)).toMatchObject({ criadas: 2 });
		expect(await sincronizarDrive(f.drive, 2)).toMatchObject({ criadas: 2 });
		expect((await db.select().from(pastaDrive)).length).toBe(4);
	});

	it("lê o id da pasta nos formatos de link do Drive", () => {
		expect(idDaPasta("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMn?usp=sharing")).toBe("1AbCdEfGhIjKlMn");
		expect(idDaPasta("https://drive.google.com/drive/u/0/folders/1AbCdEfGhIjKlMn")).toBe("1AbCdEfGhIjKlMn");
		expect(idDaPasta("https://drive.google.com/open?id=1AbCdEfGhIjKlMn")).toBe("1AbCdEfGhIjKlMn");
		expect(idDaPasta("https://exemplo.com/folders/1AbCdEfGhIjKlMn")).toBeNull();
	});
});
