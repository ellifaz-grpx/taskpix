import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { membro } from "@/db/schema";
import { auth } from "@/lib/auth";
import type { Ator, Perfil } from "@/lib/fluxo";
import { ErroDePermissao, type Permissao, pode } from "@/lib/permissoes";

export type MembroAtual = Ator & {
	userId: string;
	nome: string;
	apelido: string | null;
	email: string;
	fotoUrl: string | null;
};

/** Pessoa logada e ativa, ou null. Uma leitura por requisição (React cache). */
export const membroAtual = cache(async (): Promise<MembroAtual | null> => {
	const sessao = await auth.api.getSession({ headers: await headers() });
	if (!sessao) return null;
	const [m] = await db.select().from(membro).where(eq(membro.userId, sessao.user.id)).limit(1);
	// Sem membro ou desativado: não entra, mesmo com sessão válida no better-auth.
	if (!m?.ativo) return null;
	return {
		membroId: m.id,
		perfil: m.perfil,
		areas: m.areas,
		userId: sessao.user.id,
		nome: m.nome,
		apelido: m.apelido,
		email: sessao.user.email,
		fotoUrl: m.fotoUrl,
	};
});

/** Para páginas e layouts: sem sessão válida, vai para /entrar. */
export async function exigirSessao(): Promise<MembroAtual> {
	const m = await membroAtual();
	if (!m) redirect("/entrar");
	return m;
}

export { ErroDePermissao };

/**
 * Para Server Actions e páginas restritas. Checa no servidor, nunca só na interface.
 * Aceita uma permissão da tabela (`"cliente.mudar_status"`) ou uma lista de perfis (`["direcao"]`).
 */
export async function exigir(regra: Permissao | readonly Perfil[]): Promise<MembroAtual> {
	const m = await membroAtual();
	if (!m) throw new ErroDePermissao("Sua sessão expirou. Entre de novo.");
	const ok = typeof regra === "string" ? pode(m.perfil, regra) : regra.includes(m.perfil);
	if (!ok) throw new ErroDePermissao();
	return m;
}

/** Para Server Actions que só pedem uma sessão válida (a regra fina fica na função de domínio). */
export async function exigirSessaoAcao(): Promise<MembroAtual> {
	const m = await membroAtual();
	if (!m) throw new ErroDePermissao("Sua sessão expirou. Entre de novo.");
	return m;
}
