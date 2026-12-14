import "server-only";
import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { cliente, criativo, pastaDrive, pauta, projeto } from "@/db/schema";
import { type Drive, idDaPasta, urlDaPasta } from "@/lib/drive";

/**
 * Pastas automáticas no Drive compartilhado: cliente › projeto › pauta › criativo.
 * Roda no worker a cada minuto (drive.sincronizar) e é idempotente:
 * - cria a pasta do que ainda não tem (o pai primeiro; o filho espera a próxima rodada se o pai falhar);
 * - se alguém já colou um link de pasta do Drive que a conta consegue usar, adota essa pasta em vez de criar outra;
 * - preenche "Pasta no Drive" só quando está vazio (nunca sobrescreve link colado à mão);
 * - acompanha o nome: renomeou no sistema, renomeia a pasta (só as que o sistema criou).
 * O que está na lixeira ou é de cliente arquivado fica como está.
 */

type Nivel = "cliente" | "projeto" | "pauta" | "criativo";
type Item = { id: string; nome: string; driveUrl: string | null; pai: string | null };
export type ResultadoDrive = { criadas: number; adotadas: number; renomeadas: number; erros: string[] };

const TABELA = { cliente, projeto, pauta, criativo } as const;

async function itens(nivel: Nivel): Promise<Item[]> {
	const vivo = and(isNull(cliente.excluidoEm), ne(cliente.status, "arquivado"));
	if (nivel === "cliente")
		return db
			.select({ id: cliente.id, nome: cliente.nome, driveUrl: cliente.driveUrl, pai: cliente.id })
			.from(cliente)
			.where(vivo)
			.then((l) => l.map((x) => ({ ...x, pai: null })));
	if (nivel === "projeto")
		return db
			.select({ id: projeto.id, nome: projeto.nome, driveUrl: projeto.driveUrl, pai: projeto.clienteId })
			.from(projeto)
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(and(vivo, isNull(projeto.excluidoEm)));
	if (nivel === "pauta")
		return db
			.select({ id: pauta.id, nome: pauta.titulo, driveUrl: pauta.driveUrl, pai: pauta.projetoId })
			.from(pauta)
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(and(vivo, isNull(projeto.excluidoEm), isNull(pauta.excluidoEm)));
	return db
		.select({ id: criativo.id, nome: criativo.nome, driveUrl: criativo.driveUrl, pai: criativo.pautaId })
		.from(criativo)
		.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(and(vivo, isNull(projeto.excluidoEm), isNull(pauta.excluidoEm), isNull(criativo.excluidoEm)));
}

const NIVEL_PAI: Record<Nivel, Nivel | null> = {
	cliente: null,
	projeto: "cliente",
	pauta: "projeto",
	criativo: "pauta",
};

/** Uma rodada. `limite`: quantas pastas novas no máximo (o resto fica para a próxima, sem estourar a cota do Google). */
export async function sincronizarDrive(drive: Drive, limite = 60): Promise<ResultadoDrive> {
	const r: ResultadoDrive = { criadas: 0, adotadas: 0, renomeadas: 0, erros: [] };
	const raiz = await drive.raiz();
	const pastas = new Map((await db.select().from(pastaDrive)).map((p) => [`${p.nivel}:${p.entidadeId}`, p] as const));

	for (const nivel of ["cliente", "projeto", "pauta", "criativo"] as const) {
		for (const it of await itens(nivel)) {
			const nome = it.nome.trim() || "Sem nome";
			const atual = pastas.get(`${nivel}:${it.id}`);
			try {
				if (atual) {
					if (atual.propria && atual.nome !== nome) {
						await drive.renomear(atual.folderId, nome);
						await db
							.update(pastaDrive)
							.set({ nome, atualizadoEm: new Date() })
							.where(and(eq(pastaDrive.nivel, nivel), eq(pastaDrive.entidadeId, it.id)));
						r.renomeadas++;
					}
					continue;
				}
				if (r.criadas + r.adotadas >= limite) continue;

				// Link colado à mão para uma pasta que a conta consegue usar: adota.
				const colada = idDaPasta(it.driveUrl);
				if (colada && (await drive.acessivel(colada))) {
					const p = { nivel, entidadeId: it.id, folderId: colada, nome, propria: false };
					await db.insert(pastaDrive).values(p).onConflictDoNothing();
					pastas.set(`${nivel}:${it.id}`, { ...p, atualizadoEm: new Date() });
					r.adotadas++;
					continue;
				}

				const nivelPai = NIVEL_PAI[nivel];
				const pai = nivelPai ? pastas.get(`${nivelPai}:${it.pai}`)?.folderId : raiz;
				if (!pai) continue; // o pai ainda não tem pasta: fica para a próxima rodada
				const folderId = await drive.criarPasta(nome, pai);
				const p = { nivel, entidadeId: it.id, folderId, nome, propria: true };
				await db.insert(pastaDrive).values(p).onConflictDoNothing();
				pastas.set(`${nivel}:${it.id}`, { ...p, atualizadoEm: new Date() });
				if (!it.driveUrl) {
					const t = TABELA[nivel];
					await db
						.update(t)
						.set({ driveUrl: urlDaPasta(folderId) })
						.where(and(eq(t.id, it.id), isNull(t.driveUrl)));
				}
				r.criadas++;
			} catch (e) {
				r.erros.push(`${nivel} "${nome}": ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
			}
		}
	}
	return r;
}
