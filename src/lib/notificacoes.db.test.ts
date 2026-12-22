import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import {
	arquivo,
	auditoria,
	cliente,
	clienteContato,
	contrato,
	criativo,
	lista,
	membro,
	notificacao,
	pauta,
	portalLink,
	projeto,
} from "@/db/schema";
import type { Email } from "@/lib/email/modelos";
import type { Evento } from "@/lib/eventos";
import type { Ator } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

/**
 * Pronto da Etapa 5: cada evento da tabela de notificações (docs/01-dominio.md)
 * chega para a pessoa certa. Um teste por evento.
 */

const emails: Email[] = [];
vi.mock("@/lib/fila", () => ({ enfileirarEmail: async (e: Email) => void emails.push(e) }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const pautas = await import("@/lib/pautas");
const portal = await import("@/lib/portal");
const rotinas = await import("@/lib/rotinas");
const { minhasNotificacoes, naoLidas, salvarPreferencia } = await import("@/lib/notificacoes");

const SENHA = "senha1234";
type Pessoa = Ator & { nome: string };
const ator = (m: typeof membro.$inferSelect): Pessoa => ({
	membroId: m.id,
	perfil: m.perfil,
	areas: m.areas,
	nome: m.apelido || m.nome,
});
const DIA = 86_400_000;
const tokenDe = (url: string) => url.split("/p/")[1] as string;

let direcao: Pessoa;
let gestor: Pessoa;
let gestora2: Pessoa;
let ursula: Pessoa; // Criação
let carla: Pessoa; // Captação

beforeEach(async () => {
	emails.length = 0;
	await limparBanco();
	direcao = ator(await criarConta({ nome: "Débora", email: "d@g.com", senha: SENHA, perfil: "direcao" }));
	gestor = ator(
		await criarConta({ nome: "Marcos", email: "m@g.com", senha: SENHA, perfil: "gestor", areas: ["planejamento"] }),
	);
	gestora2 = ator(
		await criarConta({ nome: "Lívia", email: "l@g.com", senha: SENHA, perfil: "gestor", areas: ["atendimento"] }),
	);
	ursula = ator(
		await criarConta({ nome: "Ursula", email: "u@g.com", senha: SENHA, perfil: "colaborador", areas: ["criacao"] }),
	);
	carla = ator(
		await criarConta({ nome: "Carla", email: "c@g.com", senha: SENHA, perfil: "colaborador", areas: ["captacao"] }),
	);
});

/** Quem recebeu um evento no sininho. */
const quem = async (evento: Evento) =>
	(await db.select({ m: notificacao.membroId }).from(notificacao).where(eq(notificacao.evento, evento)))
		.map((n) => n.m)
		.sort();
const ids = (...ps: Pessoa[]) => ps.map((p) => p.membroId).sort();

async function cenario() {
	const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Educação Sul Brasil" })).id;
	await db
		.insert(clienteContato)
		.values({ clienteId, nome: "Mariana Costa", email: "mariana@cliente.com", principal: true });
	const projetoId = (
		await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Volta às Aulas", prazo: "2030-12-20" })
	).id;
	const p = await projetos.criarPauta(gestor, projetoId, { titulo: "Plano de mídia", prazo: "2030-12-10" });
	return { clienteId, projetoId, pautaId: p.id };
}

/** Dois criativos de Ursula em Aprovação, com versão e peça final, já enviados ao portal. */
async function noPortal() {
	const c = await cenario();
	const cs: string[] = [];
	for (const tema of ["Natal", "Matrículas"]) {
		const { id } = await criativos.criarCriativo(gestor, c.pautaId, {
			tipo: "post",
			tema,
			responsavelId: ursula.membroId,
		});
		await criativos.moverCriativo(gestor, id, { tipo: "atalho", para: "aprovacao" });
		const v = await criativos.novaVersao(ursula, id, "Primeira versão");
		await db.insert(arquivo).values({
			versaoId: v.id,
			categoria: "peca_final",
			origem: "sistema",
			nome: "peca.png",
			mime: "image/png",
			storageKey: `teste/${id}.png`,
		});
		cs.push(id);
	}
	const envio = await portal.enviarAoPortal(gestor, c.pautaId, { email: false });
	const token = tokenDe(envio.url);
	const aberto = await portal.abrirPortal(token);
	if (aberto.estado !== "aberto") throw new Error(aberto.estado);
	const versaoDe = (id: string) => aberto.itens.find((i) => i.criativoId === id)?.versaoId as string;
	emails.length = 0;
	return { ...c, cs, token, versaoDe };
}

describe("cada evento chega para a pessoa certa", () => {
	it("Menção: só quem foi mencionado (e não quem escreveu)", async () => {
		const { pautaId } = await cenario();
		const { id } = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Natal" });
		await criativos.comentar(
			gestor,
			{ tipo: "criativo", id },
			{
				texto: "@Ursula e @Marcos, olhem isso",
				mencoes: [ursula.membroId, gestor.membroId],
			},
		);
		expect(await quem("mencao")).toEqual(ids(ursula));
	});

	it("Bandeja: as pessoas da área que recebe", async () => {
		const { pautaId } = await cenario();
		const { id } = await criativos.criarCriativo(gestor, pautaId, { tipo: "reels", tema: "Natal" });
		await criativos.moverCriativo(gestor, id, { tipo: "atalho", para: "edicao" });
		await criativos.moverCriativo(gestor, id, { tipo: "avancar" }); // Edição → Revisão (bandeja da Criação)
		expect(await quem("bandeja")).toEqual(ids(ursula));
	});

	it("Ajuste do cliente: o responsável", async () => {
		const { token, cs, versaoDe } = await noPortal();
		const [motivo] = await db
			.insert(lista)
			.values({ tipo: "motivo_refacao", valor: "Cores", ordem: 1 })
			.returning({ id: lista.id });
		await portal.decidirNoPortal(
			token,
			"Mariana",
			[{ decisao: "ajuste", versaoId: versaoDe(cs[0] as string), motivoId: motivo?.id, texto: "Troque a cor" }],
			null,
		);
		expect(await quem("ajuste_cliente")).toEqual(ids(ursula));
		expect(await quem("aprovado_cliente")).toEqual([]);
	});

	it("Cliente aprovou: o responsável e o gestor do projeto", async () => {
		const { token, cs, versaoDe } = await noPortal();
		await portal.decidirNoPortal(
			token,
			"Mariana",
			[{ decisao: "aprovado", versaoId: versaoDe(cs[1] as string) }],
			null,
		);
		expect(await quem("aprovado_cliente")).toEqual(ids(ursula, gestor));
	});

	it("Criativo atrasado: o responsável, no dia seguinte ao prazo, uma vez só", async () => {
		const { pautaId } = await cenario();
		const { id } = await criativos.criarCriativo(gestor, pautaId, {
			tipo: "post",
			tema: "Natal",
			responsavelId: ursula.membroId,
		});
		const semDono = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Ano novo" });
		const emDia = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Férias" });
		await db.update(criativo).set({ prazo: "2026-12-11" }).where(eq(criativo.id, id));
		await db.update(criativo).set({ prazo: "2026-12-11" }).where(eq(criativo.id, semDono.id));
		await db.update(criativo).set({ prazo: "2026-12-12" }).where(eq(criativo.id, emDia.id));

		const agora = new Date("2026-12-12T11:00:00Z"); // 8h em São Paulo
		expect((await rotinas.avisarAtrasos(new Date("2026-12-11T11:00:00Z"))).avisos).toBe(0); // no dia do prazo, não
		expect((await rotinas.avisarAtrasos(agora)).avisos).toBe(2);
		expect((await rotinas.avisarAtrasos(agora)).avisos).toBe(0); // rodar de novo não repete
		expect(await quem("criativo_atrasado")).toEqual(ids(ursula, gestor)); // sem responsável, vai ao gestor

		// Concluído não conta.
		await db.delete(notificacao);
		await db.update(criativo).set({ prazo: "2026-12-12", status: "concluido" }).where(eq(criativo.id, emDia.id));
		expect((await rotinas.avisarAtrasos(new Date("2026-12-13T11:00:00Z"))).avisos).toBe(0);
	});

	it("Pedido de liberação: a Direção", async () => {
		const { pautaId, clienteId } = await cenario();
		await clientes.mudarStatusCliente(direcao, clienteId, "inadimplente");
		await pautas.pedirLiberacao(gestor, pautaId, "Captação marcada");
		expect(await quem("liberacao_pedido")).toEqual(ids(direcao));
	});

	it("Liberação decidida: quem pediu", async () => {
		const { pautaId, clienteId } = await cenario();
		await clientes.mudarStatusCliente(direcao, clienteId, "inadimplente");
		await pautas.pedirLiberacao(gestora2, pautaId, "Captação marcada");
		await pautas.decidirLiberacao(direcao, pautaId, "negado", "Espere o pagamento");
		expect(await quem("liberacao_decidida")).toEqual(ids(gestora2));
	});

	it("Contrato vencendo: a Direção, uma vez em cada marco (60, 30 e 7 dias)", async () => {
		const { clienteId } = await cenario();
		await clientes.salvarContrato(direcao, clienteId, { inicio: "2026-01-01", fim: "2027-02-01" });
		const dia = (iso: string) => new Date(`${iso}T11:00:00Z`);
		expect((await rotinas.avisarContratos(dia("2026-11-15"))).avisos).toBe(0); // 78 dias
		expect((await rotinas.avisarContratos(dia("2026-12-05"))).avisos).toBe(1); // 58 dias → marco 60
		expect((await rotinas.avisarContratos(dia("2026-12-06"))).avisos).toBe(0);
		expect((await rotinas.avisarContratos(dia("2027-01-05"))).avisos).toBe(1); // 27 dias → marco 30
		expect((await rotinas.avisarContratos(dia("2027-01-28"))).avisos).toBe(1); // 4 dias → marco 7
		expect(await quem("contrato_vencendo")).toEqual(ids(direcao, direcao, direcao));
		const [ultima] = await db
			.select()
			.from(notificacao)
			.where(eq(notificacao.evento, "contrato_vencendo"))
			.orderBy(notificacao.criadoEm)
			.limit(1)
			.offset(2);
		expect(ultima?.titulo).toBe("Contrato de Educação Sul Brasil vence em 4 dias");
	});

	it("Cliente mudou de status: a Direção e os gestores (menos quem mudou)", async () => {
		const { clienteId } = await cenario();
		const outraDirecao = ator(await criarConta({ nome: "Paulo", email: "p@g.com", senha: SENHA, perfil: "direcao" }));
		await clientes.mudarStatusCliente(direcao, clienteId, "inadimplente", "Boleto de novembro");
		expect(await quem("cliente_status")).toEqual(ids(outraDirecao, gestor, gestora2));
		const [n] = await db.select().from(notificacao).where(eq(notificacao.evento, "cliente_status"));
		expect(n?.titulo).toBe("Educação Sul Brasil agora está Inadimplente");
	});

	it("Novo link do portal: o gestor do projeto", async () => {
		const { token, pautaId } = await noPortal();
		await db.update(portalLink).set({ expiraEm: new Date(Date.now() - 1000) });
		await portal.pedirNovoLink(token, "Mariana");
		expect(await quem("novo_link_portal")).toEqual(ids(gestor));
		const [n] = await db.select().from(notificacao).where(eq(notificacao.evento, "novo_link_portal"));
		expect(n?.href).toBe(`/pautas/${pautaId}`);
	});

	it("Resumo do dia: só quem ligou, por e-mail, uma vez por dia", async () => {
		const { pautaId } = await cenario();
		const { id } = await criativos.criarCriativo(gestor, pautaId, {
			tipo: "post",
			tema: "Natal",
			responsavelId: ursula.membroId,
		});
		await db.update(criativo).set({ prazo: "2026-12-11" }).where(eq(criativo.id, id));
		await salvarPreferencia(ursula.membroId, "resumo_dia", "email", true);
		emails.length = 0;
		const agora = new Date("2026-12-12T11:00:00Z");
		expect((await rotinas.enviarResumosDoDia(agora)).enviados).toBe(1);
		expect((await rotinas.enviarResumosDoDia(agora)).enviados).toBe(0);
		expect(emails).toHaveLength(1);
		expect(emails[0]?.para).toBe("u@g.com");
		expect(emails[0]?.texto).toContain("1 atrasado");
		expect(await quem("resumo_dia")).toEqual([]); // não vai para o sininho
	});
});

describe("avisos de prazo do que está na lixeira", () => {
	const vistos = async (p: Pessoa) => (await minhasNotificacoes(p.membroId)).map((n) => n.evento);

	it("some do sininho com o criativo, a pauta, o projeto ou o cliente na lixeira, e volta ao restaurar", async () => {
		const { clienteId, projetoId, pautaId } = await cenario();
		const { id } = await criativos.criarCriativo(gestor, pautaId, {
			tipo: "post",
			tema: "Natal",
			responsavelId: ursula.membroId,
		});
		await db.update(criativo).set({ prazo: "2026-12-11" }).where(eq(criativo.id, id));
		await db.delete(notificacao);
		await rotinas.avisarAtrasos(new Date("2026-12-12T11:00:00Z"));
		expect(await vistos(ursula)).toEqual(["criativo_atrasado"]);

		const passos: [() => Promise<unknown>, () => Promise<unknown>][] = [
			[() => criativos.excluirCriativo(gestor, id), () => criativos.restaurarCriativo(gestor, id)],
			[() => projetos.excluirPauta(gestor, pautaId), () => projetos.restaurarPauta(gestor, pautaId)],
			[() => projetos.excluirProjeto(gestor, projetoId), () => projetos.restaurarProjeto(gestor, projetoId)],
			[
				() => db.update(cliente).set({ excluidoEm: new Date() }).where(eq(cliente.id, clienteId)),
				() => db.update(cliente).set({ excluidoEm: null }).where(eq(cliente.id, clienteId)),
			],
		];
		for (const [excluir, restaurar] of passos) {
			await excluir();
			expect(await vistos(ursula)).toEqual([]);
			expect(await naoLidas(ursula.membroId)).toBe(0);
			await restaurar();
			expect(await vistos(ursula)).toEqual(["criativo_atrasado"]);
			expect(await naoLidas(ursula.membroId)).toBe(1);
		}

		// Apagado de vez também não deixa o aviso para trás.
		await db.delete(criativo).where(eq(criativo.id, id));
		expect(await vistos(ursula)).toEqual([]);
	});

	it("contrato excluído ou de cliente na lixeira não aparece vencendo; os outros avisos ficam", async () => {
		const { clienteId } = await cenario();
		const socio = ator(await criarConta({ nome: "Paulo", email: "p@g.com", senha: SENHA, perfil: "direcao" }));
		await clientes.mudarStatusCliente(socio, clienteId, "alerta");
		await clientes.salvarContrato(direcao, clienteId, { inicio: "2026-01-01", fim: "2027-02-01" });
		await rotinas.avisarContratos(new Date("2026-12-05T11:00:00Z"));
		expect((await vistos(direcao)).sort()).toEqual(["cliente_status", "contrato_vencendo"]);
		await db.update(contrato).set({ excluidoEm: new Date() });
		expect(await vistos(direcao)).toEqual(["cliente_status"]);
		await db.update(contrato).set({ excluidoEm: null });
		await db.update(cliente).set({ excluidoEm: new Date() }).where(eq(cliente.id, clienteId));
		expect(await vistos(direcao)).toEqual(["cliente_status"]);
	});
});

describe("preferências", () => {
	it("sininho desligado não grava; e-mail ligado manda e-mail", async () => {
		const { pautaId } = await cenario();
		await salvarPreferencia(ursula.membroId, "mencao", "sistema", false);
		await salvarPreferencia(ursula.membroId, "mencao", "email", true);
		await salvarPreferencia(carla.membroId, "mencao", "email", false);
		const { id } = await criativos.criarCriativo(gestor, pautaId, { tipo: "post", tema: "Natal" });
		emails.length = 0;
		await criativos.comentar(
			gestor,
			{ tipo: "criativo", id },
			{
				texto: "@Ursula @Carla",
				mencoes: [ursula.membroId, carla.membroId],
			},
		);
		expect(await quem("mencao")).toEqual(ids(carla));
		expect(emails.map((e) => e.para)).toEqual(["u@g.com"]);
		expect(emails[0]?.texto).toContain(`/criativos/${id}`);
	});

	it("quem está inativo não recebe", async () => {
		const { clienteId } = await cenario();
		await db.update(membro).set({ ativo: false }).where(eq(membro.id, gestora2.membroId));
		await clientes.mudarStatusCliente(direcao, clienteId, "bloqueado");
		expect(await quem("cliente_status")).toEqual(ids(gestor));
	});
});

describe("lixeira.purgar", () => {
	it("apaga de vez o que está na lixeira há mais de 30 dias, com registro; o resto fica", async () => {
		const velho = await cenario();
		const novo = await projetos.salvarProjeto(gestor, null, { clienteId: velho.clienteId, nome: "Institucional" });
		const pNova = await projetos.criarPauta(gestor, novo.id, { titulo: "Recente" });
		const cVelho = await criativos.criarCriativo(gestor, pNova.id, { tipo: "post", tema: "Velho" });
		const cFica = await criativos.criarCriativo(gestor, pNova.id, { tipo: "post", tema: "Fica" });

		const antigo = new Date(Date.now() - 31 * DIA);
		await db.update(projeto).set({ excluidoEm: antigo }).where(eq(projeto.id, velho.projetoId));
		await db.update(criativo).set({ excluidoEm: antigo }).where(eq(criativo.id, cVelho.id));
		await db
			.update(criativo)
			.set({ excluidoEm: new Date(Date.now() - 5 * DIA) })
			.where(eq(criativo.id, cFica.id));

		const r = await rotinas.purgarLixeira();
		expect(r).toMatchObject({ clientes: 0, projetos: 1, pautas: 1, criativos: 1 });
		expect(await db.select().from(projeto).where(eq(projeto.id, velho.projetoId))).toHaveLength(0);
		expect(await db.select().from(pauta).where(eq(pauta.id, velho.pautaId))).toHaveLength(0);
		expect(await db.select().from(criativo).where(eq(criativo.id, cFica.id))).toHaveLength(1);
		expect(await db.select().from(cliente).where(eq(cliente.id, velho.clienteId))).toHaveLength(1);
		const log = await db
			.select()
			.from(auditoria)
			.where(and(eq(auditoria.acao, "apagado_de_vez"), eq(auditoria.entidadeId, velho.projetoId)));
		expect(log).toHaveLength(1);
	});
});
