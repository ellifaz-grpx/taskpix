import { describe, expect, it } from "vitest";
import { PERMISSOES, pode, podeUsarAtalho, podeVerAcessos } from "./permissoes";

describe("tabela de permissões", () => {
	const soDirecao = [
		"cliente.mudar_status",
		"contrato.ver_editar",
		"equipe.gerenciar",
		"configuracoes.editar",
		"pauta.liberar",
		"lixeira.apagar_antes",
		"cliente.excluir",
	] as const;

	it.each(soDirecao)("%s é só da Direção", (p) => {
		expect(pode("direcao", p)).toBe(true);
		expect(pode("gestor", p)).toBe(false);
		expect(pode("colaborador", p)).toBe(false);
	});

	it.each(["cadastro.criar", "criativo.atribuir"] as const)("%s é de Direção e Gestor", (p) => {
		expect(pode("direcao", p)).toBe(true);
		expect(pode("gestor", p)).toBe(true);
		expect(pode("colaborador", p)).toBe(false);
	});

	it("todos produzem, puxam e avançam", () => {
		expect(pode("colaborador", "criativo.produzir")).toBe(true);
	});

	it("cobre todas as linhas sem contexto da tabela do domínio", () => {
		expect(PERMISSOES).toHaveLength(10);
	});

	it("atalho: colaborador só nos seus", () => {
		expect(podeUsarAtalho({ perfil: "gestor", membroId: "g" }, "outro")).toBe(true);
		expect(podeUsarAtalho({ perfil: "colaborador", membroId: "u" }, "u")).toBe(true);
		expect(podeUsarAtalho({ perfil: "colaborador", membroId: "u" }, "outro")).toBe(false);
		expect(podeUsarAtalho({ perfil: "colaborador", membroId: "u" }, null)).toBe(false);
	});

	it("senhas: colaborador só se for membro do projeto", () => {
		expect(podeVerAcessos("gestor", false)).toBe(true);
		expect(podeVerAcessos("colaborador", false)).toBe(false);
		expect(podeVerAcessos("colaborador", true)).toBe(true);
	});
});
