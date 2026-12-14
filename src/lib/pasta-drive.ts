import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cliente, criativo, pauta, projeto } from "@/db/schema";
import { ErroDeRegra } from "@/lib/erros";
import type { Ator } from "@/lib/fluxo";
import { type NivelPasta, ROTULO_NIVEL } from "@/lib/pasta-drive-comum";
import { garantir } from "@/lib/permissoes";

const Link = z
	.string()
	.trim()
	.max(1000)
	.transform((v) => v || null)
	.refine((v) => {
		if (v === null) return true;
		try {
			return new URL(v).protocol === "https:";
		} catch {
			return false;
		}
	}, "Cole o link completo da pasta, começando com https://");

/**
 * Salva (ou tira, com vazio) o link da pasta. No projeto só Direção e Gestores;
 * na pauta e no criativo, qualquer pessoa da equipe interna (é quem organiza o material).
 */
export async function salvarPastaDrive(ator: Ator, nivel: NivelPasta, id: string, bruto: string) {
	if (nivel === "cliente" || nivel === "projeto")
		garantir(ator, "cadastro.criar", `Só Direção e Gestores mudam a pasta ${ROTULO_NIVEL[nivel]}.`);
	else garantir(ator, "criativo.produzir");
	const r = Link.safeParse(bruto);
	if (!r.success) throw new ErroDeRegra(r.error.issues[0]?.message ?? "Link inválido.");
	const driveUrl = r.data;
	const base = db
		.select({
			projetoExcluido: projeto.excluidoEm,
			clienteExcluido: cliente.excluidoEm,
			statusCliente: cliente.status,
		})
		.from(projeto)
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId));
	let x:
		| { projetoExcluido: Date | null; clienteExcluido: Date | null; statusCliente: string; outro?: Date | null }
		| undefined;
	if (nivel === "cliente")
		[x] = await db
			.select({
				projetoExcluido: cliente.excluidoEm,
				clienteExcluido: cliente.excluidoEm,
				statusCliente: cliente.status,
			})
			.from(cliente)
			.where(eq(cliente.id, id));
	else if (nivel === "projeto") [x] = await base.where(eq(projeto.id, id));
	else if (nivel === "pauta")
		[x] = await db
			.select({
				projetoExcluido: projeto.excluidoEm,
				clienteExcluido: cliente.excluidoEm,
				statusCliente: cliente.status,
				outro: pauta.excluidoEm,
			})
			.from(pauta)
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(eq(pauta.id, id));
	else
		[x] = await db
			.select({
				projetoExcluido: projeto.excluidoEm,
				clienteExcluido: cliente.excluidoEm,
				statusCliente: cliente.status,
				outro: criativo.excluidoEm,
			})
			.from(criativo)
			.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(eq(criativo.id, id));
	if (!x) throw new ErroDeRegra("Não encontrado.");
	if (x.projetoExcluido || x.clienteExcluido || x.outro)
		throw new ErroDeRegra("Está na lixeira. Restaure antes de mexer.");
	if (x.statusCliente === "arquivado") throw new ErroDeRegra("Cliente arquivado: projeto só para consulta.");
	const tabela = { cliente, projeto, pauta, criativo }[nivel];
	await db.update(tabela).set({ driveUrl }).where(eq(tabela.id, id));
	return { driveUrl };
}
