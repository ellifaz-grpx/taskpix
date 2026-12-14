import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { lista, type membro } from "@/db/schema";
import type { Ator } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");

const ator = (m: typeof membro.$inferSelect): Ator => ({ membroId: m.id, perfil: m.perfil, areas: m.areas });
let gestor: Ator;

beforeEach(async () => {
	await limparBanco();
	gestor = ator(await criarConta({ nome: "Marcos", email: "m@g.com", senha: "senha1234", perfil: "gestor" }));
	await db.insert(lista).values({ tipo: "nicho", valor: "Educação", ordem: 0 });
});

describe("nicho novo no cadastro do cliente", () => {
	it("entra na lista de Configurações, sem repetir com outra caixa", async () => {
		await clientes.salvarCliente(gestor, null, { nome: "Pet Feliz", nicho: "Pet" });
		await clientes.salvarCliente(gestor, null, { nome: "Escola Sol", nicho: "educação" });
		expect(await clientes.nichos()).toEqual(["Educação", "Pet"]);
		const valores = await db.select({ v: lista.valor }).from(lista).where(eq(lista.tipo, "nicho"));
		expect(valores).toHaveLength(2);
		const todos = await clientes.listarClientes(gestor);
		expect(todos.find((c) => c.nome === "Escola Sol")?.nicho).toBe("Educação");
	});
});
