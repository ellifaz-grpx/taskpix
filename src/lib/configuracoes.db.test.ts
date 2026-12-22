import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { arquivo, clienteContato, contrato, criativo, lista, type membro, notificacao, portalLink } from "@/db/schema";
import type { Email } from "@/lib/email/modelos";
import { type Ator, HORAS_PADRAO } from "@/lib/fluxo";
import { isoDoDia } from "@/lib/formato";
import { limparBanco } from "@/testes/banco";

const emails: Email[] = [];
vi.mock("@/lib/fila", () => ({ enfileirarEmail: async (e: Email) => void emails.push(e) }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const portal = await import("@/lib/portal");
const rotinas = await import("@/lib/rotinas");
const cfg = await import("@/lib/configuracoes");
const { opcoesDeLista } = await import("@/lib/pautas");
const { salvarPreferencia } = await import("@/lib/notificacoes");
const cap = await import("@/lib/capacidade");

const SENHA = "senha1234";
type Pessoa = Ator & { nome: string };
const ator = (m: typeof membro.$inferSelect): Pessoa => ({
	membroId: m.id,
	perfil: m.perfil,
	areas: m.areas,
	nome: m.apelido || m.nome,
});
const tokenDe = (url: string) => url.split("/p/")[1] as string;

let direcao: Pessoa;
let gestor: Pessoa;
let ursula: Pessoa;

beforeEach(async () => {
	emails.length = 0;
	await limparBanco();
	direcao = ator(await criarConta({ nome: "Débora", email: "d@g.com", senha: SENHA, perfil: "direcao" }));
	gestor = ator(
		await criarConta({ nome: "Marcos", email: "m@g.com", senha: SENHA, perfil: "gestor", areas: ["planejamento"] }),
	);
	ursula = ator(
		await criarConta({ nome: "Ursula", email: "u@g.com", senha: SENHA, perfil: "colaborador", areas: ["criacao"] }),
	);
});

describe("metas e regras", () => {
	it("só a Direção muda; valores fora do limite são recusados; o padrão vale até alguém salvar", async () => {
		expect(await cfg.regra("aviso.contrato_dias")).toBe(60);
		await expect(cfg.salvarRegras(gestor, { "aviso.contrato_dias": 30 })).rejects.toThrow("Só a Direção");
		await expect(cfg.salvarRegras(direcao, { "aviso.contrato_dias": 2 })).rejects.toThrow("entre 7 e 180");
		await expect(cfg.salvarRegras(direcao, { "meta.pontualidade": 90.5 })).rejects.toThrow("inteiro");
		await cfg.salvarRegras(direcao, { "aviso.contrato_dias": 30, "meta.atraso_medio_dias": 1.5, chave_falsa: 1 });
		expect(await cfg.regra("aviso.contrato_dias")).toBe(30);
		expect(await cfg.regra("meta.atraso_medio_dias")).toBe(1.5);
		expect((await cfg.configuracoesCompletas()).regras.chave_falsa).toBeUndefined();
	});

	it("aviso de contrato segue o número de dias configurado", async () => {
		const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Educação Sul Brasil" })).id;
		// Relativo a hoje: a lista de clientes conta os dias a partir da data de verdade.
		const dia = new Date();
		const fim = isoDoDia(new Date(dia.getTime() + 40 * 86_400_000));
		await db.insert(contrato).values({ clienteId, inicio: "2026-01-01", fim });
		await cfg.salvarRegras(direcao, { "aviso.contrato_dias": 30 });
		expect((await rotinas.avisarContratos(dia)).avisos).toBe(0);
		expect((await clientes.listarClientes(direcao)).find((c) => c.id === clienteId)?.vencendo).toBe(false);
		await cfg.salvarRegras(direcao, { "aviso.contrato_dias": 45 });
		expect((await rotinas.avisarContratos(dia)).avisos).toBe(1);
	});
});

describe("horas estimadas", () => {
	it("mudam a carga da equipe; passo que não conta é recusado", async () => {
		await expect(cfg.salvarHoras(direcao, [{ passo: "todo", tipo: "post", horas: 1 }])).rejects.toThrow("inválido");
		await expect(cfg.salvarHoras(gestor, [{ passo: "design", tipo: "post", horas: 1 }])).rejects.toThrow(
			"Só a Direção",
		);
		await cfg.salvarHoras(direcao, [{ passo: "design", tipo: "post", horas: 4.1 }]); // arredonda para 4
		const t = await cap.tabelaDeHoras();
		expect(t.design?.post).toBe(4);
		expect(t.design?.reels).toBe(HORAS_PADRAO.design?.reels);
	});
});

describe("listas", () => {
	it("adiciona sem repetir, renomeia, reordena e desativa (mas não a última)", async () => {
		const a = await cfg.adicionarItem(direcao, "editoria", "  Bastidores ");
		const b = await cfg.adicionarItem(direcao, "editoria", "Educativo");
		await expect(cfg.adicionarItem(direcao, "editoria", "bastidores")).rejects.toThrow("já está na lista");
		await cfg.renomearItem(direcao, b?.id as string, "Dicas");
		await cfg.reordenarLista(direcao, "editoria", [b?.id as string, a?.id as string]);
		expect(await opcoesDeLista("editoria")).toEqual(["Dicas", "Bastidores"]);
		await cfg.ativarItem(direcao, a?.id as string, false);
		expect(await opcoesDeLista("editoria")).toEqual(["Dicas"]);
		await expect(cfg.ativarItem(direcao, b?.id as string, false)).rejects.toThrow("pelo menos um");
	});
});

describe("notificações: padrão da equipe", () => {
	it("o padrão vale para quem não mudou; a preferência da pessoa ganha", async () => {
		const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Vitta" })).id;
		const projetoId = (await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Redes" })).id;
		const p = await projetos.criarPauta(gestor, projetoId, { titulo: "Dezembro" });
		const { id } = await criativos.criarCriativo(gestor, p.id, { tipo: "post", tema: "Natal" });
		await cfg.salvarPadraoNotificacoes(direcao, { mencao: { sistema: false, email: false } });
		await salvarPreferencia(direcao.membroId, "mencao", "sistema", true);
		emails.length = 0;
		await criativos.comentar(
			gestor,
			{ tipo: "criativo", id },
			{
				texto: "@Ursula @Débora",
				mencoes: [ursula.membroId, direcao.membroId],
			},
		);
		const ns = await db.select().from(notificacao);
		expect(ns.map((n) => n.membroId)).toEqual([direcao.membroId]);
		expect(emails).toHaveLength(0);
	});
});

describe("portal do cliente", () => {
	async function noPortal() {
		const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Educação Sul Brasil" })).id;
		await db
			.insert(clienteContato)
			.values({ clienteId, nome: "Mariana", email: "mariana@cliente.com", principal: true });
		const projetoId = (await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Redes" })).id;
		const p = await projetos.criarPauta(gestor, projetoId, { titulo: "Dezembro" });
		const ids: string[] = [];
		for (const tema of ["Natal", "Ano novo"]) {
			const { id } = await criativos.criarCriativo(gestor, p.id, {
				tipo: "post",
				tema,
				responsavelId: ursula.membroId,
			});
			await db.update(criativo).set({ editoria: "Institucional" }).where(eq(criativo.id, id));
			await criativos.moverCriativo(gestor, id, { tipo: "atalho", para: "aprovacao" });
			const v = await criativos.novaVersao(ursula, id, "v1");
			await db.insert(arquivo).values({
				versaoId: v.id,
				categoria: "peca_final",
				origem: "sistema",
				nome: "p.png",
				mime: "image/png",
				storageKey: `t/${id}.png`,
			});
			ids.push(id);
		}
		await db.insert(lista).values({ tipo: "motivo_refacao", valor: "Cores", ordem: 1 });
		const envio = await portal.enviarAoPortal(gestor, p.id, { email: false });
		return { token: tokenDe(envio.url) };
	}

	it("validade do link, motivo opcional, sem 'aprovar todos', sem contexto e sem lembrete", async () => {
		await cfg.salvarRegras(direcao, { "portal.validade_dias": 10 });
		await cfg.salvarPortal(direcao, {
			"portal.exigir_motivo": false,
			"portal.aprovar_todos": false,
			"portal.mostrar_contexto": false,
			"portal.lembrete_ativo": false,
		});
		const { token } = await noPortal();
		const [l] = await db.select().from(portalLink);
		const dias = ((l?.expiraEm.getTime() ?? 0) - Date.now()) / 86_400_000;
		expect(Math.round(dias)).toBe(10);

		const aberto = await portal.abrirPortal(token);
		if (aberto.estado !== "aberto") throw new Error(aberto.estado);
		expect(aberto.opcoes).toEqual({ exigirMotivo: false, aprovarTodos: false });
		expect(aberto.itens[0]?.editoria).toBeNull();
		const [v1, v2] = aberto.itens.map((i) => i.versaoId) as [string, string];

		await expect(
			portal.decidirNoPortal(token, "Mariana", [{ decisao: "aprovado", versaoId: v1 }], null, {
				ignorarJaDecididos: true,
			}),
		).rejects.toThrow("um criativo por vez");
		await portal.decidirNoPortal(
			token,
			"Mariana",
			[{ decisao: "ajuste", versaoId: v2, texto: "Trocar a foto", ancora: null }],
			null,
		);
		expect((await portal.enviarLembretesDoPortal(new Date(Date.now() + 5 * 86_400_000))).enviados).toBe(0);
	});

	it("com o padrão, o motivo é obrigatório", async () => {
		const { token } = await noPortal();
		const aberto = await portal.abrirPortal(token);
		if (aberto.estado !== "aberto") throw new Error(aberto.estado);
		expect(aberto.itens[0]?.editoria).toBe("Institucional");
		await expect(
			portal.decidirNoPortal(
				token,
				"Mariana",
				[{ decisao: "ajuste", versaoId: aberto.itens[0]?.versaoId as string, texto: "Trocar a foto", ancora: null }],
				null,
			),
		).rejects.toThrow("motivo");
	});
});
