/**
 * Tabela de permissões de docs/01-dominio.md → "Equipe, perfis e acessos".
 * Funções puras: o servidor usa `exigir()` (src/lib/sessao.ts) para aplicar.
 */
import type { Perfil } from "./fluxo";

export const PERFIS = ["direcao", "gestor", "colaborador"] as const satisfies readonly Perfil[];

export const ROTULO_PERFIL: Record<Perfil, string> = {
	direcao: "Direção",
	gestor: "Gestor",
	colaborador: "Colaborador",
};

/**
 * Permissões que dependem só do perfil. As que dependem do contexto
 * (atalho "só nos seus", senhas "só se for membro do projeto") estão nas funções abaixo.
 */
const POR_PERFIL = {
	"cliente.mudar_status": ["direcao"],
	"contrato.ver_editar": ["direcao"],
	"equipe.gerenciar": ["direcao"],
	"configuracoes.editar": ["direcao"],
	"pauta.liberar": ["direcao"],
	"lixeira.apagar_antes": ["direcao"],
	"cliente.excluir": ["direcao"],
	"cadastro.criar": ["direcao", "gestor"],
	"criativo.atribuir": ["direcao", "gestor"],
	"criativo.produzir": ["direcao", "gestor", "colaborador"],
} as const satisfies Record<string, readonly Perfil[]>;

export type Permissao = keyof typeof POR_PERFIL;

export const PERMISSOES = Object.keys(POR_PERFIL) as Permissao[];

export function pode(perfil: Perfil, permissao: Permissao): boolean {
	return (POR_PERFIL[permissao] as readonly Perfil[]).includes(perfil);
}

/** Atalho de etapa: Direção e Gestor sempre; Colaborador só nos criativos de que é responsável. */
export function podeUsarAtalho(ator: { perfil: Perfil; membroId: string }, responsavelId: string | null): boolean {
	return ator.perfil !== "colaborador" || responsavelId === ator.membroId;
}

/** Senhas e acessos do projeto: Direção e Gestor sempre; Colaborador só se for membro do projeto. */
export function podeVerAcessos(perfil: Perfil, ehMembroDoProjeto: boolean): boolean {
	return perfil !== "colaborador" || ehMembroDoProjeto;
}

export class ErroDePermissao extends Error {
	constructor(message = "Você não tem permissão para fazer isso.") {
		super(message);
		this.name = "ErroDePermissao";
	}
}

/** Lança ErroDePermissao se o perfil não pode. Use no começo de toda regra de servidor. */
export function garantir(ator: { perfil: Perfil }, permissao: Permissao, mensagem?: string) {
	if (!pode(ator.perfil, permissao)) throw new ErroDePermissao(mensagem);
}
