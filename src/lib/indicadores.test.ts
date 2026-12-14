import { describe, expect, it } from "vitest";
import {
	type CriativoBase,
	inicioDoMes,
	motivos,
	participantes,
	periodos,
	resumir,
	seisMeses,
	seloDe,
	type Transicao,
	tempoPorFase,
} from "@/lib/indicadores-comum";

const em = (d: string, h = 12) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00-03:00`);
const T = (para: Transicao["para"], tipo: string, quando: Date, por: string | null = "ana"): Transicao => ({
	para,
	tipo,
	por,
	em: quando,
});
const dez = { inicio: "2026-12-01", fim: "2027-01-01" };

/** Cria → produção → envia no dia `envio` → (ajuste) → aprovado. */
function criativo(
	id: string,
	prazo: string | null,
	envio: string,
	opts: { ajuste?: boolean; resposta?: string } = {},
): CriativoBase {
	const ts: Transicao[] = [T("todo", "criar", em("2026-11-25")), T("design", "puxar", em("2026-11-27"), "bia")];
	ts.push(T("aprovacao", "avancar", em(envio, 10), "bia"));
	const resposta = opts.resposta ?? envio;
	if (opts.ajuste) {
		ts.push(T("revisao", "ajuste_cliente", em(resposta, 22), null));
		ts.push(T("aprovacao", "avancar", em(resposta, 23), "bia"));
	}
	ts.push(T("entrega", "aprovado_cliente", em(resposta, 23), null));
	return { id, clienteId: "c1", prazo, responsavelId: null, transicoes: ts.sort((a, b) => +a.em - +b.em) };
}

describe("resumo do período", () => {
	it("pontualidade, atraso, refação, aprovados de primeira e tempo de aprovação", () => {
		const cs = [
			criativo("a", "2026-12-05", "2026-12-04"),
			criativo("b", "2026-12-05", "2026-12-08", { ajuste: true }),
			criativo("c", null, "2026-12-10"),
			criativo("d", "2026-12-10", "2026-12-14", { ajuste: true, resposta: "2026-12-16" }),
			criativo("fora", "2026-11-20", "2026-11-28"),
		];
		const r = resumir(cs, dez);
		expect(r.entregues).toBe(4);
		expect(r.noPrazo).toBe(2);
		expect(r.pontualidade).toBe(50);
		expect(r.atrasoMedio).toBe(3.5); // 3 e 4 dias
		expect(r.enviados).toBe(4);
		expect(r.refacao).toBe(50);
		expect(r.aprovadosPrimeira).toBe(50);
		// a, c: 13h; b: 12h + 0h; d: 2 dias e 12h + 0h → (13+13+12+0+60+0)/6 h
		expect(r.tempoAprovacao).toBe(Math.round(((13 + 13 + 12 + 0 + 60 + 0) / 6 / 24) * 10) / 10);
	});

	it("sem dados devolve vazio, não zero", () => {
		const r = resumir([], dez);
		expect([r.pontualidade, r.refacao, r.atrasoMedio, r.aprovadosPrimeira, r.tempoAprovacao]).toEqual([
			null,
			null,
			null,
			null,
			null,
		]);
	});

	it("quem participou: quem moveu passos e o responsável", () => {
		const c = { ...criativo("a", null, "2026-12-04"), responsavelId: "caio" };
		expect([...participantes(c)].sort()).toEqual(["ana", "bia", "caio"]);
	});

	it("tempo por fase e gargalo", () => {
		const f = tempoPorFase([criativo("d", null, "2026-12-14", { resposta: "2026-12-17" })], dez);
		const aprov = f.find((x) => x.id === "aprovacao");
		expect(aprov?.dias).toBe(3.5);
		// Design de 27/11 até o envio em 14/12: a criação é o gargalo.
		expect(f.find((x) => x.gargalo)?.id).toBe("criacao");
		expect(f.filter((x) => x.gargalo)).toHaveLength(1);
	});

	it("motivos em % e 'Sem motivo'", () => {
		const d = (motivo: string | null) => ({ decisao: "ajuste" as const, motivo, em: em("2026-12-03") });
		const m = motivos([d("Texto"), d("Texto"), d(null), { ...d("Cores"), decisao: "aprovado" as const }], dez);
		expect(m).toEqual([
			{ nome: "Texto", n: 2, pct: 67 },
			{ nome: "Sem motivo", n: 1, pct: 33 },
		]);
	});
});

describe("períodos e selos", () => {
	it("meses e comparação", () => {
		expect(inicioDoMes("2026-12-14", 1)).toBe("2027-01-01");
		expect(inicioDoMes("2026-01-31", -1)).toBe("2025-12-01");
		const m = periodos("mes", "2026-12-14");
		expect(m.atual).toEqual(dez);
		expect(m.anterior).toEqual({ inicio: "2026-11-01", fim: "2026-12-01" });
		expect(m.titulo).toBe("Dezembro 2026 · comparado com novembro");
		const t = periodos("3m", "2026-12-14");
		expect(t.atual.inicio).toBe("2026-10-01");
		expect(t.titulo).toBe("Outubro a dezembro 2026 · comparado com julho a setembro");
		const a = periodos("ano", "2026-03-02");
		expect(a.atual).toEqual({ inicio: "2026-01-01", fim: "2026-04-01" });
		expect(a.anterior).toEqual({ inicio: "2025-01-01", fim: "2025-04-01" });
		expect(seisMeses("2027-01-01").map((p) => p.inicio)).toEqual([
			"2026-07-01",
			"2026-08-01",
			"2026-09-01",
			"2026-10-01",
			"2026-11-01",
			"2026-12-01",
		]);
	});

	it("selos", () => {
		expect(seloDe(84, 90, "pct_maior")).toBe("perto");
		expect(seloDe(75, 90, "pct_maior")).toBe("fora");
		expect(seloDe(15, 10, "pct_menor")).toBe("perto");
		expect(seloDe(1.4, 1, "dias")).toBe("perto");
		expect(seloDe(2.8, 2, "dias")).toBe("fora");
		expect(seloDe(64, 60, "qtd")).toBe("ok");
		expect(seloDe(null, 60, "qtd")).toBeNull();
	});
});
