import { describe, expect, it } from "vitest";
import {
	type CriativoParaSaude,
	calcularSaude,
	indicadores,
	type PautaParaSaude,
	saudeDoCliente,
	somarIndicadores,
} from "./saude";

const hoje = "2026-12-10";
const P = (prazo: string | null, status: PautaParaSaude["status"] = "ativa", concluidaNoDia: string | null = null) => ({
	prazo,
	status,
	concluidaNoDia,
});
const C = (o: Partial<CriativoParaSaude> = {}): CriativoParaSaude => ({
	prazo: null,
	status: "edicao",
	ajustePendente: false,
	enviadoAoPortal: false,
	teveAjuste: false,
	...o,
});

describe("indicadores", () => {
	it("pontualidade conta só pautas entregues", () => {
		const i = indicadores(
			[
				P("2026-12-01", "concluida", "2026-12-01"),
				P("2026-12-01", "concluida", "2026-12-04"),
				P("2026-12-01", "concluida", "2026-11-30"),
				P("2026-12-01"),
			],
			[],
		);
		expect(i.pontualidade).toBe(67);
		expect(i.atrasoMedio).toBe(3);
	});
	it("refação = com ajuste ÷ enviados ao portal", () => {
		const i = indicadores(
			[],
			[C({ enviadoAoPortal: true, teveAjuste: true }), C({ enviadoAoPortal: true }), C(), C({ enviadoAoPortal: true })],
		);
		expect(i.refacao).toBe(33);
	});
	it("sem dados fica null", () => {
		const i = indicadores([], []);
		expect([i.pontualidade, i.refacao, i.atrasoMedio]).toEqual([null, null, null]);
	});
	it("soma de projetos é ponderada", () => {
		const a = indicadores([P("2026-12-01", "concluida", "2026-12-01")], []);
		const b = indicadores(
			[
				P("2026-12-01", "concluida", "2026-12-02"),
				P("2026-12-01", "concluida", "2026-12-02"),
				P("2026-12-01", "concluida", "2026-12-01"),
			],
			[],
		);
		expect(somarIndicadores([a, b]).pontualidade).toBe(50);
	});
});

describe("calcularSaude", () => {
	it("no prazo com a frase da entrega", () => {
		const s = calcularSaude({ hoje, prazoProjeto: "2026-12-22", pautas: [P("2026-12-20")], criativos: [] });
		expect(s.saude).toBe("no_prazo");
		expect(s.motivo).toBe("Nada atrasado e entrega em 12 dias.");
	});
	it("atenção com pauta atrasada", () => {
		const s = calcularSaude({
			hoje,
			prazoProjeto: "2026-12-22",
			pautas: [P("2026-12-08"), P("2026-12-09"), P("2026-12-30")],
			criativos: [],
		});
		expect(s.saude).toBe("atencao");
		expect(s.motivo).toBe("2 pautas atrasadas e entrega em 12 dias.");
	});
	it("atenção com pontualidade entre 70% e a meta", () => {
		const entregues = [
			...Array.from({ length: 8 }, () => P("2026-12-01", "concluida", "2026-12-01")),
			...Array.from({ length: 2 }, () => P("2026-12-01", "concluida", "2026-12-03")),
		];
		const s = calcularSaude({ hoje, prazoProjeto: null, pautas: [...entregues, P("2026-12-20")], criativos: [] });
		expect(s.saude).toBe("atencao");
		expect(s.pontualidade).toBe(80);
	});
	it("em risco: atrasada e ajuste pendente", () => {
		const s = calcularSaude({
			hoje,
			prazoProjeto: null,
			pautas: [P("2026-12-09")],
			criativos: [C({ ajustePendente: true, status: "revisao" })],
		});
		expect(s.saude).toBe("em_risco");
		expect(s.motivo).toBe("1 pauta atrasada com ajuste do cliente pendente.");
	});
	it("ajuste pendente sem atraso não é risco", () => {
		const s = calcularSaude({
			hoje,
			prazoProjeto: null,
			pautas: [P("2026-12-20")],
			criativos: [C({ ajustePendente: true })],
		});
		expect(s.saude).toBe("no_prazo");
	});
	it("em risco: pontualidade abaixo de 70%", () => {
		const s = calcularSaude({
			hoje,
			prazoProjeto: null,
			pautas: [P("2026-12-01", "concluida", "2026-12-05"), P("2026-12-01", "concluida", "2026-12-01"), P("2026-12-20")],
			criativos: [],
		});
		expect(s.saude).toBe("em_risco");
		expect(s.motivo).toBe("Pontualidade de 50%.");
	});
	it("em risco: criativo atrasado há mais de 3 dias (3 ainda não)", () => {
		const base = { hoje, prazoProjeto: null, pautas: [P("2026-12-20")] };
		expect(calcularSaude({ ...base, criativos: [C({ prazo: "2026-12-07" })] }).saude).toBe("no_prazo");
		const s = calcularSaude({ ...base, criativos: [C({ prazo: "2026-12-06" })] });
		expect(s.saude).toBe("em_risco");
		expect(s.motivo).toBe("Criativo atrasado há 4 dias.");
	});
	it("criativo concluído não conta atraso", () => {
		const s = calcularSaude({
			hoje,
			prazoProjeto: null,
			pautas: [P("2026-12-20")],
			criativos: [C({ prazo: "2026-11-01", status: "concluido" })],
		});
		expect(s.saude).toBe("no_prazo");
	});
	it("concluído quando todas as pautas foram entregues", () => {
		const s = calcularSaude({
			hoje,
			prazoProjeto: "2026-12-01",
			pautas: [P("2026-12-01", "concluida", "2026-12-01")],
			criativos: [],
		});
		expect(s.saude).toBe("concluido");
	});
	it("sem pautas fica no prazo", () => {
		expect(calcularSaude({ hoje, prazoProjeto: null, pautas: [], criativos: [] }).motivo).toBe("Nenhuma pauta ainda.");
	});
});

describe("saudeDoCliente", () => {
	it("pega a pior entre os ativos", () => {
		expect(saudeDoCliente(["no_prazo", "atencao", "concluido"])).toBe("atencao");
		expect(saudeDoCliente(["concluido"])).toBeNull();
		expect(saudeDoCliente([])).toBeNull();
	});
});
