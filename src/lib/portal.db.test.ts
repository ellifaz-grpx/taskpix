import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import {
	arquivo,
	clienteContato,
	comentario,
	criativo,
	criativoTransicao,
	lista,
	type membro,
	notificacao,
	portalDecisao,
	portalLink,
} from "@/db/schema";
import type { Email } from "@/lib/email/modelos";
import type { Ator } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

const emails: Email[] = [];
vi.mock("@/lib/fila", () => ({ enfileirarEmail: async (e: Email) => void emails.push(e) }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const portal = await import("@/lib/portal");

const SENHA = "senha1234";
type Pessoa = Ator & { nome: string };
const ator = (m: typeof membro.$inferSelect): Pessoa => ({
	membroId: m.id,
	perfil: m.perfil,
	areas: m.areas,
	nome: m.apelido || m.nome,
});
const tokenDe = (url: string) => url.split("/p/")[1] as string;
const DIA = 24 * 60 * 60 * 1000;

let direcao: Pessoa;
let gestor: Pessoa;
let ursula: Pessoa;
let motivoTexto: string;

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
	const [m] = await db
		.insert(lista)
		.values([
			{ tipo: "motivo_refacao", valor: "Texto ou legenda", ordem: 1 },
			{ tipo: "motivo_refacao", valor: "Corte ou ritmo do vídeo", ordem: 2 },
		])
		.returning();
	motivoTexto = m?.id as string;
});

/** Pauta com 3 criativos em Aprovação, cada um com a v1 e a peça final; Ursula é a responsável. */
async function cenario(opcoes: { semVersao?: boolean } = {}) {
	const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Educação Sul Brasil" })).id;
	await db
		.insert(clienteContato)
		.values({ clienteId, nome: "Mariana Costa", email: "mariana@cliente.com", principal: true });
	const projetoId = (
		await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Volta às Aulas", prazo: "2030-12-20" })
	).id;
	const p = await projetos.criarPauta(gestor, projetoId, { titulo: "Plano de mídia", prazo: "2030-12-10" });
	const ids: string[] = [];
	for (const [tipo, tema] of [
		["reels", "Natal"],
		["post", "Matrículas"],
		["carrossel", "Retrospectiva"],
	] as const) {
		const c = await criativos.criarCriativo(gestor, p.id, { tipo, tema, responsavelId: ursula.membroId });
		await criativos.moverCriativo(gestor, c.id, { tipo: "atalho", para: "aprovacao" });
		if (!opcoes.semVersao) await versaoComPeca(c.id, "Primeira versão");
		ids.push(c.id);
	}
	return { clienteId, projetoId, pautaId: p.id, ids };
}

async function versaoComPeca(criativoId: string, oQueMudou: string) {
	const v = await criativos.novaVersao(ursula, criativoId, oQueMudou);
	await db.insert(arquivo).values({
		versaoId: v.id,
		categoria: "peca_final",
		origem: "sistema",
		nome: `peca-v${v.numero}.mp4`,
		mime: "video/mp4",
		storageKey: `teste/${criativoId}/v${v.numero}.mp4`,
	});
	return v;
}

async function abrir(token: string) {
	const r = await portal.abrirPortal(token);
	if (r.estado !== "aberto") throw new Error(`portal ${r.estado}`);
	return r;
}

const statusDe = async (id: string) =>
	(await db.select({ s: criativo.status }).from(criativo).where(eq(criativo.id, id)))[0]?.s;

describe("portal de aprovação", () => {
	it("cliente aprova 2, pede ajuste em 1 com âncora, sem login; o ajuste aparece no criativo e conta na refação", async () => {
		const { pautaId, projetoId, ids } = await cenario();
		const [reels, post, carrossel] = ids as [string, string, string];

		const envio = await portal.enviarAoPortal(gestor, pautaId);
		expect(envio.enviados).toHaveLength(3);
		expect(emails).toHaveLength(0); // quem manda o link é a equipe
		// Só o hash fica no banco.
		const [l] = await db.select().from(portalLink);
		expect(l?.tokenHash).not.toContain(tokenDe(envio.url));
		expect(l?.expiraEm.getTime()).toBeGreaterThan(Date.now() + 29 * DIA);

		const token = tokenDe(envio.url);
		const aberto = await abrir(token);
		expect(aberto.itens.map((i) => i.decisao)).toEqual([null, null, null]);
		const versaoDe = (id: string) => aberto.itens.find((i) => i.criativoId === id)?.versaoId as string;
		expect(aberto.itens.find((i) => i.criativoId === reels)?.arquivos[0]?.url).toBeTruthy();

		// Nome é obrigatório.
		await expect(
			portal.decidirNoPortal(token, " ", [{ decisao: "aprovado", versaoId: versaoDe(reels) }], null),
		).rejects.toThrow("Diga seu nome");

		await portal.decidirNoPortal(token, "Mariana", [{ decisao: "aprovado", versaoId: versaoDe(reels) }], "200.1.2.3");
		await portal.decidirNoPortal(
			token,
			"Mariana",
			[
				{
					decisao: "ajuste",
					versaoId: versaoDe(post),
					motivoId: motivoTexto,
					texto: "Trocar o título da arte",
					ancora: { x: 40, y: 22.5 },
				},
			],
			"200.1.2.3",
		);
		// "Aprovar os restantes" ignora o que já foi decidido.
		const r = await portal.decidirNoPortal(
			token,
			"Mariana",
			ids.map((id) => ({ decisao: "aprovado" as const, versaoId: versaoDe(id) })),
			null,
			{ ignorarJaDecididos: true },
		);
		expect(r.decididos).toBe(1);

		expect(await statusDe(reels)).toBe("entrega");
		expect(await statusDe(post)).toBe("revisao");
		expect(await statusDe(carrossel)).toBe("entrega");

		// Decidir de novo o mesmo criativo é recusado.
		await expect(
			portal.decidirNoPortal(token, "Mariana", [{ decisao: "aprovado", versaoId: versaoDe(post) }], null),
		).rejects.toThrow("já foi revisado");

		// Cada decisão guarda nome, data/hora e IP.
		const ds = await db.select().from(portalDecisao);
		expect(ds).toHaveLength(3);
		expect(ds.find((d) => d.versaoId === versaoDe(reels))).toMatchObject({ nomeCliente: "Mariana", ip: "200.1.2.3" });

		// O ajuste aparece no criativo, com a âncora e o nome do cliente.
		const completo = await criativos.criativoCompleto(post);
		const aj = completo?.comentarios.find((c) => c.autorCliente);
		expect(aj).toMatchObject({
			autor: "Mariana",
			texto: "Texto ou legenda: Trocar o título da arte",
			ancora: { x: 40, y: 22.5 },
			versaoId: versaoDe(post),
		});
		const [t] = await db
			.select()
			.from(criativoTransicao)
			.where(and(eq(criativoTransicao.criativoId, post), eq(criativoTransicao.tipo, "ajuste_cliente")));
		expect(t).toMatchObject({ de: "aprovacao", para: "revisao", por: null });

		// Avisos: ajuste → responsável; aprovação → responsável e gestor.
		const ns = await db.select().from(notificacao);
		expect(ns.filter((n) => n.evento === "ajuste_cliente").map((n) => n.membroId)).toEqual([ursula.membroId]);
		const aprov = ns.filter((n) => n.evento === "aprovado_cliente");
		expect(aprov.filter((n) => n.membroId === gestor.membroId)).toHaveLength(2);
		expect(aprov.filter((n) => n.membroId === ursula.membroId)).toHaveLength(2);

		// Refação do projeto: 1 de 3 criativos enviados voltou com ajuste.
		const saude = await projetos.saudesDosProjetos([{ id: projetoId, prazo: "2030-12-20" }]);
		expect(saude.get(projetoId)?.refacao).toBe(33);

		// Painel da equipe mostra as decisões.
		const painel = await portal.painelDoPortal(pautaId);
		expect(painel?.itens.map((i) => i.decisao).sort()).toEqual(["ajuste", "aprovado", "aprovado"]);
	});

	it("reenvio depois do ajuste usa o mesmo link, com a v2; sem versão nova o criativo fica de fora", async () => {
		const { pautaId, ids } = await cenario();
		const post = ids[1] as string;
		const envio = await portal.enviarAoPortal(gestor, pautaId);
		const token = tokenDe(envio.url);
		const v1 = (await abrir(token)).itens.find((i) => i.criativoId === post)?.versaoId as string;
		await portal.decidirNoPortal(
			token,
			"Mariana",
			[{ decisao: "ajuste", versaoId: v1, motivoId: motivoTexto, texto: "Outra cor", ancora: null }],
			null,
		);
		// Equipe ajusta e manda de volta para Aprovação, sem criar v2.
		await criativos.moverCriativo(ursula, post, { tipo: "avancar" });
		const painel = await portal.painelDoPortal(pautaId);
		expect(painel?.prontos.find((p) => p.motivo)?.motivo).toContain("Crie a v2");
		await expect(portal.enviarAoPortal(gestor, pautaId, post)).rejects.toThrow("Crie a v2");
		// Pela pauta, o link dos outros continua valendo; o que precisa de ajuste fica de fora.
		const semNovo = await portal.enviarAoPortal(gestor, pautaId);
		expect(semNovo).toMatchObject({ url: envio.url, enviados: [] });
		expect(semNovo.pulados.map((p) => p.nome)).toEqual(["Post de Matrículas"]);

		await versaoComPeca(post, "Cor trocada");
		const de = await portal.enviarAoPortal(gestor, pautaId);
		expect(de.url).toBe(envio.url);
		expect(de.enviados).toEqual(["Post de Matrículas"]);
		const item = (await abrir(token)).itens.find((i) => i.criativoId === post);
		expect(item).toMatchObject({ numero: 2, decisao: null });
	});

	it("copiar de novo devolve o mesmo link, sem mexer no prazo; do criativo, só se ele puder ir", async () => {
		const { pautaId, ids } = await cenario();
		const [reels, post] = ids as [string, string];
		await db.delete(arquivo).where(eq(arquivo.storageKey, `teste/${post}/v1.mp4`));
		expect(await portal.motivoSemLinkDoCriativo(pautaId, reels)).toBeNull();
		expect(await portal.motivoSemLinkDoCriativo(pautaId, post)).toContain("Envie a peça final");
		await expect(portal.enviarAoPortal(gestor, pautaId, post)).rejects.toThrow("Envie a peça final");
		expect(await db.select().from(portalLink)).toHaveLength(0);

		const envio = await portal.enviarAoPortal(gestor, pautaId, reels);
		expect(envio.pulados.map((p) => p.nome)).toEqual(["Post de Matrículas"]);
		const de = await portal.enviarAoPortal(gestor, pautaId, reels);
		expect(de).toMatchObject({ url: envio.url, expiraEm: envio.expiraEm, enviados: [] });
		await expect(portal.enviarAoPortal(gestor, pautaId, post)).rejects.toThrow("Envie a peça final");
		expect(await db.select().from(portalLink)).toHaveLength(1);
		expect(emails).toHaveLength(0);
	});

	it("criativo sem versão não vai; colaborador não envia", async () => {
		const { pautaId } = await cenario({ semVersao: true });
		await expect(portal.enviarAoPortal(gestor, pautaId)).rejects.toThrow("Crie a v1");
		await expect(portal.enviarAoPortal(ursula, pautaId)).rejects.toThrow();
	});

	it("link expirado mostra 'Pedir novo link' e avisa o gestor; não aceita decisão", async () => {
		const { pautaId } = await cenario();
		const envio = await portal.enviarAoPortal(gestor, pautaId);
		const token = tokenDe(envio.url);
		const versaoId = (await abrir(token)).itens[0]?.versaoId as string;
		await db.update(portalLink).set({ expiraEm: new Date(Date.now() - 1000) });
		expect((await portal.abrirPortal(token)).estado).toBe("expirado");
		await expect(portal.decidirNoPortal(token, "Mariana", [{ decisao: "aprovado", versaoId }], null)).rejects.toThrow(
			"expirou",
		);
		await portal.pedirNovoLink(token, "Mariana");
		const [n] = await db.select().from(notificacao).where(eq(notificacao.evento, "novo_link_portal"));
		expect(n?.membroId).toBe(gestor.membroId);
		// Enviar de novo gera outro link.
		const novo = await portal.enviarAoPortal(gestor, pautaId);
		expect(novo.url).not.toBe(envio.url);
		expect((await portal.abrirPortal(tokenDe(novo.url))).estado).toBe("aberto");
		expect((await portal.abrirPortal("token-que-nao-existe-1234567890")).estado).toBe("invalido");
	});

	it("cliente bloqueado: o link não abre e não dá para enviar; inadimplente precisa do ok da Direção", async () => {
		const { clienteId, pautaId } = await cenario();
		const envio = await portal.enviarAoPortal(gestor, pautaId);
		await clientes.mudarStatusCliente(direcao, clienteId, "bloqueado");
		expect((await portal.abrirPortal(tokenDe(envio.url))).estado).toBe("fechado");
		await expect(portal.enviarAoPortal(gestor, pautaId)).rejects.toThrow("bloqueado");

		await clientes.mudarStatusCliente(direcao, clienteId, "inadimplente");
		await expect(portal.enviarAoPortal(gestor, pautaId)).rejects.toThrow("ok da Direção");
		await clientes.mudarStatusCliente(direcao, clienteId, "ativo");
		expect((await portal.abrirPortal(tokenDe(envio.url))).estado).toBe("aberto");
	});

	it("lembrete por e-mail depois de 2 dias sem resposta, uma vez por período", async () => {
		const { pautaId } = await cenario();
		const envio = await portal.enviarAoPortal(gestor, pautaId);
		expect(emails).toHaveLength(0);

		expect((await portal.enviarLembretesDoPortal()).enviados).toBe(0); // ainda não passou 2 dias
		const tresDias = new Date(Date.now() - 3 * DIA);
		await db.update(portalLink).set({ enviadoEm: tresDias });
		expect((await portal.enviarLembretesDoPortal()).enviados).toBe(1);
		expect(emails[0]).toMatchObject({ para: "mariana@cliente.com" });
		expect(emails[0]?.texto).toContain(envio.url);
		expect(emails[0]?.texto).toContain("3 criativos esperando");
		expect((await portal.enviarLembretesDoPortal()).enviados).toBe(0); // já lembrou hoje

		// Dois dias depois do lembrete, lembra de novo; com tudo decidido, não lembra mais.
		const depois = new Date(Date.now() + 2 * DIA + 1000);
		expect((await portal.enviarLembretesDoPortal(depois)).enviados).toBe(1);
		const token = tokenDe(envio.url);
		const itens = (await abrir(token)).itens;
		await portal.decidirNoPortal(
			token,
			"Mariana",
			itens.map((i) => ({ decisao: "aprovado" as const, versaoId: i.versaoId })),
			null,
		);
		expect((await portal.enviarLembretesDoPortal(new Date(Date.now() + 10 * DIA))).enviados).toBe(0);
	});
});

// Garante que o comentário do cliente não tem autor interno.
it("comentário do cliente não tem autorId", async () => {
	const { pautaId, ids } = await cenario();
	const envio = await portal.enviarAoPortal(gestor, pautaId);
	const token = tokenDe(envio.url);
	const v = (await abrir(token)).itens.find((i) => i.criativoId === ids[0])?.versaoId as string;
	await portal.decidirNoPortal(
		token,
		"Mariana",
		[{ decisao: "ajuste", versaoId: v, motivoId: motivoTexto, texto: "Cortar o início", ancora: { segundo: 12 } }],
		null,
	);
	const [c] = await db.select().from(comentario);
	expect(c).toMatchObject({ autorId: null, autorCliente: "Mariana", ancora: { segundo: 12 } });
});
