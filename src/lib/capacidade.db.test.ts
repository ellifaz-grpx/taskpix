import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { criativo, criativoTransicao, membro, notificacao } from "@/db/schema";
import { horasDoTrecho, semanaAtual, trecho } from "@/lib/capacidade-comum";
import { type Ator, HORAS_PADRAO } from "@/lib/fluxo";
import { limparBanco } from "@/testes/banco";

vi.mock("@/lib/fila", () => ({ enfileirarEmail: async () => {} }));

const { criarConta } = await import("@/lib/contas");
const clientes = await import("@/lib/clientes");
const projetos = await import("@/lib/projetos");
const criativos = await import("@/lib/criativos");
const cap = await import("@/lib/capacidade");

const SENHA = "senha1234";
type Pessoa = Ator & { nome: string };
const ator = (m: typeof membro.$inferSelect): Pessoa => ({
	membroId: m.id,
	perfil: m.perfil,
	areas: m.areas,
	nome: m.apelido || m.nome,
});

let gestor: Pessoa;
let ursula: Pessoa;
let lia: Pessoa;
let carla: Pessoa;

beforeEach(async () => {
	await limparBanco();
	await criarConta({ nome: "Débora", email: "d@g.com", senha: SENHA, perfil: "direcao" });
	gestor = ator(
		await criarConta({ nome: "Marcos", email: "m@g.com", senha: SENHA, perfil: "gestor", areas: ["planejamento"] }),
	);
	ursula = ator(
		await criarConta({ nome: "Ursula", email: "u@g.com", senha: SENHA, perfil: "colaborador", areas: ["criacao"] }),
	);
	lia = ator(
		await criarConta({ nome: "Lia", email: "l@g.com", senha: SENHA, perfil: "colaborador", areas: ["criacao"] }),
	);
	carla = ator(
		await criarConta({ nome: "Carla", email: "c@g.com", senha: SENHA, perfil: "colaborador", areas: ["captacao"] }),
	);
});

async function pauta() {
	const clienteId = (await clientes.salvarCliente(gestor, null, { nome: "Educação Sul Brasil" })).id;
	const projetoId = (await projetos.salvarProjeto(gestor, null, { clienteId, nome: "Redes" })).id;
	return (await projetos.criarPauta(gestor, projetoId, { titulo: "Dezembro" })).id;
}
async function criativoCom(
	pautaId: string,
	tipo: "post" | "reels" | "carrossel",
	status: string,
	responsavelId: string | null,
	prazo: string | null,
) {
	const { id } = await criativos.criarCriativo(gestor, pautaId, { tipo, tema: `${status} ${prazo}` });
	await db
		.update(criativo)
		.set({ status: status as never, responsavelId, prazo })
		.where(eq(criativo.id, id));
	return id;
}

describe("trecho de cada pessoa", () => {
	it("vai do passo atual até a próxima bandeja ou o portal", () => {
		expect(trecho("todo")).toEqual(["todo", "redacao"]);
		expect(trecho("captacao")).toEqual(["captacao", "decupagem", "edicao"]);
		expect(trecho("preparacao")).toEqual(["preparacao", "captacao", "decupagem", "edicao"]);
		expect(trecho("design")).toEqual(["design", "producao", "revisao"]);
		expect(trecho("revisao")).toEqual(["revisao"]);
		expect(trecho("aprovacao")).toEqual(["aprovacao", "entrega", "agendamento"]); // depois do cliente, volta para a mesma pessoa
		expect(trecho("entrega")).toEqual(["entrega", "agendamento"]);
		expect(trecho("concluido")).toEqual([]);
	});

	it("soma as horas estimadas do trecho, por fase", () => {
		expect(horasDoTrecho("design", "post", HORAS_PADRAO)).toEqual({
			porFase: { planejamento: 0, captacao: 0, criacao: 2.25, entrega: 0 },
			total: 2.25,
		});
		expect(horasDoTrecho("preparacao", "reels", HORAS_PADRAO).total).toBe(6);
		expect(horasDoTrecho("aprovacao", "reels", HORAS_PADRAO).total).toBe(0.5);
	});

	it("no fim de semana, a semana planejada é a próxima", () => {
		expect(semanaAtual("2026-12-12")).toBe("2026-12-14"); // sábado
		expect(semanaAtual("2026-12-13")).toBe("2026-12-14"); // domingo
		expect(semanaAtual("2026-12-16")).toBe("2026-12-14"); // quarta
	});
});

describe("carga da semana", () => {
	const quarta = new Date("2026-12-16T12:00:00-03:00");

	it("soma prazo na semana, atrasados e sem prazo; próxima semana só o que vence nela", async () => {
		const p = await pauta();
		await criativoCom(p, "post", "design", ursula.membroId, "2026-12-18"); // 2,25h
		await criativoCom(p, "carrossel", "design", ursula.membroId, "2026-12-10"); // atrasado: 4,5h
		await criativoCom(p, "post", "revisao", ursula.membroId, null); // sem prazo: 0,25h
		await criativoCom(p, "reels", "design", ursula.membroId, "2026-12-22"); // semana que vem: 1,5h
		await criativoCom(p, "post", "aprovacao", ursula.membroId, "2026-12-17"); // com o cliente; depois, entrega e agendamento: 0,5h
		await db.update(membro).set({ horasSemana: 20 }).where(eq(membro.id, ursula.membroId));

		const c = await cap.cargaDaEquipe(null, quarta);
		expect(c.inicio).toBe("2026-12-14");
		const u = c.pessoas.find((x) => x.id === ursula.membroId);
		expect(u?.horas).toBe(7.5);
		expect(u?.fases.criacao).toBe(7);
		expect(u?.fases.entrega).toBe(0.5);
		expect(u?.pct).toBe(38);
		expect(u?.selo).toBe("folga");
		expect(u?.naPauta).toBe(5);
		expect(u?.atrasados).toBe(1);
		expect(u?.proximaEntrega).toBe("2026-12-17");
		// Atrasado cai hoje; o de sexta se espalha de quarta a sexta; o sem prazo também.
		expect(u?.dias.map((h) => Math.round(h * 100) / 100)).toEqual([0, 0, 5.58, 1.08, 0.83]);
		// Direção sem nada não aparece.
		expect(c.pessoas.some((x) => x.perfil === "direcao")).toBe(false);

		const prox = await cap.cargaDaEquipe("2026-12-21", quarta);
		expect(prox.pessoas.find((x) => x.id === ursula.membroId)?.horas).toBe(1.5);
	});

	it("acima de 100% fica sobrecarregado", async () => {
		const p = await pauta();
		await db.update(membro).set({ horasSemana: 4 }).where(eq(membro.id, carla.membroId));
		await criativoCom(p, "reels", "captacao", carla.membroId, "2026-12-17"); // 6h de 4h
		const c = await cap.cargaDaEquipe(null, quarta);
		const x = c.pessoas.find((y) => y.id === carla.membroId);
		expect(x?.pct).toBe(150);
		expect(x?.selo).toBe("sobrecarga");
	});
});

describe("bandejas", () => {
	it("sugere quem da área tem menos carga e atribui direto da bandeja", async () => {
		const p = await pauta();
		await criativoCom(p, "carrossel", "design", ursula.membroId, null); // Ursula com 4,5h
		const id = await criativoCom(p, "post", "organizacao", null, "2026-12-18");
		const c = await cap.cargaDaEquipe(null, new Date("2026-12-16T12:00:00-03:00"));
		const [b] = await cap.bandejasComSugestao(c);
		expect(b).toMatchObject({ id, area: "criacao", passo: "Organização", horas: 2.25, sugestaoId: lia.membroId });

		await expect(criativos.atribuirDaBandeja(ursula, id, lia.membroId)).rejects.toThrow();
		await criativos.atribuirDaBandeja(gestor, id, lia.membroId);
		const [x] = await db.select().from(criativo).where(eq(criativo.id, id));
		expect(x).toMatchObject({ status: "design", responsavelId: lia.membroId });
		const ts = await db.select().from(criativoTransicao).where(eq(criativoTransicao.criativoId, id));
		expect(ts.at(-1)).toMatchObject({ de: "organizacao", para: "design", tipo: "reatribuir", por: gestor.membroId });
		const [n] = await db.select().from(notificacao).where(eq(notificacao.membroId, lia.membroId));
		expect(n?.evento).toBe("criativo_atribuido");
		await expect(criativos.atribuirDaBandeja(gestor, id, ursula.membroId)).rejects.toThrow("já saiu da bandeja");
	});
});
