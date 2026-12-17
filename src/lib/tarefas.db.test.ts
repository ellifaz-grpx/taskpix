import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { arquivo, clienteContato, criativo, criativoTransicao, lista, type membro, pauta } from "@/db/schema";
import { type Ator, ETAPAS_PADRAO } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const portal = await import("@/lib/portal");
const pautas = await import("@/lib/pautas");

type Pessoa = Ator & { nome: string };
const ator = (m: typeof membro.$inferSelect): Pessoa => ({
	membroId: m.id,
	perfil: m.perfil,
	areas: m.areas,
	nome: m.apelido || m.nome,
});
let gestor: Pessoa;
let ursula: Pessoa;
let outra: Pessoa;
let projetoId: string;

const tarefa = async (id: string) => (await db.select().from(criativo).where(eq(criativo.id, id)))[0];

beforeEach(async () => {
	await limparBanco();
	gestor = ator(await criarConta({ nome: "Marcos", email: "m@g.com", senha: "senha1234", perfil: "gestor" }));
	ursula = ator(
		await criarConta({
			nome: "Ursula",
			email: "u@g.com",
			senha: "senha1234",
			perfil: "colaborador",
			areas: ["criacao"],
		}),
	);
	outra = ator(
		await criarConta({
			nome: "Carla",
			email: "c@g.com",
			senha: "senha1234",
			perfil: "colaborador",
			areas: ["captacao"],
		}),
	);
	const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Café Aroma" })).id;
	await db.insert(clienteContato).values({ clienteId, nome: "Mariana", email: "mariana@cliente.com", principal: true });
	projetoId = (await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Nova marca" })).id;
});

describe("tarefas", () => {
	it("no projeto: vão para 'Tarefas do projeto' (uma só), nascem com as etapas padrão e o título como nome", async () => {
		const a = await criativos.criarTarefaNoProjeto(gestor, projetoId, {
			tema: "Manual da marca",
			responsavelId: ursula.membroId,
		});
		const b = await criativos.criarTarefaNoProjeto(gestor, projetoId, { tema: "Logo" });
		const internas = await db.select().from(pauta).where(eq(pauta.projetoId, projetoId));
		expect(internas).toHaveLength(1);
		expect(internas[0]).toMatchObject({ interna: true, titulo: "Tarefas do projeto" });
		const t = await tarefa(a.id);
		expect(t).toMatchObject({
			nome: "Manual da marca",
			tipo: "tarefa",
			status: "todo",
			etapa: 0,
			etapas: ETAPAS_PADRAO,
		});
		expect((await tarefa(b.id))?.pautaId).toBe(t?.pautaId);
		// Não aparece como destino do "+ Novo criativo" da barra de cima.
		expect(await pautas.pautasParaNovoCriativo()).toEqual([]);
		await expect(criativos.criarTarefaNoProjeto(ursula, projetoId, { tema: "X tarefa" })).rejects.toThrow("Gestores");
	});

	it("anda pelas etapas: responsável avança, outra pessoa não; status acompanha; histórico guarda os nomes", async () => {
		const { id } = await criativos.criarTarefaNoProjeto(gestor, projetoId, {
			tema: "Página Sobre",
			responsavelId: ursula.membroId,
		});
		await expect(criativos.moverTarefa(outra, id, 1)).rejects.toThrow("Só o responsável");
		await expect(criativos.moverCriativo(gestor, id, { tipo: "avancar" })).rejects.toThrow("etapas dela");
		expect(await criativos.moverTarefa(ursula, id, 1)).toMatchObject({ para: "producao", etapa: "Fazendo" });
		await criativos.moverTarefa(ursula, id, 3);
		expect(await tarefa(id)).toMatchObject({ status: "aprovacao", etapa: 3 });
		// Na aprovação, só o cliente (ou gestão pelo atalho) tira.
		await expect(criativos.moverTarefa(ursula, id, 4)).rejects.toThrow("decisão do cliente");
		await criativos.moverTarefa(gestor, id, 4);
		expect(await tarefa(id)).toMatchObject({ status: "concluido", etapa: 4 });
		const hist = await db.select().from(criativoTransicao).where(eq(criativoTransicao.criativoId, id));
		expect(hist.map((h) => h.etapaPara)).toEqual(["A fazer", "Fazendo", "Aprovação do cliente", "Concluída"]);
		expect((await criativos.listarCriativos({ pautaId: (await tarefa(id))?.pautaId })).at(0)?.etapa).toBe("Concluída");
	});

	it("etapas editáveis: renomear, incluir e tirar mantêm a etapa atual pelo id", async () => {
		const { id } = await criativos.criarTarefaNoProjeto(gestor, projetoId, {
			tema: "Site",
			responsavelId: ursula.membroId,
		});
		await criativos.moverTarefa(ursula, id, 1); // Fazendo
		const [aFazer, fazendo, , aprov] = ETAPAS_PADRAO as [
			(typeof ETAPAS_PADRAO)[0],
			(typeof ETAPAS_PADRAO)[0],
			unknown,
			(typeof ETAPAS_PADRAO)[0],
		];
		await criativos.salvarEtapas(ursula, id, [
			{ ...aFazer, nome: "Briefing" },
			{ id: "", nome: "Wireframe", aprovacao: false },
			fazendo,
			aprov,
		]);
		let t = await tarefa(id);
		expect(t?.etapas?.map((e) => e.nome)).toEqual(["Briefing", "Wireframe", "Fazendo", "Aprovação do cliente"]);
		expect(t).toMatchObject({ etapa: 2, status: "producao" });
		expect(t?.etapas?.[1]?.id).not.toBe("");
		// Tirar a etapa atual: fica na que ocupou o lugar.
		await criativos.salvarEtapas(gestor, id, [{ ...aFazer, nome: "Briefing" }, aprov]);
		t = await tarefa(id);
		expect(t).toMatchObject({ etapa: 1, status: "aprovacao" });
		await expect(criativos.salvarEtapas(outra, id, [aFazer])).rejects.toThrow("Só o responsável");
		await expect(criativos.salvarEtapas(gestor, id, [])).rejects.toThrow("pelo menos uma etapa");
	});

	it("portal: ajuste volta para a etapa de trabalho anterior; aprovado conclui", async () => {
		const { id } = await criativos.criarTarefaNoProjeto(gestor, projetoId, {
			tema: "Logo",
			responsavelId: ursula.membroId,
		});
		const pautaId = (await tarefa(id))?.pautaId as string;
		await criativos.moverTarefa(ursula, id, 3);
		const v = await criativos.novaVersao(ursula, id, "Primeira proposta");
		await db.insert(arquivo).values({
			versaoId: v.id,
			categoria: "peca_final",
			origem: "sistema",
			nome: "logo.pdf",
			mime: "application/pdf",
			storageKey: `t/${id}/logo.pdf`,
		});
		const [motivo] = await db.insert(lista).values({ tipo: "motivo_refacao", valor: "Cor", ordem: 1 }).returning();
		const envio = await portal.enviarAoPortal(gestor, pautaId, { email: false });
		const token = envio.url.split("/p/")[1] as string;
		await portal.decidirNoPortal(
			token,
			"Mariana",
			[{ decisao: "ajuste", versaoId: v.id, texto: "Cor mais forte", motivoId: motivo?.id, ancora: null }],
			null,
		);
		expect(await tarefa(id)).toMatchObject({ etapa: 2, status: "producao" });
		await criativos.moverTarefa(ursula, id, 3);
		const v2 = await criativos.novaVersao(ursula, id, "Cor ajustada");
		await db.insert(arquivo).values({
			versaoId: v2.id,
			categoria: "peca_final",
			origem: "sistema",
			nome: "logo2.pdf",
			mime: "application/pdf",
			storageKey: `t/${id}/logo2.pdf`,
		});
		const envio2 = await portal.enviarAoPortal(gestor, pautaId, { email: false });
		await portal.decidirNoPortal(
			envio2.url.split("/p/")[1] as string,
			"Mariana",
			[{ decisao: "aprovado", versaoId: v2.id }],
			null,
		);
		expect(await tarefa(id)).toMatchObject({ etapa: 4, status: "concluido" });
	});

	it("na pauta comum: tarefa convive com criativos e o 'mover pauta de fase' não mexe nela", async () => {
		const p = await projetos.criarPauta(gestor, projetoId, { titulo: "Lançamento" });
		const t = await criativos.criarCriativo(gestor, p.id, { tipo: "tarefa", tema: "Roteiro do evento" });
		await criativos.criarCriativo(gestor, p.id, { tipo: "post", tema: "Convite" });
		const r = await pautas.moverPautaParaFase(gestor, p.id, "criacao");
		expect(r.movidos).toBe(1);
		expect(await tarefa(t.id)).toMatchObject({ status: "todo", etapa: 0 });
	});
});
