import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { session } from "@/db/auth-schema";
import { cliente, clienteStatusHistorico, criativo, criativoTransicao, membro, pauta, projeto } from "@/db/schema";
import type { Email } from "@/lib/email/modelos";
import { limparBanco } from "@/testes/banco";

const enviados: Email[] = [];
vi.mock("@/lib/fila", () => ({ enfileirarEmail: async (e: Email) => void enviados.push(e) }));

const { auth } = await import("@/lib/auth");
const { criarConta } = await import("@/lib/contas");
const { mudarStatusCliente } = await import("@/lib/clientes");
const equipe = await import("@/lib/equipe");

const SENHA = "senha1234";
type Ator = { membroId: string; perfil: "direcao" | "gestor" | "colaborador"; nome: string };
const ator = (m: typeof membro.$inferSelect): Ator => ({ membroId: m.id, perfil: m.perfil, nome: m.nome });

async function entrar(email: string, senha = SENHA) {
	return auth.api.signInEmail({ body: { email, password: senha } });
}

let direcao: Ator;
let gestor: Ator;

beforeEach(async () => {
	enviados.length = 0;
	await limparBanco();
	direcao = ator(await criarConta({ nome: "Débora Girardi", email: "debora@g.com", senha: SENHA, perfil: "direcao" }));
	gestor = ator(await criarConta({ nome: "Marcos Prado", email: "marcos@g.com", senha: SENHA, perfil: "gestor" }));
});

const tokenDoLink = (link: string) => link.split("/convite/")[1];

describe("convite", () => {
	it("Direção convida, a pessoa aceita pelo link do e-mail, entra e não muda status de cliente", async () => {
		const { link } = await equipe.convidar(direcao, {
			nome: "Rafael Mendes",
			email: "Rafael@G.com ",
			perfil: "colaborador",
			areas: ["criacao"],
			horasSemana: 30,
		});
		expect(enviados).toHaveLength(1);
		expect(enviados[0].para).toBe("rafael@g.com");
		expect(enviados[0].texto).toContain(link);

		const token = tokenDoLink(link);
		expect((await equipe.conviteDoToken(token)).situacao).toBe("valido");

		const { membroId } = await equipe.aceitarConvite(token, { senha: SENHA, apelido: "Rafa" });
		const [m] = await db.select().from(membro).where(eq(membro.id, membroId));
		expect(m).toMatchObject({
			perfil: "colaborador",
			areas: ["criacao"],
			horasSemana: 30,
			apelido: "Rafa",
			ativo: true,
		});
		expect((await equipe.conviteDoToken(token)).situacao).toBe("aceito");

		const r = await entrar("rafael@g.com");
		expect(r.user.email).toBe("rafael@g.com");

		const [c] = await db.insert(cliente).values({ nome: "Café Aroma" }).returning();
		await expect(mudarStatusCliente(ator(m), c.id, "bloqueado")).rejects.toThrow(/Só a Direção/);
		await expect(mudarStatusCliente(gestor, c.id, "bloqueado")).rejects.toThrow(/Só a Direção/);
		await mudarStatusCliente(direcao, c.id, "bloqueado", "Contrato suspenso");
		const hist = await db.select().from(clienteStatusHistorico).where(eq(clienteStatusHistorico.clienteId, c.id));
		expect(hist).toMatchObject([{ de: "ativo", para: "bloqueado", por: direcao.membroId }]);
	});

	it("só a Direção convida, reenvia, copia e cancela", async () => {
		const dados = { nome: "X", email: "x@g.com", perfil: "colaborador" as const, areas: [], horasSemana: 40 };
		await expect(equipe.convidar(gestor, dados)).rejects.toThrow(/Só a Direção/);
		const { conviteId } = await equipe.convidar(direcao, dados);
		await expect(equipe.reenviarConvite(gestor, conviteId)).rejects.toThrow(/Só a Direção/);
		await expect(equipe.linkDoConvite(gestor, conviteId)).rejects.toThrow(/Só a Direção/);
		await expect(equipe.cancelarConvite(gestor, conviteId)).rejects.toThrow(/Só a Direção/);
	});

	it("reenviar gera link novo e o antigo para de funcionar; copiar devolve o link atual", async () => {
		const { conviteId, link } = await equipe.convidar(direcao, {
			nome: "Lívia Costa",
			email: "livia@g.com",
			perfil: "colaborador",
			areas: [],
			horasSemana: 40,
		});
		expect(await equipe.linkDoConvite(direcao, conviteId)).toBe(link);
		const novo = await equipe.reenviarConvite(direcao, conviteId);
		expect(novo.link).not.toBe(link);
		expect(enviados).toHaveLength(2);
		expect((await equipe.conviteDoToken(tokenDoLink(link))).situacao).toBe("invalido");
		expect(await equipe.linkDoConvite(direcao, conviteId)).toBe(novo.link);
	});

	it("convite cancelado ou expirado não cria conta", async () => {
		const a = await equipe.convidar(direcao, {
			nome: "A",
			email: "a@g.com",
			perfil: "colaborador",
			areas: [],
			horasSemana: 40,
		});
		await equipe.cancelarConvite(direcao, a.conviteId);
		expect((await equipe.conviteDoToken(tokenDoLink(a.link))).situacao).toBe("cancelado");
		await expect(equipe.aceitarConvite(tokenDoLink(a.link), { senha: SENHA })).rejects.toThrow(/não vale mais/);

		const b = await equipe.convidar(direcao, {
			nome: "B",
			email: "b@g.com",
			perfil: "colaborador",
			areas: [],
			horasSemana: 40,
		});
		await db.execute(`update convite set expira_em = now() - interval '1 minute' where id = '${b.conviteId}'`);
		expect((await equipe.conviteDoToken(tokenDoLink(b.link))).situacao).toBe("expirado");
		await expect(equipe.aceitarConvite(tokenDoLink(b.link), { senha: SENHA })).rejects.toThrow(/não vale mais/);
		const linhas = await equipe.listarAcessos(direcao);
		expect(linhas.find((l) => l.email === "b@g.com")?.situacao).toBe("Convite expirado");
	});

	it("recusa senha fraca e e-mail que já tem acesso", async () => {
		const { link } = await equipe.convidar(direcao, {
			nome: "C",
			email: "c@g.com",
			perfil: "colaborador",
			areas: [],
			horasSemana: 40,
		});
		await expect(equipe.aceitarConvite(tokenDoLink(link), { senha: "semnumero" })).rejects.toThrow(/letras e números/);
		expect((await equipe.conviteDoToken(tokenDoLink(link))).situacao).toBe("valido");
		await expect(
			equipe.convidar(direcao, { nome: "M", email: "marcos@g.com", perfil: "colaborador", areas: [], horasSemana: 40 }),
		).rejects.toThrow(/já tem acesso/);
	});
});

describe("perfil, áreas e Direção", () => {
	it("só a Direção muda perfil, e sempre sobra uma Direção", async () => {
		await expect(equipe.mudarPerfil(gestor, gestor.membroId, "direcao")).rejects.toThrow(/Só a Direção/);
		await expect(equipe.mudarPerfil(direcao, direcao.membroId, "gestor")).rejects.toThrow(/pelo menos uma/);
		await equipe.mudarPerfil(direcao, gestor.membroId, "direcao");
		await equipe.mudarPerfil(direcao, direcao.membroId, "gestor");
		const [d] = await db.select().from(membro).where(eq(membro.id, direcao.membroId));
		expect(d.perfil).toBe("gestor");
	});

	it("edita áreas e horas", async () => {
		await equipe.editarAreasEHoras(direcao, gestor.membroId, ["captacao", "trafego"], 20);
		const [g] = await db.select().from(membro).where(eq(membro.id, gestor.membroId));
		expect(g).toMatchObject({ areas: ["captacao", "trafego"], horasSemana: 20 });
	});
});

describe("desativar", () => {
	async function cenario() {
		const bruno = await criarConta({
			nome: "Bruno Lima",
			email: "bruno@g.com",
			senha: SENHA,
			perfil: "colaborador",
			areas: ["captacao"],
		});
		const carla = await criarConta({
			nome: "Carla Souza",
			email: "carla@g.com",
			senha: SENHA,
			perfil: "colaborador",
			areas: ["captacao"],
		});
		const [c] = await db.insert(cliente).values({ nome: "Educação Sul Brasil" }).returning();
		const [p] = await db
			.insert(projeto)
			.values({ clienteId: c.id, nome: "Volta às Aulas", gestorId: gestor.membroId })
			.returning();
		const [pt] = await db
			.insert(pauta)
			.values({ projetoId: p.id, titulo: "Lançamento", criadoPor: gestor.membroId })
			.returning();
		const novo = (status: typeof criativo.$inferInsert.status, tema: string) =>
			db
				.insert(criativo)
				.values({ pautaId: pt.id, tipo: "reels", tema, nome: tema, status, responsavelId: bruno.id })
				.returning()
				.then((r) => r[0]);
		const cr = {
			captacao: await novo("captacao", "Captação"),
			design: await novo("design", "Design"),
			entrega: await novo("entrega", "Entrega"),
			concluido: await novo("concluido", "Concluído"),
		};
		return { bruno, carla, cr };
	}

	it("derruba a sessão na hora, bloqueia novo login e devolve os criativos para a bandeja", async () => {
		const { bruno, cr } = await cenario();
		await entrar("bruno@g.com");
		expect(await db.$count(session, eq(session.userId, bruno.userId))).toBe(1);

		const { repassados } = await equipe.desativar(direcao, bruno.id, { tipo: "bandeja" });
		expect(repassados).toBe(3);
		expect(await db.$count(session, eq(session.userId, bruno.userId))).toBe(0);
		await expect(entrar("bruno@g.com")).rejects.toThrow();

		const estado = async (id: string) => (await db.select().from(criativo).where(eq(criativo.id, id)))[0];
		expect(await estado(cr.captacao.id)).toMatchObject({ status: "preparacao", responsavelId: null });
		expect(await estado(cr.design.id)).toMatchObject({ status: "organizacao", responsavelId: null });
		expect(await estado(cr.entrega.id)).toMatchObject({ status: "entrega", responsavelId: gestor.membroId });
		expect(await estado(cr.concluido.id)).toMatchObject({ responsavelId: bruno.id }); // concluído não muda
		const t = await db.select().from(criativoTransicao).where(eq(criativoTransicao.criativoId, cr.design.id));
		expect(t).toMatchObject([{ de: "design", para: "organizacao", tipo: "reatribuir", por: direcao.membroId }]);

		await equipe.reativar(direcao, bruno.id);
		expect((await entrar("bruno@g.com")).user.email).toBe("bruno@g.com");
		const [b] = await db.select().from(membro).where(eq(membro.id, bruno.id));
		expect(b).toMatchObject({ ativo: true, perfil: "colaborador", areas: ["captacao"] });
	});

	it("repassa para outra pessoa sem mudar o passo", async () => {
		const { bruno, carla, cr } = await cenario();
		await equipe.desativar(direcao, bruno.id, { tipo: "pessoa", membroId: carla.id });
		const [c] = await db.select().from(criativo).where(eq(criativo.id, cr.design.id));
		expect(c).toMatchObject({ status: "design", responsavelId: carla.id });
	});

	it("não desativa a si mesmo, nem quem não é Direção pode desativar", async () => {
		const { bruno } = await cenario();
		await expect(equipe.desativar(direcao, direcao.membroId, { tipo: "bandeja" })).rejects.toThrow(/próprio/);
		await expect(equipe.desativar(gestor, bruno.id, { tipo: "bandeja" })).rejects.toThrow(/Só a Direção/);
	});
});

describe("login", () => {
	it("cadastro público está desligado", async () => {
		await expect(
			auth.api.signUpEmail({ body: { name: "Intruso", email: "intruso@x.com", password: "senha12345" } }),
		).rejects.toThrow();
	});

	it("registra o último acesso", async () => {
		await entrar("marcos@g.com");
		const [g] = await db.select().from(membro).where(eq(membro.id, gestor.membroId));
		expect(g.ultimoAcessoEm).toBeInstanceOf(Date);
	});
});
