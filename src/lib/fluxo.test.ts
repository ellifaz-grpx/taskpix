import { describe, expect, it } from "vitest";
import {
	type Ator,
	aplicarAcao,
	areaDoRecebimento,
	type CriativoParaRegra,
	faseDaPauta,
	faseDo,
	HORAS_PADRAO,
	motivoParaNaoPermitir,
	movimentoDoPortal,
	nomeDoCriativo,
	ORDEM_PASSOS,
	PASSOS,
	proximoStatus,
	type StatusCriativo,
	type TIPOS_CRIATIVO,
} from "./fluxo";

const direcao: Ator = { membroId: "d", perfil: "direcao", areas: [] };
const gestor: Ator = { membroId: "g", perfil: "gestor", areas: ["planejamento"] };
const ursula: Ator = { membroId: "u", perfil: "colaborador", areas: ["criacao"] };
const carla: Ator = { membroId: "c", perfil: "colaborador", areas: ["captacao"] };

const criativo = (over: Partial<CriativoParaRegra> = {}): CriativoParaRegra => ({
	status: "redacao",
	responsavelId: "u",
	statusCliente: "ativo",
	statusPauta: "ativa",
	pautaLiberada: false,
	...over,
});

describe("passos e fases", () => {
	it("tem 13 passos em 4 fases, na ordem do domínio", () => {
		expect(ORDEM_PASSOS).toEqual([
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
		]);
	});

	it("depois de Agendamento fica concluído, e concluído não sai do lugar", () => {
		expect(proximoStatus("agendamento")).toBe("concluido");
		expect(proximoStatus("concluido")).toBe("concluido");
	});

	it("sair do último passo de uma fase entra no primeiro da próxima", () => {
		expect(proximoStatus("redacao")).toBe("preparacao");
		expect(proximoStatus("edicao")).toBe("organizacao");
		expect(proximoStatus("revisao")).toBe("aprovacao");
	});

	it("deriva a fase do status", () => {
		expect(faseDo("todo")).toBe("planejamento");
		expect(faseDo("decupagem")).toBe("captacao");
		expect(faseDo("revisao")).toBe("criacao");
		expect(faseDo("concluido")).toBe("entrega");
	});

	it("só Preparação e Organização são recebimento", () => {
		const recebimentos = ORDEM_PASSOS.filter((p) => areaDoRecebimento(p));
		expect(recebimentos).toEqual(["preparacao", "organizacao"]);
		expect(areaDoRecebimento("preparacao")).toBe("captacao");
		expect(areaDoRecebimento("organizacao")).toBe("criacao");
	});

	it("fase da pauta é a mais atrasada; sem criativos fica em Planejamento", () => {
		expect(faseDaPauta([])).toBe("planejamento");
		expect(faseDaPauta(["aprovacao", "decupagem", "concluido"])).toBe("captacao");
		expect(faseDaPauta(["concluido", "entrega"])).toBe("entrega");
	});
});

describe("puxar da bandeja", () => {
	it("quem é da área puxa e vira responsável; o criativo vai para o passo seguinte", () => {
		const c = criativo({ status: "organizacao", responsavelId: null });
		expect(motivoParaNaoPermitir(ursula, c, { tipo: "puxar" })).toBeNull();
		expect(aplicarAcao(ursula, c, { tipo: "puxar" })).toEqual({ para: "design", responsavelId: "u", tipo: "puxar" });
	});

	it("quem não é da área não puxa, nem gestor ou Direção (usam o atalho)", () => {
		const c = criativo({ status: "preparacao", responsavelId: null });
		expect(motivoParaNaoPermitir(ursula, c, { tipo: "puxar" })).toMatch(/área/);
		expect(motivoParaNaoPermitir(gestor, c, { tipo: "puxar" })).toMatch(/área/);
		expect(motivoParaNaoPermitir(direcao, c, { tipo: "puxar" })).toMatch(/área/);
		expect(motivoParaNaoPermitir(carla, c, { tipo: "puxar" })).toBeNull();
	});

	it("fora do recebimento não há o que puxar", () => {
		expect(motivoParaNaoPermitir(ursula, criativo({ status: "design" }), { tipo: "puxar" })).toMatch(/bandeja/);
	});
});

describe("avançar", () => {
	it("o responsável avança; outro colaborador não", () => {
		const c = criativo({ status: "design", responsavelId: "u" });
		expect(motivoParaNaoPermitir(ursula, c, { tipo: "avancar" })).toBeNull();
		expect(motivoParaNaoPermitir(carla, c, { tipo: "avancar" })).toMatch(/responsável/);
		expect(motivoParaNaoPermitir(gestor, c, { tipo: "avancar" })).toBeNull();
	});

	it("num passo de recebimento é preciso puxar antes", () => {
		const c = criativo({ status: "organizacao", responsavelId: null });
		expect(motivoParaNaoPermitir(direcao, c, { tipo: "avancar" })).toMatch(/Puxe/);
	});

	it("ao entrar num recebimento o responsável é limpo (vai para a bandeja)", () => {
		const c = criativo({ status: "redacao", responsavelId: "g" });
		expect(aplicarAcao(gestor, c, { tipo: "avancar" })).toEqual({
			para: "preparacao",
			responsavelId: null,
			tipo: "avancar",
		});
	});

	it("ninguém avança a partir da Aprovação: só o cliente ou o atalho", () => {
		const c = criativo({ status: "aprovacao", responsavelId: "u" });
		for (const ator of [direcao, gestor, ursula]) {
			expect(motivoParaNaoPermitir(ator, c, { tipo: "avancar" })).toMatch(/cliente/);
		}
		expect(motivoParaNaoPermitir(gestor, c, { tipo: "atalho", para: "entrega" })).toBeNull();
		expect(motivoParaNaoPermitir(ursula, c, { tipo: "atalho", para: "entrega" })).toBeNull(); // é a responsável
		expect(motivoParaNaoPermitir(carla, c, { tipo: "atalho", para: "entrega" })).toMatch(/responsável/);
	});
});

describe("atalho", () => {
	it("colaborador só usa nos seus criativos", () => {
		expect(
			motivoParaNaoPermitir(ursula, criativo({ responsavelId: "u" }), { tipo: "atalho", para: "design" }),
		).toBeNull();
		expect(motivoParaNaoPermitir(carla, criativo({ responsavelId: "u" }), { tipo: "atalho", para: "design" })).toMatch(
			/responsável/,
		);
	});

	it("não aceita ir para o mesmo passo", () => {
		expect(motivoParaNaoPermitir(gestor, criativo({ status: "design" }), { tipo: "atalho", para: "design" })).toMatch(
			/já está/,
		);
	});

	it("atalho para um recebimento devolve à bandeja", () => {
		expect(aplicarAcao(gestor, criativo({ status: "revisao" }), { tipo: "atalho", para: "organizacao" })).toEqual({
			para: "organizacao",
			responsavelId: null,
			tipo: "atalho",
		});
	});
});

describe("status do cliente", () => {
	it("arquivado: nada se move", () => {
		const c = criativo({ statusCliente: "arquivado" });
		expect(motivoParaNaoPermitir(direcao, c, { tipo: "avancar" })).toMatch(/arquivado/);
	});

	it("bloqueado: avança na produção, mas não envia ao portal, não agenda e não publica", () => {
		const base = { statusCliente: "bloqueado" as const, responsavelId: "u" };
		expect(motivoParaNaoPermitir(ursula, criativo({ ...base, status: "design" }), { tipo: "avancar" })).toBeNull();
		expect(motivoParaNaoPermitir(ursula, criativo({ ...base, status: "revisao" }), { tipo: "avancar" })).toMatch(
			/bloqueado/,
		);
		expect(motivoParaNaoPermitir(direcao, criativo({ ...base, status: "entrega" }), { tipo: "avancar" })).toMatch(
			/bloqueado/,
		);
		expect(
			motivoParaNaoPermitir(direcao, criativo({ ...base, status: "agendamento" }), {
				tipo: "atalho",
				para: "concluido",
			}),
		).toMatch(/bloqueado/);
	});

	it("pauta aguardando a Direção: nada se move, nem por gestor ou Direção", () => {
		const c = criativo({
			statusCliente: "inadimplente",
			statusPauta: "aguardando_direcao",
			status: "redacao",
			responsavelId: "u",
		});
		expect(motivoParaNaoPermitir(ursula, c, { tipo: "avancar" })).toMatch(/ok da Direção/);
		expect(motivoParaNaoPermitir(direcao, c, { tipo: "atalho", para: "design" })).toMatch(/ok da Direção/);
		expect(motivoParaNaoPermitir(carla, { ...c, status: "preparacao" }, { tipo: "puxar" })).toMatch(/ok da Direção/);
	});

	it("inadimplente: enviar ao portal exige a pauta liberada", () => {
		const c = criativo({ statusCliente: "inadimplente", status: "revisao", responsavelId: "u" });
		expect(motivoParaNaoPermitir(ursula, c, { tipo: "avancar" })).toMatch(/Direção/);
		expect(motivoParaNaoPermitir(ursula, { ...c, pautaLiberada: true }, { tipo: "avancar" })).toBeNull();
		expect(
			motivoParaNaoPermitir(ursula, criativo({ statusCliente: "inadimplente", status: "design" }), { tipo: "avancar" }),
		).toBeNull();
	});
});

describe("portal", () => {
	it("ajuste volta para Revisão; aprovação vai para Entrega", () => {
		expect(movimentoDoPortal("ajuste")).toEqual({ para: "revisao", tipo: "ajuste_cliente" });
		expect(movimentoDoPortal("aprovado")).toEqual({ para: "entrega", tipo: "aprovado_cliente" });
	});
});

describe("um Reels percorre os 13 passos", () => {
	it("com duas áreas puxando da bandeja", () => {
		let c = criativo({ status: "todo", responsavelId: "g" });
		const passar = (ator: Ator, acao: Parameters<typeof aplicarAcao>[2]) => {
			expect(motivoParaNaoPermitir(ator, c, acao)).toBeNull();
			const m = aplicarAcao(ator, c, acao);
			c = { ...c, status: m.para, responsavelId: m.responsavelId };
		};
		const visitados: StatusCriativo[] = [c.status];
		const seguir = (ator: Ator, acao: Parameters<typeof aplicarAcao>[2]) => {
			passar(ator, acao);
			visitados.push(c.status);
		};
		seguir(gestor, { tipo: "avancar" }); // redacao
		seguir(gestor, { tipo: "avancar" }); // preparacao (bandeja)
		seguir(carla, { tipo: "puxar" }); // captacao
		seguir(carla, { tipo: "avancar" }); // decupagem
		seguir(carla, { tipo: "avancar" }); // edicao
		seguir(carla, { tipo: "avancar" }); // organizacao (bandeja)
		seguir(ursula, { tipo: "puxar" }); // design
		seguir(ursula, { tipo: "avancar" }); // producao
		seguir(ursula, { tipo: "avancar" }); // revisao
		seguir(ursula, { tipo: "avancar" }); // aprovacao
		const portal = movimentoDoPortal("aprovado");
		c = { ...c, status: portal.para };
		visitados.push(c.status); // entrega
		seguir(ursula, { tipo: "avancar" }); // agendamento
		seguir(ursula, { tipo: "avancar" }); // concluido
		expect(visitados).toEqual([...ORDEM_PASSOS, "concluido"]);
	});
});

describe("horas e nomes", () => {
	it("os totais de HORAS_PADRAO batem com o domínio", () => {
		const total = (tipo: (typeof TIPOS_CRIATIVO)[number]) =>
			Object.values(HORAS_PADRAO).reduce((s, porTipo) => s + (porTipo?.[tipo] ?? 0), 0);
		expect(total("reels")).toBe(9);
		expect(total("post")).toBe(4.5);
		expect(total("carrossel")).toBe(7.25);
		expect(total("stories")).toBe(2.75);
		expect(total("anuncio")).toBe(6);
	});

	it("passos que não contam horas não têm horas padrão", () => {
		for (const [passo, def] of Object.entries(PASSOS)) {
			expect(passo in HORAS_PADRAO).toBe(def.contaHoras);
		}
	});

	it("monta o nome Tipo + Tema", () => {
		expect(nomeDoCriativo("reels", "Natal")).toBe("Reels de Natal");
		expect(nomeDoCriativo("post", "Venda · Fim de ano")).toBe("Post de Venda · Fim de ano");
		expect(nomeDoCriativo("carrossel", "da Linha Aurora")).toBe("Carrossel da Linha Aurora");
		expect(nomeDoCriativo("stories", "  ")).toBe("Stories");
	});
});

describe("kanban e telas do criativo", () => {
	it("arrastar para o passo seguinte avança; na bandeja, puxa", async () => {
		const { acaoDoArraste } = await import("./fluxo");
		expect(acaoDoArraste("design", "producao")).toEqual({ tipo: "avancar" });
		expect(acaoDoArraste("organizacao", "design")).toEqual({ tipo: "puxar" });
		expect(acaoDoArraste("design", "revisao")).toEqual({ tipo: "atalho", para: "revisao" });
		expect(acaoDoArraste("design", "design")).toBeNull();
	});

	it("primeiro passo de cada fase e abas por formato", async () => {
		const { primeiroPassoDaFase, abasDoTipo, passosDaFase } = await import("./fluxo");
		expect(primeiroPassoDaFase("captacao")).toBe("preparacao");
		expect(primeiroPassoDaFase("entrega")).toBe("aprovacao");
		expect(passosDaFase("criacao")).toEqual(["organizacao", "design", "producao", "revisao"]);
		expect(abasDoTipo("reels").roteiro).toBe("Roteiro");
		expect(abasDoTipo("carrossel").roteiro).toBe("Copy das telas");
		expect(abasDoTipo("post").edicao).toBe("Design");
	});
});
