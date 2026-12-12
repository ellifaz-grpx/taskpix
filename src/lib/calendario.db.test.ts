import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { criativo, criativoTransicao, type membro } from "@/db/schema";
import type { Ator } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const cal = await import("@/lib/calendario");

const SENHA = "senha1234";
type Pessoa = Ator & { nome: string };
const ator = (m: typeof membro.$inferSelect): Pessoa => ({
	membroId: m.id,
	perfil: m.perfil,
	areas: m.areas,
	nome: m.apelido || m.nome,
});

let direcao: Pessoa;
let gestor: Pessoa;
let ursula: Pessoa;

beforeEach(async () => {
	await limparBanco();
	direcao = ator(await criarConta({ nome: "Débora", email: "d@g.com", senha: SENHA, perfil: "direcao" }));
	gestor = ator(
		await criarConta({ nome: "Marcos", email: "m@g.com", senha: SENHA, perfil: "gestor", areas: ["planejamento"] }),
	);
	ursula = ator(
		await criarConta({ nome: "Ursula", email: "u@g.com", senha: SENHA, perfil: "colaborador", areas: ["criacao"] }),
	);
});

async function pautaDe(nome: string) {
	const clienteId = (await clientes.salvarCliente(gestor, null, { nome })).id;
	const projetoId = (await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Redes" })).id;
	const p = await projetos.criarPauta(gestor, projetoId, { titulo: "Dezembro" });
	return { clienteId, projetoId, pautaId: p.id };
}

describe("grade", () => {
	it("mês vai de domingo a sábado; semana começa no domingo", () => {
		expect(cal.periodo("mes", "2026-12-12")).toEqual({ inicio: "2026-11-29", fim: "2027-01-02" });
		expect(cal.periodo("mes", "2027-02-10")).toEqual({ inicio: "2027-01-31", fim: "2027-03-06" });
		expect(cal.periodo("semana", "2026-12-12")).toEqual({ inicio: "2026-12-06", fim: "2026-12-12" });
		expect(cal.periodo("semana", "2026-12-13")).toEqual({ inicio: "2026-12-13", fim: "2026-12-19" });
	});

	it("situação da publicação pelo passo do criativo", () => {
		expect(cal.situacaoDe("concluido")).toBe("publicado");
		expect(cal.situacaoDe("agendamento")).toBe("agendado");
		expect(cal.situacaoDe("entrega")).toBe("aprovado");
		expect(cal.situacaoDe("aprovacao")).toBe("aguardando");
		expect(cal.situacaoDe("revisao", "ajuste_cliente")).toBe("ajuste");
		expect(cal.situacaoDe("design", "avancar")).toBe("producao");
	});
});

describe("publicações", () => {
	it("lista o período no fuso de São Paulo, filtra cliente e esconde a lixeira", async () => {
		const esb = await pautaDe("Educação Sul Brasil");
		const serra = await pautaDe("Móveis Serra");
		const a = await criativos.criarCriativo(gestor, esb.pautaId, { tipo: "reels", tema: "Natal" });
		const b = await criativos.criarCriativo(gestor, serra.pautaId, { tipo: "post", tema: "Venda" });
		const c = await criativos.criarCriativo(gestor, serra.pautaId, { tipo: "post", tema: "Fora" });
		const lixo = await criativos.criarCriativo(gestor, esb.pautaId, { tipo: "post", tema: "Lixo" });
		await cal.agendarPublicacao(gestor, a.id, "2026-12-18T23:30"); // 02:30 UTC do dia 19, mas é dia 18 aqui
		await cal.agendarPublicacao(gestor, b.id, "2026-12-01T00:00");
		await cal.agendarPublicacao(gestor, c.id, "2027-01-03T10:00"); // fora da grade de dezembro
		await cal.agendarPublicacao(gestor, lixo.id, "2026-12-10T10:00");
		await criativos.excluirCriativo(gestor, lixo.id);

		const todos = await cal.publicacoes("2026-11-29", "2027-01-02");
		expect(todos.map((p) => [p.nome, p.dia])).toEqual([
			["Post de Venda", "2026-12-01"],
			["Reels de Natal", "2026-12-18"],
		]);
		expect(todos[0]?.situacao).toBe("producao");
		const soEsb = await cal.publicacoes("2026-11-29", "2027-01-02", esb.clienteId);
		expect(soEsb.map((p) => p.nome)).toEqual(["Reels de Natal"]);
		// Sem data entra na lista para agendar; com data e na lixeira, não.
		const d = await criativos.criarCriativo(gestor, esb.pautaId, { tipo: "post", tema: "Sem data" });
		expect((await cal.semData()).map((x) => x.id)).toEqual([d.id]);
	});

	it("ajuste do cliente aparece como Ajuste pedido", async () => {
		const { pautaId } = await pautaDe("Clínica Vitta");
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "carrossel", tema: "Retrospectiva" });
		await cal.agendarPublicacao(gestor, c.id, "2026-12-16T10:00");
		await db.update(criativo).set({ status: "revisao" }).where(eq(criativo.id, c.id));
		await db
			.insert(criativoTransicao)
			.values({ criativoId: c.id, de: "aprovacao", para: "revisao", tipo: "ajuste_cliente" });
		const [p] = await cal.publicacoes("2026-12-01", "2026-12-31");
		expect(p?.situacao).toBe("ajuste");
	});
});

describe("agendar e reagendar", () => {
	it("qualquer pessoa da equipe agenda; o horário é de São Paulo", async () => {
		const { pautaId } = await pautaDe("Ótica Visão");
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Óculos" });
		expect(await cal.agendarPublicacao(ursula, c.id, "2026-12-20T18:00")).toEqual({ dia: "2026-12-20" });
		const [x] = await db.select({ em: criativo.publicacaoEm }).from(criativo).where(eq(criativo.id, c.id));
		expect(x?.em?.toISOString()).toBe("2026-12-20T21:00:00.000Z");
		await expect(cal.agendarPublicacao(ursula, c.id, "2026-12-20")).rejects.toThrow("dia e o horário");
	});

	it("não agenda cliente bloqueado, nem o que já foi publicado", async () => {
		const { pautaId, clienteId } = await pautaDe("Café Aroma");
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Café" });
		const pub = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Publicado" });
		await db.update(criativo).set({ status: "concluido" }).where(eq(criativo.id, pub.id));
		await expect(cal.agendarPublicacao(gestor, pub.id, "2026-12-20T18:00")).rejects.toThrow("já foi publicado");
		await clientes.mudarStatusCliente(direcao, clienteId, "bloqueado");
		await expect(cal.agendarPublicacao(gestor, c.id, "2026-12-20T18:00")).rejects.toThrow("bloqueado");
		expect(await cal.semData()).toHaveLength(0);
	});
});
