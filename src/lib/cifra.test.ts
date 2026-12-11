import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { cifrar, decifrar, gerarToken, hashDoToken } from "./cifra";

beforeAll(() => {
	process.env.ACESSOS_CHAVE = randomBytes(32).toString("base64");
});

describe("cifra", () => {
	it("cifra e decifra, com IV diferente a cada vez", () => {
		const a = cifrar("senha do Instagram");
		expect(a).not.toBe(cifrar("senha do Instagram"));
		expect(decifrar(a)).toBe("senha do Instagram");
	});

	it("recusa dado adulterado", () => {
		const a = Buffer.from(cifrar("x"), "base64url");
		a[a.length - 1] ^= 1;
		expect(() => decifrar(a.toString("base64url"))).toThrow();
	});

	it("tokens longos e hash estável", () => {
		const t = gerarToken();
		expect(t.length).toBeGreaterThanOrEqual(43);
		expect(hashDoToken(t)).toBe(hashDoToken(t));
		expect(hashDoToken(t)).not.toBe(t);
	});
});
