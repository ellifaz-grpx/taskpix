import { eq, isNull } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import {
	arquivo,
	cliente,
	clienteContato,
	comentario,
	contrato,
	criativo,
	type membro,
	projeto,
	projetoAcesso,
	registroHoras,
} from "@/db/schema";
import type { Ator } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));
const apagados: string[] = [];
vi.mock("@/lib/armazenamento", async (orig) => ({
	...(await orig<object>()),
	apagarDoArmazenamento: async (k: string) => {
		apagados.push(k);
	},
}));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const lixeira = await import("@/lib/lixeira");

const DIA = 86_400_000;
const ator = (m: typeof membro.$inferSelect): Ator => ({ membroId: m.id, perfil: m.perfil, areas: m.areas });
let direcao: Ator;
let gestor: Ator;
let x: Awaited<ReturnType<typeof cenario>>;

async function cenario() {
	const c = (await clientes.salvarCliente(gestor, null, { nome: "Café Aroma" })).id;
	const p = (await projetos.salvarProjeto(gestor, null, { clienteId: c, nome: "Redes Sociais" })).id;
	const pt = (await projetos.criarPauta(gestor, p, { titulo: "Janeiro" })).id;
	const cr = (await criativos.criarCriativo(gestor, pt, { tipo: "post", tema: "Café" })).id;
	const [com] = await db
		.insert(comentario)
		.values({ criativoId: cr, autorId: gestor.membroId, texto: "Trocar a foto" })
		.returning();
	const [h] = await db
		.insert(registroHoras)
		.values({ criativoId: cr, membroId: gestor.membroId, passo: "todo", minutos: 30, dia: "2026-12-10" })
		.returning();
	const [arq] = await db
		.insert(arquivo)
		.values({ criativoId: cr, categoria: "conteudo", origem: "sistema", nome: "bruto.mp4", storageKey: "k/bruto.mp4" })
		.returning();
	const [ct] = await db.insert(clienteContato).values({ clienteId: c, nome: "Mariana" }).returning();
	const [k] = await db.insert(contrato).values({ clienteId: c, inicio: "2026-01-01", fim: "2026-12-31" }).returning();
	const [ac] = await db.insert(projetoAcesso).values({ projetoId: p, servico: "Instagram" }).returning();
	return {
		cliente: c,
		projeto: p,
		pauta: pt,
		criativo: cr,
		comentario: com.id,
		horas: h.id,
		arquivo: arq.id,
		contato: ct.id,
		contrato: k.id,
		acesso: ac.id,
	};
}

/** Exclui tudo pelas ações normais (contato e senha direto no banco, como o formulário faz). */
async function excluirTudoMenosCliente() {
	await criativos.excluirComentario(gestor, x.comentario);
	await criativos.excluirHoras(gestor, x.horas);
	await db
		.update(arquivo)
		.set({ excluidoEm: new Date(), excluidoPor: gestor.membroId })
		.where(eq(arquivo.id, x.arquivo));
	await clientes.excluirContrato(direcao, x.contrato);
	await db.update(clienteContato).set({ excluidoEm: new Date() }).where(eq(clienteContato.id, x.contato));
	await projetos.excluirAcesso(direcao, x.acesso);
	await criativos.excluirCriativo(gestor, x.criativo);
	await projetos.excluirPauta(gestor, x.pauta);
}

beforeEach(async () => {
	await limparBanco();
	apagados.length = 0;
	direcao = ator(await criarConta({ nome: "Débora", email: "d@g.com", senha: "senha1234", perfil: "direcao" }));
	gestor = ator(await criarConta({ nome: "Marcos", email: "m@g.com", senha: "senha1234", perfil: "gestor" }));
	x = await cenario();
});

describe("lixeira central", () => {
	it("lista tudo o que foi excluído, com quem excluiu e quando apaga; só a Direção", async () => {
		await excluirTudoMenosCliente();
		await expect(lixeira.itensDaLixeira(gestor)).rejects.toThrow("Direção");
		const itens = await lixeira.itensDaLixeira(direcao);
		expect(itens.map((i) => i.tipo).sort()).toEqual(
			["acesso", "arquivo", "comentario", "contato", "contrato", "criativo", "horas", "pauta"].sort(),
		);
		const cr = itens.find((i) => i.tipo === "criativo");
		expect(cr).toMatchObject({ nome: "Post de Café", onde: "Café Aroma › Janeiro", por: "Marcos" });
		expect(Math.round(((cr?.apagaEm.getTime() ?? 0) - (cr?.excluidoEm.getTime() ?? 0)) / DIA)).toBe(30);
		expect(itens.find((i) => i.tipo === "arquivo")?.onde).toBe("Post de Café");
		expect(await lixeira.totalNaLixeira()).toBe(8);
	});

	it("cliente excluído aparece sozinho (os projetos voltam com ele)", async () => {
		await clientes.excluirCliente(direcao, x.cliente);
		const itens = await lixeira.itensDaLixeira(direcao);
		expect(itens.map((i) => i.tipo)).toEqual(["cliente"]);
		await lixeira.restaurarDaLixeira(direcao, "cliente", x.cliente);
		const [p] = await db.select().from(projeto).where(eq(projeto.id, x.projeto));
		expect(p?.excluidoEm).toBeNull();
	});

	it("restaura cada tipo; pede para restaurar o pai antes", async () => {
		await excluirTudoMenosCliente();
		await expect(lixeira.restaurarDaLixeira(direcao, "criativo", x.criativo)).rejects.toThrow("Restaure a pauta");
		for (const t of ["pauta", "criativo", "comentario", "horas", "arquivo", "contrato", "contato", "acesso"] as const)
			await lixeira.restaurarDaLixeira(direcao, t, x[t]);
		expect(await lixeira.itensDaLixeira(direcao)).toEqual([]);
		await expect(lixeira.restaurarDaLixeira(gestor, "pauta", x.pauta)).rejects.toThrow("Direção");
	});

	it("excluir de vez um item: só se estiver na lixeira, leva o que é dele e o arquivo do storage", async () => {
		await expect(lixeira.apagarDeVez(direcao, "criativo", x.criativo)).rejects.toThrow("não está na lixeira");
		await criativos.excluirCriativo(gestor, x.criativo);
		await expect(lixeira.apagarDeVez(gestor, "criativo", x.criativo)).rejects.toThrow("Direção");
		await lixeira.apagarDeVez(direcao, "criativo", x.criativo);
		expect(await db.select().from(criativo).where(eq(criativo.id, x.criativo))).toHaveLength(0);
		expect(await db.select().from(comentario).where(eq(comentario.id, x.comentario))).toHaveLength(0);
		expect(apagados).toEqual(["k/bruto.mp4"]);
	});

	it("esvaziar apaga tudo o que está na lixeira e nada além", async () => {
		const outro = (await clientes.salvarCliente(gestor, null, { nome: "Fica" })).id;
		await excluirTudoMenosCliente();
		await clientes.excluirCliente(direcao, x.cliente);
		await lixeira.esvaziarLixeira(direcao);
		expect(await lixeira.itensDaLixeira(direcao)).toEqual([]);
		expect(await db.select().from(cliente).where(eq(cliente.id, x.cliente))).toHaveLength(0);
		expect(await db.select().from(cliente).where(isNull(cliente.excluidoEm))).toHaveLength(1);
		expect((await db.select().from(cliente))[0]?.id).toBe(outro);
	});

	it("o job das 4h apaga também comentários, horas, senhas, contatos e contratos com mais de 30 dias", async () => {
		const velho = new Date(Date.now() - 31 * DIA);
		await db.update(comentario).set({ excluidoEm: velho }).where(eq(comentario.id, x.comentario));
		await db.update(contrato).set({ excluidoEm: velho }).where(eq(contrato.id, x.contrato));
		await db.update(clienteContato).set({ excluidoEm: new Date() }).where(eq(clienteContato.id, x.contato));
		const r = await lixeira.purgarLixeira();
		expect(r.itens).toBe(2);
		expect(await db.select().from(comentario).where(eq(comentario.id, x.comentario))).toHaveLength(0);
		expect(await db.select().from(contrato).where(eq(contrato.id, x.contrato))).toHaveLength(0);
		expect(await db.select().from(clienteContato).where(eq(clienteContato.id, x.contato))).toHaveLength(1);
	});
});
