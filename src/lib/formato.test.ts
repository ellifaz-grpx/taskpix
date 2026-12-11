import { describe, expect, it } from "vitest";
import { dataCompleta, dataCurta, diasAte, expiraEm, quandoPassado, reais, saudacao } from "./formato";

describe("formatos pt-BR", () => {
	// 10/12/2026 23:30 em São Paulo = 11/12 02:30 UTC
	const noite = new Date("2026-12-11T02:30:00Z");

	it("datas no fuso de São Paulo", () => {
		expect(dataCurta(noite)).toBe("10 dez");
		expect(dataCompleta(noite)).toBe("10/12/2026");
	});

	it("moeda sem centavos", () => {
		expect(reais(4800)).toBe("R$ 4.800");
	});

	it("saudação pela hora local", () => {
		expect(saudacao(noite)).toBe("Boa noite");
		expect(saudacao(new Date("2026-12-10T12:00:00Z"))).toBe("Bom dia");
		expect(saudacao(new Date("2026-12-10T18:00:00Z"))).toBe("Boa tarde");
	});

	it("datas relativas no fuso de São Paulo", () => {
		const agora = new Date("2026-12-10T12:00:00Z"); // 9h em SP
		expect(diasAte(new Date("2026-12-11T02:30:00Z"), agora)).toBe(0); // 23h30 do mesmo dia em SP
		expect(quandoPassado(new Date("2026-12-10T12:12:00Z"), agora)).toBe("hoje, 9:12");
		expect(quandoPassado(new Date("2026-12-09T20:00:00Z"), agora)).toBe("ontem");
		expect(quandoPassado(new Date("2026-12-07T20:00:00Z"), agora)).toBe("há 3 dias");
		expect(expiraEm(new Date("2026-12-17T12:00:00Z"), agora)).toBe("Expira em 7 dias");
		expect(expiraEm(new Date("2026-12-11T12:00:00Z"), agora)).toBe("Expira amanhã");
	});
});
