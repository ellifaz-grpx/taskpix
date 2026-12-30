import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import {
	cliente,
	comentario,
	criativo,
	criativoTransicao,
	liberacao,
	type membro,
	notificacao,
	pauta,
	projetoMembro,
} from "@/db/schema";
import { type Ator, CHECKLIST_PADRAO } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const pautas = await import("@/lib/pautas");
const { meuDia } = await import("@/lib/meu-dia");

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
let ursula: Pessoa; // Criação
let carla: Pessoa; // Captação
let bruno: Pessoa; // Captação

beforeEach(async () => {
	await limparBanco();
	direcao = ator(await criarConta({ nome: "Débora", email: "d@g.com", senha: SENHA, perfil: "direcao" }));
	gestor = ator(
		await criarConta({ nome: "Marcos", email: "m@g.com", senha: SENHA, perfil: "gestor", areas: ["planejamento"] }),
	);
	ursula = ator(
		await criarConta({ nome: "Ursula", email: "u@g.com", senha: SENHA, perfil: "colaborador", areas: ["criacao"] }),
	);
	carla = ator(
		await criarConta({ nome: "Carla", email: "c@g.com", senha: SENHA, perfil: "colaborador", areas: ["captacao"] }),
	);
	bruno = ator(
		await criarConta({ nome: "Bruno", email: "b@g.com", senha: SENHA, perfil: "colaborador", areas: ["captacao"] }),
	);
});

async function cenario(status: "ativo" | "inadimplente" | "bloqueado" = "ativo") {
	const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Educação Sul Brasil" })).id;
	const projetoId = (
		await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Volta às Aulas", prazo: "2030-12-20" })
	).id;
	const p = await projetos.criarPauta(gestor, projetoId, { titulo: "Plano de mídia", prazo: "2030-12-10" });
	if (status !== "ativo") await clientes.mudarStatusCliente(direcao, clienteId, status);
	return { clienteId, projetoId, pautaId: p.id };
}

const statusDe = async (id: string) =>
	(await db.select({ s: criativo.status, r: criativo.responsavelId }).from(criativo).where(eq(criativo.id, id)))[0];

describe("um Reels percorre os 13 passos", () => {
	it("do ToDo ao publicado, com duas áreas puxando da bandeja, e o Histórico mostra cada passo", async () => {
		const { pautaId, projetoId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, {
			tipo: "reels",
			tema: "Natal",
			responsavelId: gestor.membroId,
		});
		expect(c.nome).toBe("Reels de Natal");

		// Planejamento: o gestor (responsável) avança ToDo → Redação → Preparação (bandeja da Captação).
		await criativos.moverCriativo(gestor, c.id, { tipo: "avancar" });
		await criativos.moverCriativo(gestor, c.id, { tipo: "avancar" });
		expect(await statusDe(c.id)).toEqual({ s: "preparacao", r: null });

		// Na bandeja: quem não é da área não puxa; Carla (Captação) puxa e vira responsável.
		await expect(criativos.moverCriativo(ursula, c.id, { tipo: "puxar" })).rejects.toThrow("Só quem é da área");
		await criativos.moverCriativo(carla, c.id, { tipo: "puxar" });
		expect(await statusDe(c.id)).toEqual({ s: "captacao", r: carla.membroId });

		// Outra pessoa da mesma área (colaborador) não avança o criativo da Carla.
		await expect(criativos.moverCriativo(bruno, c.id, { tipo: "avancar" })).rejects.toThrow("Só o responsável");
		await expect(criativos.moverCriativo(bruno, c.id, { tipo: "atalho", para: "edicao" })).rejects.toThrow(
			"Só o responsável",
		);

		// Captação → Decupagem → Edição → Organização (bandeja da Criação).
		for (let i = 0; i < 3; i++) await criativos.moverCriativo(carla, c.id, { tipo: "avancar" });
		expect(await statusDe(c.id)).toEqual({ s: "organizacao", r: null });

		// Ursula (Criação) puxa; Carla não pode puxar da bandeja da Criação.
		await expect(criativos.moverCriativo(carla, c.id, { tipo: "puxar" })).rejects.toThrow("Só quem é da área");
		await criativos.moverCriativo(ursula, c.id, { tipo: "puxar" });
		expect(await statusDe(c.id)).toEqual({ s: "design", r: ursula.membroId });

		// Design → Produção → Revisão → Aprovação (Portal).
		for (let i = 0; i < 3; i++) await criativos.moverCriativo(ursula, c.id, { tipo: "avancar" });
		expect((await statusDe(c.id))?.s).toBe("aprovacao");

		// Só o cliente (ou atalho de gestão) tira da Aprovação.
		await expect(criativos.moverCriativo(ursula, c.id, { tipo: "avancar" })).rejects.toThrow("decisão do cliente");
		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "entrega" });

		// Entrega → Agendamento → publicado.
		await criativos.moverCriativo(ursula, c.id, { tipo: "avancar" });
		await criativos.moverCriativo(ursula, c.id, { tipo: "avancar" });
		expect((await statusDe(c.id))?.s).toBe("concluido");

		const h = (await criativos.historicoDosCriativos([c.id])).reverse();
		expect(h.map((x) => x.para)).toEqual([
			"todo",
			"redacao",
			"preparacao",
			"captacao",
			"decupagem",
			"edicao",
			"organizacao",
			"design",
			"producao",
			"revisao",
			"aprovacao",
			"entrega",
			"agendamento",
			"concluido",
		]);
		expect(h.map((x) => x.tipo)).toEqual([
			"criar",
			"avancar",
			"avancar",
			"puxar",
			"avancar",
			"avancar",
			"avancar",
			"puxar",
			"avancar",
			"avancar",
			"avancar",
			"atalho",
			"avancar",
			"avancar",
		]);
		expect(h.find((x) => x.tipo === "puxar")?.por).toBe("Carla");

		// Último criativo publicado fecha a pauta (base da pontualidade).
		const [p] = await db.select().from(pauta).where(eq(pauta.id, pautaId));
		expect(p?.status).toBe("concluida");
		expect(p?.concluidaEm).not.toBeNull();

		// Quem puxou entrou na equipe do projeto.
		const equipe = await db.select().from(projetoMembro).where(eq(projetoMembro.projetoId, projetoId));
		expect(equipe.map((e) => e.membroId)).toEqual(expect.arrayContaining([carla.membroId, ursula.membroId]));
	});

	it("chegar na bandeja avisa as pessoas da área", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Matrículas" });
		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "edicao" });
		await criativos.moverCriativo(gestor, c.id, { tipo: "avancar" });
		const avisos = await db.select().from(notificacao).where(eq(notificacao.evento, "bandeja"));
		expect(avisos.map((a) => a.membroId)).toEqual([ursula.membroId]);
	});

	it("criativo voltando reabre a pauta concluída", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Matrículas" });
		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "concluido" });
		expect((await db.select().from(pauta).where(eq(pauta.id, pautaId)))[0]?.status).toBe("concluida");
		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "revisao" });
		const [p] = await db.select().from(pauta).where(eq(pauta.id, pautaId));
		expect(p?.status).toBe("ativa");
		expect(p?.concluidaEm).toBeNull();
	});
});

describe("permissões", () => {
	it("colaborador não cria criativo, não atribui e não usa atalho no criativo dos outros", async () => {
		const { pautaId } = await cenario();
		await expect(criativos.criarCriativo(ursula, pautaId, { tipo: "post", tema: "X Y" })).rejects.toThrow();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Matrículas" });
		await expect(criativos.salvarGestaoCriativo(ursula, c.id, { responsavelId: ursula.membroId })).rejects.toThrow();
		await expect(criativos.moverCriativo(ursula, c.id, { tipo: "atalho", para: "design" })).rejects.toThrow();
		// Mas edita o conteúdo (roteiro, legenda, checklist) e comenta.
		await criativos.salvarConteudoCriativo(ursula, c.id, { legenda: "Matrículas abertas!" });
		await criativos.comentar(
			ursula,
			{ tipo: "criativo", id: c.id },
			{ texto: "Ok @Marcos", mencoes: [gestor.membroId] },
		);
		const avisos = await db.select().from(notificacao).where(eq(notificacao.evento, "mencao"));
		expect(avisos.map((a) => a.membroId)).toEqual([gestor.membroId]);
	});

	it("reatribuir fica no histórico e avisa a pessoa", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Matrículas" });
		await criativos.salvarGestaoCriativo(gestor, c.id, { responsavelId: ursula.membroId });
		const h = await criativos.historicoDosCriativos([c.id]);
		expect(h[0]?.tipo).toBe("reatribuir");
		const avisos = await db.select().from(notificacao).where(eq(notificacao.membroId, ursula.membroId));
		expect(avisos).toHaveLength(1);
	});

	it("comentário guarda a âncora do vídeo, da arte ou da tela", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "carrossel", tema: "5 motivos" });
		await criativos.comentar(
			ursula,
			{ tipo: "criativo", id: c.id },
			{ texto: "Número maior", ancora: { tela: 1, x: 40, y: 60 } },
		);
		const [x] = await db.select().from(comentario).where(eq(comentario.criativoId, c.id));
		expect(x?.ancora).toEqual({ tela: 1, x: 40, y: 60 });
	});
});

describe("cliente Inadimplente e Bloqueado", () => {
	it("pauta de inadimplente espera o ok da Direção; a liberação vale para o portal", async () => {
		const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Clínica Vitta" })).id;
		await clientes.mudarStatusCliente(direcao, clienteId, "inadimplente");
		await db
			.update(cliente)
			.set({ valorEmAberto: "4800", inadimplenteDesde: "2026-11-26" })
			.where(eq(cliente.id, clienteId));
		const projetoId = (await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Conteúdo mensal" })).id;
		const p = await projetos.criarPauta(gestor, projetoId, {
			titulo: "Conteúdo de janeiro",
			motivoLiberacao: "Captação marcada para 6/jan",
		});
		expect(p.status).toBe("aguardando_direcao");
		const pedidos = await db.select().from(notificacao).where(eq(notificacao.evento, "liberacao_pedido"));
		expect(pedidos.map((n) => n.membroId)).toEqual([direcao.membroId]);

		// Enquanto espera, dá para planejar, mas nada se move.
		const c = await criativos.criarCriativo(gestor, p.id, { tipo: "reels", tema: "Verão" });
		await expect(criativos.moverCriativo(gestor, c.id, { tipo: "avancar" })).rejects.toThrow("aguarda o ok");

		// Quem pede não vê o valor; a Direção vê.
		expect((await pautas.dadosDaLiberacao(gestor, p.id)).financeiro).toBeNull();
		const d = await pautas.dadosDaLiberacao(direcao, p.id);
		expect(d.financeiro?.valorEmAberto).toBe(4800);
		expect(d.aberto?.motivo).toBe("Captação marcada para 6/jan");

		await expect(pautas.decidirLiberacao(gestor, p.id, "liberado", null)).rejects.toThrow("Só a Direção");
		await pautas.decidirLiberacao(direcao, p.id, "liberado", "Pode seguir");
		const decidida = await db.select().from(notificacao).where(eq(notificacao.evento, "liberacao_decidida"));
		expect(decidida.map((n) => n.membroId)).toEqual([gestor.membroId]);

		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "revisao" });
		await criativos.moverCriativo(gestor, c.id, { tipo: "avancar" });
		expect((await statusDe(c.id))?.s).toBe("aprovacao");
		const [l] = await db
			.select()
			.from(liberacao)
			.where(and(eq(liberacao.pautaId, p.id)));
		expect(l?.decisao).toBe("liberado");
	});

	it("pauta ativa de cliente que ficou inadimplente não vai ao portal sem o ok", async () => {
		const { pautaId, clienteId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Matrículas" });
		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "revisao" });
		await clientes.mudarStatusCliente(direcao, clienteId, "inadimplente");
		await expect(criativos.moverCriativo(gestor, c.id, { tipo: "avancar" })).rejects.toThrow("peça o ok da Direção");
		await pautas.pedirLiberacao(gestor, pautaId, "Cliente prometeu pagar");
		await pautas.decidirLiberacao(direcao, pautaId, "liberado", null);
		await criativos.moverCriativo(gestor, c.id, { tipo: "avancar" });
		expect((await statusDe(c.id))?.s).toBe("aprovacao");
	});

	it("Direção não libera: a pauta continua esperando", async () => {
		const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Clínica Vitta" })).id;
		await clientes.mudarStatusCliente(direcao, clienteId, "inadimplente");
		const projetoId = (await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Conteúdo mensal" })).id;
		const p = await projetos.criarPauta(gestor, projetoId, { titulo: "Conteúdo de janeiro", pedirLiberacao: false });
		expect(await db.select().from(liberacao)).toHaveLength(0); // rascunho sem pedido
		await pautas.pedirLiberacao(gestor, p.id, null);
		await pautas.decidirLiberacao(direcao, p.id, "negado", "Espera o financeiro");
		const [x] = await db.select().from(pauta).where(eq(pauta.id, p.id));
		expect(x?.status).toBe("aguardando_direcao");
		expect(x?.liberadaEm).toBeNull();
	});

	it("Bloqueado: avança o que está em produção, mas não vai ao portal, não agenda e não cria", async () => {
		const { pautaId, clienteId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Matrículas" });
		await clientes.mudarStatusCliente(direcao, clienteId, "bloqueado");
		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "producao" });
		await criativos.moverCriativo(gestor, c.id, { tipo: "avancar" });
		await expect(criativos.moverCriativo(gestor, c.id, { tipo: "avancar" })).rejects.toThrow("Cliente bloqueado");
		await expect(criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "agendamento" })).rejects.toThrow(
			"Cliente bloqueado",
		);
		await expect(criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Outro" })).rejects.toThrow(
			"bloqueado",
		);
	});

	it("caixa Etapa da pauta leva os criativos à fase e conta os que não puderam", async () => {
		const { pautaId } = await cenario();
		await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Um" });
		await criativos.criarCriativo(gestor, pautaId, { tipo: "reels", tema: "Dois" });
		const r = await pautas.moverPautaParaFase(gestor, pautaId, "criacao");
		expect(r).toEqual({ movidos: 2, recusados: [] });
		const u = await pautas.moverPautaParaFase(ursula, pautaId, "entrega");
		expect(u.movidos).toBe(0);
		expect(u.recusados).toHaveLength(2);
		const completa = await pautas.pautaCompleta(pautaId);
		expect(completa?.fase).toBe("criacao");
	});
});

describe("editar e excluir", () => {
	it("o lápis do criativo muda tema, nome, responsável e estratégia; colaborador não edita", async () => {
		const { pautaId, projetoId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Natal" });
		await expect(criativos.editarCriativo(ursula, c.id, { tema: "Ano Novo" })).rejects.toThrow("Só Direção e Gestores");
		await criativos.editarCriativo(gestor, c.id, {
			tema: "Ano Novo",
			responsavelId: ursula.membroId,
			prazo: "2030-12-01",
			editoria: "Datas",
			objetivo: "Relacionamento",
		});
		const [x] = await db.select().from(criativo).where(eq(criativo.id, c.id));
		expect(x).toMatchObject({
			nome: "Post de Ano Novo",
			tema: "Ano Novo",
			tipo: "post",
			responsavelId: ursula.membroId,
			prazo: "2030-12-01",
			editoria: "Datas",
			objetivo: "Relacionamento",
			publicoAlvo: null,
		});
		// Quem passa a cuidar entra na equipe do projeto.
		const equipe = await db.select().from(projetoMembro).where(eq(projetoMembro.projetoId, projetoId));
		expect(equipe.map((m) => m.membroId)).toContain(ursula.membroId);
	});

	it("carrossel vira reels: nome, checklist e rótulos acompanham; textos, passo e versão ficam", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "carrossel", tema: "Natal" });
		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "design" });
		await criativos.novaVersao(gestor, c.id, "primeira arte");
		await criativos.salvarConteudoCriativo(gestor, c.id, {
			legenda: "Boas festas",
			blocos: [
				{ rotulo: "Tela 1", texto: "Capa", nota: "Visual: árvore" },
				{ rotulo: "Encerramento", texto: "Fim", nota: "" },
			],
			checklist: [
				{ item: "Capa com gancho claro", feito: true },
				{ item: "Conferir com o cliente", feito: true },
			],
		});
		await expect(criativos.editarCriativo(ursula, c.id, { tipo: "reels", tema: "Natal" })).rejects.toThrow(
			"Só Direção e Gestores",
		);
		await criativos.editarCriativo(gestor, c.id, { tipo: "reels", tema: "Ano Novo" });
		const x = await criativos.criativoCompleto(c.id);
		expect(x?.c).toMatchObject({ tipo: "reels", nome: "Reels de Ano Novo", status: "design", legenda: "Boas festas" });
		expect(x?.c.blocos).toEqual([
			{ rotulo: "Cena 1", texto: "Capa", nota: "Visual: árvore" },
			{ rotulo: "Encerramento", texto: "Fim", nota: "" },
		]);
		expect(x?.c.checklist).toEqual([
			...CHECKLIST_PADRAO.reels.map((item) => ({ item, feito: false })),
			{ item: "Conferir com o cliente", feito: true },
		]);
		expect(x?.versoes).toHaveLength(1);
		expect(x?.historico[0]).toMatchObject({ tipo: "formato", etapaDe: "Carrossel", etapaPara: "Reels" });
		// Salvar de novo com o mesmo formato não repete o histórico.
		await criativos.editarCriativo(gestor, c.id, { tipo: "reels", tema: "Ano Novo" });
		expect((await criativos.historicoDosCriativos([c.id])).filter((h) => h.tipo === "formato")).toHaveLength(1);
	});

	it("não muda o formato com o cliente aprovando, nem de tarefa", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "carrossel", tema: "Natal" });
		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "aprovacao" });
		await expect(criativos.editarCriativo(gestor, c.id, { tipo: "reels", tema: "Outro" })).rejects.toThrow("Aprovação");
		expect((await criativos.criativoCompleto(c.id))?.c).toMatchObject({ tipo: "carrossel", tema: "Natal" });
		const t = await criativos.criarCriativo(gestor, pautaId, { tipo: "tarefa", tema: "Site" });
		await expect(criativos.editarCriativo(gestor, t.id, { tipo: "reels", tema: "Site" })).rejects.toThrow("Tarefa");
	});

	it("mudar o formato não esconde o ajuste pendente do cliente", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, {
			tipo: "carrossel",
			tema: "Natal",
			responsavelId: gestor.membroId,
		});
		await db.update(criativo).set({ status: "revisao" }).where(eq(criativo.id, c.id));
		await db
			.insert(criativoTransicao)
			.values({ criativoId: c.id, de: "aprovacao", para: "revisao", tipo: "ajuste_cliente" });
		await criativos.editarCriativo(gestor, c.id, { tipo: "reels", tema: "Natal", responsavelId: gestor.membroId });
		expect((await meuDia(gestor)).urgentes).toMatchObject([{ id: c.id, motivo: "ajuste" }]);
	});

	it("criativo excluído sai da lista e da pauta e volta ao restaurar", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "reels", tema: "Natal" });
		await expect(criativos.excluirCriativo(ursula, c.id)).rejects.toThrow("Só Direção e Gestores");
		await criativos.excluirCriativo(gestor, c.id);
		expect((await criativos.listarCriativos()).map((x) => x.id)).not.toContain(c.id);
		const p = await pautas.pautaCompleta(pautaId);
		expect(p?.criativosNaLixeira.map((x) => x.id)).toEqual([c.id]);
		await expect(criativos.editarCriativo(gestor, c.id, { tema: "Outro" })).rejects.toThrow("lixeira");
		await criativos.restaurarCriativo(gestor, c.id);
		expect((await criativos.listarCriativos()).map((x) => x.id)).toContain(c.id);
	});

	it("comentário: só quem escreveu edita; excluir esconde e Desfazer traz de volta", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Natal" });
		await criativos.comentar(ursula, { tipo: "criativo", id: c.id }, { texto: "Trocar a fonte" });
		const [k] = await db.select().from(comentario).where(eq(comentario.criativoId, c.id));
		const id = (k as typeof comentario.$inferSelect).id;

		await expect(criativos.editarComentario(gestor, id, "Outro texto")).rejects.toThrow("Só quem escreveu");
		await criativos.editarComentario(ursula, id, "Trocar a fonte do título");
		let tela = await criativos.criativoCompleto(c.id);
		expect(tela?.comentarios[0]).toMatchObject({ texto: "Trocar a fonte do título" });
		expect(tela?.comentarios[0]?.editadoEm).toBeInstanceOf(Date);

		await expect(criativos.excluirComentario(carla, id)).rejects.toThrow("Só quem escreveu");
		await criativos.excluirComentario(gestor, id);
		tela = await criativos.criativoCompleto(c.id);
		expect(tela?.comentarios).toHaveLength(0);
		// Nada é apagado de verdade.
		expect(await db.select().from(comentario).where(eq(comentario.id, id))).toHaveLength(1);
		await criativos.restaurarComentario(gestor, id);
		tela = await criativos.criativoCompleto(c.id);
		expect(tela?.comentarios).toHaveLength(1);
	});

	it("horas: quem registrou corrige e exclui com Desfazer; outro colaborador não", async () => {
		const { pautaId } = await cenario();
		const c = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Natal" });
		await criativos.registrarHoras(ursula, c.id, { minutos: 30, dia: "2030-01-10" });
		let tela = await criativos.criativoCompleto(c.id);
		const id = tela?.horas[0]?.id as string;

		await expect(criativos.editarHoras(carla, id, { minutos: 60 })).rejects.toThrow("Só quem registrou");
		await criativos.editarHoras(ursula, id, { minutos: 90, dia: "2030-01-11" });
		tela = await criativos.criativoCompleto(c.id);
		expect(tela?.horas[0]).toMatchObject({ minutos: 90, dia: "2030-01-11" });

		await criativos.excluirHoras(ursula, id);
		expect((await criativos.criativoCompleto(c.id))?.horas).toHaveLength(0);
		expect((await pautas.pautaCompleta(pautaId))?.horas).toHaveLength(0);
		await criativos.restaurarHoras(ursula, id);
		expect((await criativos.criativoCompleto(c.id))?.horas).toHaveLength(1);
	});
});
