import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { cliente, configuracao, criativo, criativoTransicao, type membro, pauta } from "@/db/schema";
import type { Ator } from "@/lib/fluxo";
import { datasDoItem, diasUteisAntes, nomeDaPauta, preencherMes, primeiraSegunda } from "@/lib/modelos-comum";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const modelos = await import("@/lib/modelos");

const SENHA = "senha1234";
const ator = (m: typeof membro.$inferSelect): Ator => ({ membroId: m.id, perfil: m.perfil, areas: m.areas });

let direcao: Ator;
let gestor: Ator;
let colab: Ator;
let clienteId: string;
let projetoId: string;

beforeEach(async () => {
	await limparBanco();
	direcao = ator(await criarConta({ nome: "Débora", email: "d@g.com", senha: SENHA, perfil: "direcao" }));
	gestor = ator(await criarConta({ nome: "Marcos", email: "m@g.com", senha: SENHA, perfil: "gestor" }));
	colab = ator(
		await criarConta({ nome: "Ursula", email: "u@g.com", senha: SENHA, perfil: "colaborador", areas: ["criacao"] }),
	);
	clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Café Aroma" })).id;
	projetoId = (await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Redes" })).id;
});

async function modeloMensal() {
	const { id } = await modelos.salvarModelo(gestor, null, {
		nome: "Plano de mídia mensal",
		recorrencia: "mensal",
		briefing: "Pauta de [MÊS]: [temas].",
		checklist: ["Pauta do cliente recebida", "Calendário aprovado"],
	});
	await modelos.salvarItem(gestor, id, null, { tipo: "reels", tema: "Bastidores", editoria: "Bastidores", semana: 2 });
	await modelos.salvarItem(gestor, id, null, {
		tipo: "post",
		tema: "Venda · [produto]",
		editoria: "Promocional",
		semana: 1,
	});
	await modelos.salvarItem(gestor, id, null, { tipo: "carrossel", tema: "Dicas de [MÊS]", semana: 4 });
	return id;
}

describe("datas do modelo", () => {
	it("semana 1 começa na primeira segunda do mês; publica na quarta", () => {
		expect(primeiraSegunda("2027-01")).toBe("2027-01-04");
		expect(primeiraSegunda("2027-02")).toBe("2027-02-01");
		expect(datasDoItem("2027-01", 1, 5).publicacao).toBe("2027-01-06");
		expect(datasDoItem("2027-01", 4, 5).publicacao).toBe("2027-01-27");
	});

	it("prazo de produção volta dias úteis, pulando o fim de semana", () => {
		expect(diasUteisAntes("2027-01-06", 5)).toBe("2026-12-30"); // qua → qua anterior
		expect(diasUteisAntes("2027-01-11", 1)).toBe("2027-01-08"); // seg → sex
		expect(datasDoItem("2027-02", 2, 3).prazo).toBe("2027-02-05");
	});

	it("preenche [MÊS] e sugere o nome da pauta", () => {
		expect(preencherMes("Pauta de [MÊS]: [temas]", "2027-03")).toBe("Pauta de Março: [temas]");
		expect(nomeDaPauta("Plano de mídia mensal", "2027-01")).toBe("Plano de mídia · Janeiro 2027");
		expect(nomeDaPauta("Campanha sazonal", "2027-11")).toBe("Campanha sazonal · Novembro 2027");
	});
});

describe("modelos de pauta", () => {
	it("Direção e Gestor criam e editam; colaborador só vê", async () => {
		const id = await modeloMensal();
		await expect(modelos.salvarModelo(colab, id, { nome: "X", recorrencia: "mensal" })).rejects.toThrow(
			"Só Direção e Gestores",
		);
		await expect(
			modelos.salvarItem(colab, id, null, { tipo: "post", tema: "Oi tudo bem", semana: 1 }),
		).rejects.toThrow();
		await expect(modelos.salvarItem(gestor, id, null, { tipo: "post", tema: "Oi", semana: 7 })).rejects.toThrow(
			"semana",
		);
		const { modelos: lista } = await modelos.listarModelos();
		expect(lista).toHaveLength(1);
		const m = lista[0];
		expect(m?.itens.map((i) => i.nome)).toEqual([
			"Post de Venda · [produto]",
			"Reels de Bastidores",
			"Carrossel de Dicas de [MÊS]",
		]);
		// Horas vêm de Configurações › Horas estimadas: Reels 9h, Post 4h30, Carrossel 7h15.
		expect(m?.horas).toBe(9 + 4.5 + 7.25);
		expect(m?.usos).toBe(0);
	});

	it("duplica com os criativos e exclui sem mexer nas pautas criadas", async () => {
		const id = await modeloMensal();
		const copia = await modelos.duplicarModelo(direcao, id);
		const { modelos: lista } = await modelos.listarModelos();
		expect(lista.find((m) => m.id === copia.id)?.nome).toBe("Plano de mídia mensal (cópia)");
		expect(lista.find((m) => m.id === copia.id)?.itens).toHaveLength(3);
		const itens = lista.find((m) => m.id === id)?.itens ?? [];
		const p = await modelos.usarModelo(gestor, id, {
			projetoId,
			mes: "2027-01",
			titulo: "Plano · Janeiro",
			itens: itens.map((i) => i.id),
		});
		await modelos.excluirModelo(gestor, id);
		const [x] = await db.select().from(pauta).where(eq(pauta.id, p.id));
		expect(x?.modeloId).toBeNull();
		expect(x?.titulo).toBe("Plano · Janeiro");
	});

	it("usar o modelo cria a pauta com criativos, datas, briefing e checklist", async () => {
		await db.insert(configuracao).values({ chave: "prazo.producao_dias_uteis", valor: 3 });
		const id = await modeloMensal();
		const { modelos: lista } = await modelos.listarModelos();
		const itens = lista[0]?.itens ?? [];
		const semCarrossel = itens.filter((i) => i.tipo !== "carrossel").map((i) => i.id);
		const r = await modelos.usarModelo(gestor, id, {
			projetoId,
			mes: "2027-02",
			titulo: "Plano · Fevereiro",
			itens: semCarrossel,
		});
		expect(r.criativos).toBe(2);
		expect(r.status).toBe("ativa");
		const [p] = await db.select().from(pauta).where(eq(pauta.id, r.id));
		expect(p?.briefing).toBe("Pauta de Fevereiro: [temas].");
		expect(p?.checklist).toEqual([
			{ item: "Pauta do cliente recebida", feito: false },
			{ item: "Calendário aprovado", feito: false },
		]);
		expect(p?.modeloId).toBe(id);
		expect(p?.prazo).toBe("2027-02-10"); // última publicação
		const cs = await db.select().from(criativo).where(eq(criativo.pautaId, r.id)).orderBy(criativo.ordem);
		expect(cs.map((c) => [c.nome, c.status, c.prazo, c.editoria])).toEqual([
			["Post de Venda · [produto]", "todo", "2027-01-29", "Promocional"],
			["Reels de Bastidores", "todo", "2027-02-05", "Bastidores"],
		]);
		// Post às 12h e Reels às 18h, horário de Brasília.
		expect(cs[0]?.publicacaoEm?.toISOString()).toBe("2027-02-03T15:00:00.000Z");
		expect(cs[1]?.publicacaoEm?.toISOString()).toBe("2027-02-10T21:00:00.000Z");
		expect(cs[0]?.checklist?.length).toBeGreaterThan(0);
		const ts = await db
			.select()
			.from(criativoTransicao)
			.where(eq(criativoTransicao.criativoId, cs[0]?.id ?? ""));
		expect(ts.map((t) => t.tipo)).toEqual(["criar"]);
		expect((await modelos.listarModelos()).modelos[0]?.usos).toBe(1);
	});

	it("respeita o status do cliente: bloqueado não cria; inadimplente pede o ok da Direção", async () => {
		const id = await modeloMensal();
		const itens = ((await modelos.listarModelos()).modelos[0]?.itens ?? []).map((i) => i.id);
		const dados = { projetoId, mes: "2027-01", titulo: "Janeiro", itens };
		await db.update(cliente).set({ status: "bloqueado" }).where(eq(cliente.id, clienteId));
		await expect(modelos.usarModelo(gestor, id, dados)).rejects.toThrow("bloqueado");
		expect(await db.select().from(pauta)).toHaveLength(0);
		await db.update(cliente).set({ status: "inadimplente" }).where(eq(cliente.id, clienteId));
		const r = await modelos.usarModelo(gestor, id, dados);
		expect(r.status).toBe("aguardando_direcao");
		expect(r.criativos).toBe(3);
		await expect(modelos.usarModelo(colab, id, dados)).rejects.toThrow("Só Direção e Gestores");
		await expect(modelos.usarModelo(gestor, id, { ...dados, itens: [] })).rejects.toThrow("pelo menos um");
	});
});
