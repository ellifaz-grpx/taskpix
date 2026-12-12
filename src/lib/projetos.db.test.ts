import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import {
	acessoRevelado,
	auditoria,
	clienteContato,
	clienteStatusHistorico,
	criativo,
	criativoTransicao,
	liberacao,
	type membro,
	pauta,
	projetoAcesso,
} from "@/db/schema";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");

type Ator = { membroId: string; perfil: "direcao" | "gestor" | "colaborador" };
const ator = (m: typeof membro.$inferSelect): Ator => ({ membroId: m.id, perfil: m.perfil });
const SENHA = "senha1234";

let direcao: Ator;
let gestor: Ator;
let colab: Ator;
let outroColab: Ator;

beforeEach(async () => {
	await limparBanco();
	direcao = ator(await criarConta({ nome: "Débora", email: "d@g.com", senha: SENHA, perfil: "direcao" }));
	gestor = ator(await criarConta({ nome: "Marcos", email: "m@g.com", senha: SENHA, perfil: "gestor" }));
	colab = ator(
		await criarConta({ nome: "Ursula", email: "u@g.com", senha: SENHA, perfil: "colaborador", areas: ["criacao"] }),
	);
	outroColab = ator(await criarConta({ nome: "Bruno", email: "b@g.com", senha: SENHA, perfil: "colaborador" }));
});

async function novoCliente(nome = "Café Aroma", extra: Partial<Parameters<typeof clientes.salvarCliente>[2]> = {}) {
	return (await clientes.salvarCliente(gestor, null, { nome, ...extra })).id;
}

async function novoProjeto(clienteId: string) {
	return (await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Campanha de Natal", prazo: "2030-12-20" })).id;
}

describe("clientes", () => {
	it("cria com contatos, CNPJ só com números e histórico de status", async () => {
		const id = await novoCliente("Educação Sul Brasil", {
			documento: "11.222.333/0001-81",
			contatos: [{ nome: "Mariana Costa", cargo: "Marketing" }, { nome: "Paulo" }],
		});
		const lista = await clientes.listarClientes(direcao);
		const l = lista.find((x) => x.id === id);
		expect(l?.contato?.nome).toBe("Mariana Costa"); // primeiro vira principal
		expect(l?.busca).toContain("11222333000181");
		const h = await db.select().from(clienteStatusHistorico).where(eq(clienteStatusHistorico.clienteId, id));
		expect(h).toHaveLength(1);
	});

	it("recusa CNPJ inválido e CNPJ repetido", async () => {
		await expect(novoCliente("Xis", { documento: "11.222.333/0001-00" })).rejects.toThrow("não é válido");
		await novoCliente("Alfa", { documento: "11222333000181" });
		await expect(novoCliente("Beta", { documento: "11222333000181" })).rejects.toThrow("Já existe um cliente");
	});

	it("contato removido do formulário sai da lista sem ser apagado", async () => {
		const id = await novoCliente("Ótica", { contatos: [{ nome: "Ana" }, { nome: "Beto" }] });
		const [ana] = await db.select().from(clienteContato).where(eq(clienteContato.nome, "Ana"));
		await clientes.salvarCliente(gestor, id, {
			nome: "Ótica",
			contatos: [{ id: ana?.id, nome: "Ana Lima", principal: true }],
		});
		const todos = await db.select().from(clienteContato).where(eq(clienteContato.clienteId, id));
		expect(todos).toHaveLength(2);
		expect(todos.find((c) => c.nome === "Beto")?.excluidoEm).not.toBeNull();
		expect(todos.find((c) => c.id === ana?.id)?.nome).toBe("Ana Lima");
	});

	it("só a Direção muda status; gestor que manda status é ignorado", async () => {
		const id = await novoCliente("Móveis", { status: "bloqueado" });
		expect((await clientes.listarClientes(gestor)).find((x) => x.id === id)?.status).toBe("ativo");
		await expect(clientes.mudarStatusCliente(gestor, id, "bloqueado")).rejects.toThrow("Só a Direção");
		await clientes.salvarCliente(direcao, id, { nome: "Móveis", status: "bloqueado", motivoStatus: "Sem pagamento" });
		const h = await db.select().from(clienteStatusHistorico).where(eq(clienteStatusHistorico.clienteId, id));
		expect(h.map((x) => x.para).sort()).toEqual(["ativo", "bloqueado"]);
		expect(h.find((x) => x.para === "bloqueado")?.motivo).toBe("Sem pagamento");
	});

	it("contratos: só Direção; vencendo em 60 dias entra no aviso", async () => {
		const id = await novoCliente();
		await expect(clientes.salvarContrato(gestor, id, { inicio: "2026-01-01", fim: "2026-12-31" })).rejects.toThrow(
			"Só a Direção",
		);
		const hoje = new Date();
		const fim = new Date(hoje.getTime() + 20 * 86_400_000).toISOString().slice(0, 10);
		await clientes.salvarContrato(direcao, id, { inicio: "2026-01-01", fim });
		const daDirecao = (await clientes.listarClientes(direcao)).find((x) => x.id === id);
		expect(daDirecao?.vencendo).toBe(true);
		expect(daDirecao?.contratoFim).toBe(fim);
		const doGestor = (await clientes.listarClientes(gestor)).find((x) => x.id === id);
		expect(doGestor?.contratoFim).toBeNull();
		expect(doGestor?.vencendo).toBe(false);
		await expect(clientes.salvarContrato(direcao, id, { inicio: "2026-05-01", fim: "2026-04-01" })).rejects.toThrow(
			"depois do início",
		);
	});

	it("contrato excluído sai do aviso e o anterior volta a valer; Desfazer traz de volta", async () => {
		const id = await novoCliente();
		const fim = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
		await clientes.salvarContrato(direcao, id, { inicio: "2025-01-01", fim: "2025-12-31" });
		const novo = await clientes.salvarContrato(direcao, id, { inicio: "2026-01-01", fim });
		await expect(clientes.excluirContrato(gestor, novo.id)).rejects.toThrow("Só a Direção");
		await clientes.excluirContrato(direcao, novo.id);
		let linha = (await clientes.listarClientes(direcao)).find((x) => x.id === id);
		expect(linha?.contratoFim).toBe("2025-12-31");
		expect(linha?.vencendo).toBe(false);
		await expect(clientes.salvarContrato(direcao, id, { id: novo.id, inicio: "2026-01-01", fim })).rejects.toThrow(
			"não encontrado",
		);
		await clientes.excluirContrato(direcao, novo.id, false);
		linha = (await clientes.listarClientes(direcao)).find((x) => x.id === id);
		expect(linha?.contratoFim).toBe(fim);
	});
});

describe("pautas e status do cliente", () => {
	it("cliente → projeto → pauta vazia", async () => {
		const p = await novoProjeto(await novoCliente());
		const nova = await projetos.criarPauta(gestor, p, { titulo: "Conteúdo de janeiro" });
		expect(nova.status).toBe("ativa");
		const dados = await projetos.projetoCompleto(gestor, p);
		expect(dados?.pautas).toHaveLength(1);
		expect(dados?.pautas[0]?.criativos).toBe(0);
		expect(dados?.equipe.map((e) => e.id)).toContain(gestor.membroId);
	});

	it("Bloqueado não deixa criar pauta; Arquivado não deixa nem criar projeto", async () => {
		const c = await novoCliente();
		const p = await novoProjeto(c);
		await clientes.mudarStatusCliente(direcao, c, "bloqueado");
		await expect(projetos.criarPauta(gestor, p, { titulo: "Nova" })).rejects.toThrow("Cliente bloqueado");
		await expect(projetos.criarPauta(direcao, p, { titulo: "Nova" })).rejects.toThrow("Cliente bloqueado");
		await clientes.mudarStatusCliente(direcao, c, "arquivado");
		await expect(projetos.salvarProjeto(gestor, null, { clienteId: c, nome: "Outro" })).rejects.toThrow("arquivado");
	});

	it("Inadimplente: gestor cria aguardando a Direção com pedido; Direção cria já liberada", async () => {
		const c = await novoCliente();
		const p = await novoProjeto(c);
		await clientes.mudarStatusCliente(direcao, c, "inadimplente");
		const doGestor = await projetos.criarPauta(gestor, p, { titulo: "Urgente", motivoLiberacao: "Campanha combinada" });
		expect(doGestor.status).toBe("aguardando_direcao");
		const [pedido] = await db.select().from(liberacao).where(eq(liberacao.pautaId, doGestor.id));
		expect(pedido).toMatchObject({ pedidoPor: gestor.membroId, motivo: "Campanha combinada", decisao: null });

		const daDirecao = await projetos.criarPauta(direcao, p, { titulo: "Da Direção" });
		expect(daDirecao.status).toBe("ativa");
		const [x] = await db.select().from(pauta).where(eq(pauta.id, daDirecao.id));
		expect(x?.liberadaEm).not.toBeNull();
		expect(await db.select().from(liberacao).where(eq(liberacao.pautaId, daDirecao.id))).toHaveLength(0);
	});

	it("colaborador não cria pauta", async () => {
		const p = await novoProjeto(await novoCliente());
		await expect(projetos.criarPauta(colab, p, { titulo: "X" })).rejects.toThrow("Só Direção e Gestores");
	});
});

describe("lixeira", () => {
	it("excluir, restaurar e apagar de vez (só Direção, só o que está na lixeira)", async () => {
		const p = await novoProjeto(await novoCliente());
		const { id } = await projetos.criarPauta(gestor, p, { titulo: "Black Friday" });
		await expect(projetos.apagarPautaDeVez(direcao, id)).rejects.toThrow("Exclua a pauta antes");
		await projetos.excluirPauta(gestor, id);
		let [x] = await db.select().from(pauta).where(eq(pauta.id, id));
		expect(x?.excluidoPor).toBe(gestor.membroId);
		await projetos.restaurarPauta(gestor, id);
		[x] = await db.select().from(pauta).where(eq(pauta.id, id));
		expect(x?.excluidoEm).toBeNull();

		await projetos.excluirPauta(gestor, id);
		await expect(projetos.apagarPautaDeVez(gestor, id)).rejects.toThrow("Só a Direção");
		await projetos.apagarPautaDeVez(direcao, id);
		expect(await db.select().from(pauta).where(eq(pauta.id, id))).toHaveLength(0);
		const log = await db.select().from(auditoria).where(eq(auditoria.entidadeId, id));
		expect(log[0]?.acao).toBe("apagada_de_vez");
	});

	it("pauta excluída não conta na saúde", async () => {
		const p = await novoProjeto(await novoCliente());
		const { id } = await projetos.criarPauta(gestor, p, { titulo: "Atrasada", prazo: "2020-01-01" });
		expect((await projetos.projetoCompleto(gestor, p))?.saude.saude).toBe("atencao");
		await projetos.excluirPauta(gestor, id);
		expect((await projetos.projetoCompleto(gestor, p))?.saude.saude).toBe("no_prazo");
	});
});

describe("lixeira de clientes", () => {
	it("só a Direção exclui; projetos vão junto e voltam junto, menos o que já estava na lixeira", async () => {
		const c = await novoCliente();
		const p1 = await novoProjeto(c);
		const p2 = await novoProjeto(c);
		await projetos.excluirProjeto(gestor, p2); // já estava na lixeira antes
		await expect(clientes.excluirCliente(gestor, c)).rejects.toThrow("Só a Direção");
		await clientes.excluirCliente(direcao, c);

		const lista = await clientes.listarClientes(direcao);
		expect(lista.find((x) => x.id === c)?.excluidoEm).not.toBeNull();
		expect((await projetos.listarProjetos()).some((x) => x.id === p1)).toBe(false);
		expect((await projetos.listarProjetos({ excluidos: true })).some((x) => x.id === p1)).toBe(false);
		expect((await clientes.clientesParaSelecao()).some((x) => x.id === c)).toBe(false);
		await expect(projetos.salvarProjeto(gestor, null, { clienteId: c, nome: "Outro" })).rejects.toThrow("lixeira");
		await expect(projetos.restaurarProjeto(gestor, p1)).rejects.toThrow("Restaure o cliente");

		await clientes.restaurarCliente(direcao, c);
		const ativos = (await projetos.listarProjetos()).map((x) => x.id);
		expect(ativos).toContain(p1);
		expect(ativos).not.toContain(p2);
		expect((await projetos.listarProjetos({ excluidos: true })).map((x) => x.id)).toContain(p2);
	});
});

describe("senhas e acessos", () => {
	it("cifra, revela com registro e só mostra para quem pode", async () => {
		const p = await novoProjeto(await novoCliente());
		await projetos.adicionarMembro(gestor, p, colab.membroId);
		const { id } = await projetos.salvarAcesso(gestor, p, {
			servico: "Instagram",
			login: "@cafe",
			senha: "segredo123",
		});
		const [guardado] = await db.select().from(projetoAcesso).where(eq(projetoAcesso.id, id));
		expect(guardado?.senhaCifrada).not.toContain("segredo123");

		expect(await projetos.revelarSenha(colab, id)).toBe("segredo123");
		const registros = await db.select().from(acessoRevelado).where(eq(acessoRevelado.acessoId, id));
		expect(registros).toHaveLength(1);
		expect(registros[0]?.por).toBe(colab.membroId);

		await expect(projetos.revelarSenha(outroColab, id)).rejects.toThrow("só para a equipe");
		await expect(projetos.listarAcessosDoProjeto(outroColab, p)).rejects.toThrow("só para a equipe");
		const lista = await projetos.listarAcessosDoProjeto(gestor, p);
		expect(lista[0]).not.toHaveProperty("senhaCifrada");
		expect((await projetos.projetoCompleto(outroColab, p))?.podeVerSenhas).toBe(false);
	});

	it("editar sem senha mantém a atual", async () => {
		const p = await novoProjeto(await novoCliente());
		const { id } = await projetos.salvarAcesso(gestor, p, { servico: "Meta", senha: "abc12345" });
		await projetos.salvarAcesso(gestor, p, { id, servico: "Meta Business", senha: "" });
		expect(await projetos.revelarSenha(direcao, id)).toBe("abc12345");
	});
});

describe("saúde a partir do banco", () => {
	it("ajuste do cliente pendente + pauta atrasada = Em risco; refação conta envios ao portal", async () => {
		const p = await novoProjeto(await novoCliente());
		const { id: pautaId } = await projetos.criarPauta(gestor, p, { titulo: "Atrasada", prazo: "2020-01-01" });
		const [c] = await db
			.insert(criativo)
			.values({ pautaId, tipo: "reels", tema: "Natal", nome: "Reels de Natal", status: "revisao" })
			.returning();
		const t0 = new Date(Date.now() - 3 * 3_600_000);
		const t1 = new Date(Date.now() - 3_600_000);
		await db.insert(criativoTransicao).values([
			{ criativoId: c?.id as string, de: "revisao", para: "aprovacao", tipo: "avancar", por: gestor.membroId, em: t0 },
			{ criativoId: c?.id as string, de: "aprovacao", para: "revisao", tipo: "ajuste_cliente", por: null, em: t1 },
		]);
		const s = (await projetos.projetoCompleto(gestor, p))?.saude;
		expect(s?.saude).toBe("em_risco");
		expect(s?.refacao).toBe(100);
		expect(s?.motivo).toContain("ajuste do cliente pendente");
	});
});
