import "server-only";
import { and, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
	arquivo,
	auditoria,
	cliente,
	clienteContato,
	clienteStatusHistorico,
	comentario,
	contrato,
	criativo,
	membro,
	pauta,
	projeto,
	projetoAcesso,
	registroHoras,
	versao,
} from "@/db/schema";
import { apagarDoArmazenamento } from "@/lib/armazenamento";
import * as arquivos from "@/lib/arquivos";
import * as clientes from "@/lib/clientes";
import { regra } from "@/lib/configuracoes";
import * as criativos from "@/lib/criativos";
import { ErroDeRegra } from "@/lib/erros";
import type { Ator } from "@/lib/fluxo";
import { garantir } from "@/lib/permissoes";
import * as projetos from "@/lib/projetos";

/**
 * Lixeira central: tudo o que foi excluído fica aqui por `lixeira.dias` (30) e depois é apagado de vez
 * pelo job das 4h. A Direção vê, restaura, apaga de vez um item ou esvazia tudo.
 */

export const TIPOS_LIXEIRA = [
	"cliente",
	"projeto",
	"pauta",
	"criativo",
	"arquivo",
	"contrato",
	"contato",
	"acesso",
	"comentario",
	"horas",
] as const;
export type TipoLixeira = (typeof TIPOS_LIXEIRA)[number];

export type ItemLixeira = {
	tipo: TipoLixeira;
	id: string;
	nome: string;
	onde: string;
	excluidoEm: Date;
	por: string | null;
	apagaEm: Date;
};

const DIA = 86_400_000;
const MSG = "Só a Direção mexe na lixeira.";

// ── Leitura ─────────────────────────────────────────────────────────────

const quem = alias(membro, "quem");
const nomeDeQuem = sql<string | null>`coalesce(nullif(${quem.apelido}, ''), ${quem.nome})`;
const caminho = (...partes: unknown[]) =>
	sql<string>`concat_ws(' › ', ${sql.join(
		partes.map((p) => sql`${p}`),
		sql`, `,
	)})`;

/** Tudo o que está na lixeira, do mais recente para o mais antigo. */
export async function itensDaLixeira(ator: Ator): Promise<ItemLixeira[]> {
	garantir(ator, "lixeira.apagar_antes", MSG);
	const dias = await regra("lixeira.dias");
	const cl = alias(cliente, "cl");
	const pj = alias(projeto, "pj");
	const pt = alias(pauta, "pt");
	const cr = alias(criativo, "cr");

	const [cs, ps, pas, crs, arqs, cts, cos, acs, coms, hs] = await Promise.all([
		db
			.select({ id: cliente.id, nome: cliente.nome, onde: sql<string>`''`, em: cliente.excluidoEm, por: nomeDeQuem })
			.from(cliente)
			.leftJoin(quem, eq(quem.id, cliente.excluidoPor))
			.where(isNotNull(cliente.excluidoEm)),
		// Projetos que foram junto com o cliente voltam com ele: não aparecem sozinhos.
		db
			.select({ id: projeto.id, nome: projeto.nome, onde: cl.nome, em: projeto.excluidoEm, por: nomeDeQuem })
			.from(projeto)
			.innerJoin(cl, eq(cl.id, projeto.clienteId))
			.leftJoin(quem, eq(quem.id, projeto.excluidoPor))
			.where(
				and(isNotNull(projeto.excluidoEm), or(isNull(cl.excluidoEm), sql`${cl.excluidoEm} <> ${projeto.excluidoEm}`)),
			),
		db
			.select({
				id: pauta.id,
				nome: pauta.titulo,
				onde: caminho(cl.nome, pj.nome),
				em: pauta.excluidoEm,
				por: nomeDeQuem,
			})
			.from(pauta)
			.innerJoin(pj, eq(pj.id, pauta.projetoId))
			.innerJoin(cl, eq(cl.id, pj.clienteId))
			.leftJoin(quem, eq(quem.id, pauta.excluidoPor))
			.where(isNotNull(pauta.excluidoEm)),
		db
			.select({
				id: criativo.id,
				nome: criativo.nome,
				onde: caminho(cl.nome, pt.titulo),
				em: criativo.excluidoEm,
				por: nomeDeQuem,
			})
			.from(criativo)
			.innerJoin(pt, eq(pt.id, criativo.pautaId))
			.innerJoin(pj, eq(pj.id, pt.projetoId))
			.innerJoin(cl, eq(cl.id, pj.clienteId))
			.leftJoin(quem, eq(quem.id, criativo.excluidoPor))
			.where(isNotNull(criativo.excluidoEm)),
		db
			.select({
				id: arquivo.id,
				nome: arquivo.nome,
				onde: sql<string>`coalesce(
					(select nome from criativo where id = ${arquivo.criativoId}),
					(select c.nome from versao v join criativo c on c.id = v.criativo_id where v.id = ${arquivo.versaoId}),
					(select titulo from pauta where id = ${arquivo.pautaId}),
					(select nome from projeto where id = ${arquivo.projetoId}),
					(select nome from cliente where id = ${arquivo.clienteId}),
					(select c.nome from contrato k join cliente c on c.id = k.cliente_id where k.id = ${arquivo.contratoId}),
					'')`,
				em: arquivo.excluidoEm,
				por: nomeDeQuem,
			})
			.from(arquivo)
			.leftJoin(quem, eq(quem.id, arquivo.excluidoPor))
			.where(isNotNull(arquivo.excluidoEm)),
		db
			.select({
				id: contrato.id,
				nome: sql<string>`'Contrato ' || to_char(${contrato.inicio}, 'DD/MM/YYYY') || ' a ' || to_char(${contrato.fim}, 'DD/MM/YYYY')`,
				onde: cl.nome,
				em: contrato.excluidoEm,
				por: nomeDeQuem,
			})
			.from(contrato)
			.innerJoin(cl, eq(cl.id, contrato.clienteId))
			.leftJoin(quem, eq(quem.id, contrato.excluidoPor))
			.where(isNotNull(contrato.excluidoEm)),
		db
			.select({
				id: clienteContato.id,
				nome: clienteContato.nome,
				onde: cl.nome,
				em: clienteContato.excluidoEm,
				por: nomeDeQuem,
			})
			.from(clienteContato)
			.innerJoin(cl, eq(cl.id, clienteContato.clienteId))
			.leftJoin(quem, eq(quem.id, clienteContato.excluidoPor))
			.where(isNotNull(clienteContato.excluidoEm)),
		db
			.select({
				id: projetoAcesso.id,
				nome: projetoAcesso.servico,
				onde: caminho(cl.nome, pj.nome),
				em: projetoAcesso.excluidoEm,
				por: nomeDeQuem,
			})
			.from(projetoAcesso)
			.innerJoin(pj, eq(pj.id, projetoAcesso.projetoId))
			.innerJoin(cl, eq(cl.id, pj.clienteId))
			.leftJoin(quem, eq(quem.id, projetoAcesso.excluidoPor))
			.where(isNotNull(projetoAcesso.excluidoEm)),
		db
			.select({
				id: comentario.id,
				nome: sql<string>`left(${comentario.texto}, 80)`,
				onde: sql<string>`coalesce(${cr.nome}, ${pt.titulo}, '')`,
				em: comentario.excluidoEm,
				por: nomeDeQuem,
			})
			.from(comentario)
			.leftJoin(cr, eq(cr.id, comentario.criativoId))
			.leftJoin(pt, eq(pt.id, comentario.pautaId))
			.leftJoin(quem, eq(quem.id, comentario.excluidoPor))
			.where(isNotNull(comentario.excluidoEm)),
		db
			.select({
				id: registroHoras.id,
				nome: sql<string>`(select coalesce(nullif(apelido, ''), nome) from membro where id = ${registroHoras.membroId}) || ' · ' || to_char(${registroHoras.dia}, 'DD/MM') || ' · ' || ${registroHoras.minutos} || ' min'`,
				onde: cr.nome,
				em: registroHoras.excluidoEm,
				por: nomeDeQuem,
			})
			.from(registroHoras)
			.innerJoin(cr, eq(cr.id, registroHoras.criativoId))
			.leftJoin(quem, eq(quem.id, registroHoras.excluidoPor))
			.where(isNotNull(registroHoras.excluidoEm)),
	]);

	const grupos: [
		TipoLixeira,
		{ id: string; nome: string; onde: string | null; em: Date | null; por: string | null }[],
	][] = [
		["cliente", cs],
		["projeto", ps],
		["pauta", pas],
		["criativo", crs],
		["arquivo", arqs],
		["contrato", cts],
		["contato", cos],
		["acesso", acs],
		["comentario", coms],
		["horas", hs],
	];
	return grupos
		.flatMap(([tipo, linhas]) =>
			linhas.map((l) => {
				const em = l.em as Date;
				return {
					tipo,
					id: l.id,
					nome: l.nome,
					onde: l.onde ?? "",
					excluidoEm: em,
					por: l.por,
					apagaEm: new Date(em.getTime() + dias * DIA),
				};
			}),
		)
		.sort((a, b) => b.excluidoEm.getTime() - a.excluidoEm.getTime());
}

// ── Restaurar ───────────────────────────────────────────────────────────

export async function restaurarDaLixeira(ator: Ator, tipo: TipoLixeira, id: string) {
	garantir(ator, "lixeira.apagar_antes", MSG);
	switch (tipo) {
		case "cliente":
			return clientes.restaurarCliente(ator, id);
		case "projeto":
			return projetos.restaurarProjeto(ator, id);
		case "pauta": {
			const [p] = await db
				.select({ projetoExcluido: projeto.excluidoEm })
				.from(pauta)
				.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
				.where(eq(pauta.id, id));
			if (p?.projetoExcluido) throw new ErroDeRegra("O projeto desta pauta está na lixeira. Restaure o projeto antes.");
			return projetos.restaurarPauta(ator, id);
		}
		case "criativo":
			return criativos.restaurarCriativo(ator, id);
		case "arquivo":
			return arquivos.restaurarArquivo(ator, id);
		case "contrato":
			return clientes.excluirContrato(ator, id, false);
		case "comentario":
			return criativos.restaurarComentario(ator, id);
		case "horas":
			return criativos.restaurarHoras(ator, id);
		case "contato": {
			const [c] = await db
				.select({ clienteExcluido: cliente.excluidoEm })
				.from(clienteContato)
				.innerJoin(cliente, eq(cliente.id, clienteContato.clienteId))
				.where(eq(clienteContato.id, id));
			if (!c) throw new ErroDeRegra("Contato não encontrado.");
			if (c.clienteExcluido)
				throw new ErroDeRegra("O cliente deste contato está na lixeira. Restaure o cliente antes.");
			await db.update(clienteContato).set({ excluidoEm: null, excluidoPor: null }).where(eq(clienteContato.id, id));
			return;
		}
		case "acesso": {
			const [a] = await db
				.select({ projetoExcluido: projeto.excluidoEm })
				.from(projetoAcesso)
				.innerJoin(projeto, eq(projeto.id, projetoAcesso.projetoId))
				.where(eq(projetoAcesso.id, id));
			if (!a) throw new ErroDeRegra("Senha não encontrada.");
			if (a.projetoExcluido) throw new ErroDeRegra("O projeto desta senha está na lixeira. Restaure o projeto antes.");
			await db.update(projetoAcesso).set({ excluidoEm: null, excluidoPor: null }).where(eq(projetoAcesso.id, id));
			return;
		}
	}
}

// ── Apagar de vez ───────────────────────────────────────────────────────

type Alvos = Record<TipoLixeira, string[]>;
const vazio = (): Alvos => ({
	cliente: [],
	projeto: [],
	pauta: [],
	criativo: [],
	arquivo: [],
	contrato: [],
	contato: [],
	acesso: [],
	comentario: [],
	horas: [],
});

const TABELA = {
	cliente,
	projeto,
	pauta,
	criativo,
	arquivo,
	contrato,
	contato: clienteContato,
	acesso: projetoAcesso,
	comentario,
	horas: registroHoras,
} as const;

/**
 * Apaga de vez o que está na lixeira (só itens com `excluidoEm`), com tudo o que pertence a eles
 * e os arquivos do storage. Deixa registro na auditoria.
 */
async function apagar(alvos: Alvos, membroId: string | null) {
	const chaves: string[] = [];
	const contagem = Object.fromEntries(TIPOS_LIXEIRA.map((t) => [t, 0])) as Record<TipoLixeira, number>;

	await db.transaction(async (tx) => {
		// Só o que está mesmo na lixeira.
		const ids = vazio();
		for (const t of TIPOS_LIXEIRA) {
			if (!alvos[t].length) continue;
			const tab = TABELA[t];
			const r = await tx
				.select({ id: tab.id })
				.from(tab)
				.where(and(inArray(tab.id, alvos[t]), isNotNull(tab.excluidoEm)));
			ids[t] = r.map((x) => x.id);
		}
		const auditar = TIPOS_LIXEIRA.flatMap((t) => ids[t].map((id) => ({ entidade: t, entidadeId: id })));

		// Em cascata: cliente › projeto › pauta › criativo › versão; contratos do cliente.
		const projetoIds = [
			...ids.projeto,
			...(ids.cliente.length
				? (await tx.select({ id: projeto.id }).from(projeto).where(inArray(projeto.clienteId, ids.cliente))).map(
						(p) => p.id,
					)
				: []),
		];
		const pautaIds = [
			...ids.pauta,
			...(projetoIds.length
				? (await tx.select({ id: pauta.id }).from(pauta).where(inArray(pauta.projetoId, projetoIds))).map((p) => p.id)
				: []),
		];
		const criativoIds = [
			...ids.criativo,
			...(pautaIds.length
				? (await tx.select({ id: criativo.id }).from(criativo).where(inArray(criativo.pautaId, pautaIds))).map(
						(c) => c.id,
					)
				: []),
		];
		const versaoIds = criativoIds.length
			? (await tx.select({ id: versao.id }).from(versao).where(inArray(versao.criativoId, criativoIds))).map(
					(v) => v.id,
				)
			: [];
		const contratoIds = [
			...ids.contrato,
			...(ids.cliente.length
				? (await tx.select({ id: contrato.id }).from(contrato).where(inArray(contrato.clienteId, ids.cliente))).map(
						(c) => c.id,
					)
				: []),
		];

		const donos = [
			ids.arquivo.length ? inArray(arquivo.id, ids.arquivo) : undefined,
			ids.cliente.length ? inArray(arquivo.clienteId, ids.cliente) : undefined,
			contratoIds.length ? inArray(arquivo.contratoId, contratoIds) : undefined,
			projetoIds.length ? inArray(arquivo.projetoId, projetoIds) : undefined,
			pautaIds.length ? inArray(arquivo.pautaId, pautaIds) : undefined,
			criativoIds.length ? inArray(arquivo.criativoId, criativoIds) : undefined,
			versaoIds.length ? inArray(arquivo.versaoId, versaoIds) : undefined,
		].filter(Boolean);
		if (donos.length) {
			const arqs = await tx
				.select({ chave: arquivo.storageKey })
				.from(arquivo)
				.where(and(or(...donos), isNotNull(arquivo.storageKey)));
			chaves.push(...arqs.map((a) => a.chave as string));
		}

		// Itens soltos.
		if (ids.arquivo.length) await tx.delete(arquivo).where(inArray(arquivo.id, ids.arquivo));
		if (ids.contato.length) await tx.delete(clienteContato).where(inArray(clienteContato.id, ids.contato));
		if (ids.acesso.length) await tx.delete(projetoAcesso).where(inArray(projetoAcesso.id, ids.acesso));
		if (ids.comentario.length) await tx.delete(comentario).where(inArray(comentario.id, ids.comentario));
		if (ids.horas.length) await tx.delete(registroHoras).where(inArray(registroHoras.id, ids.horas));
		if (contratoIds.length) await tx.delete(contrato).where(inArray(contrato.id, contratoIds));
		// Do mais fundo para cima (criativo, pauta e projeto levam o resto por cascade).
		if (criativoIds.length) await tx.delete(criativo).where(inArray(criativo.id, criativoIds));
		if (pautaIds.length) await tx.delete(pauta).where(inArray(pauta.id, pautaIds));
		if (projetoIds.length) await tx.delete(projeto).where(inArray(projeto.id, projetoIds));
		if (ids.cliente.length) {
			await tx.delete(arquivo).where(inArray(arquivo.clienteId, ids.cliente));
			await tx.delete(clienteContato).where(inArray(clienteContato.clienteId, ids.cliente));
			await tx.delete(clienteStatusHistorico).where(inArray(clienteStatusHistorico.clienteId, ids.cliente));
			await tx.delete(cliente).where(inArray(cliente.id, ids.cliente));
		}
		if (auditar.length)
			await tx
				.insert(auditoria)
				.values(auditar.map((r) => ({ ...r, membroId, acao: "apagado_de_vez", dados: membroId ? {} : { job: true } })));
		for (const t of TIPOS_LIXEIRA) contagem[t] = ids[t].length;
		contagem.projeto = projetoIds.length;
		contagem.pauta = pautaIds.length;
		contagem.criativo = criativoIds.length;
	});

	// Storage por último: se falhar, o registro já saiu e o arquivo fica órfão (melhor que o contrário).
	let doStorage = 0;
	for (const k of chaves) {
		try {
			await apagarDoArmazenamento(k);
			doStorage++;
		} catch (e) {
			console.error("lixeira: não apagou do storage", k, e);
		}
	}
	return { ...contagem, doStorage };
}

/** Tudo o que está na lixeira desde antes de `limite`. */
async function alvosAte(limite: Date): Promise<Alvos> {
	const alvos = vazio();
	for (const t of TIPOS_LIXEIRA) {
		const tab = TABELA[t];
		const r = await db
			.select({ id: tab.id })
			.from(tab)
			.where(and(isNotNull(tab.excluidoEm), lt(tab.excluidoEm, limite)));
		alvos[t] = r.map((x) => x.id);
	}
	return alvos;
}

/** "Excluir de vez" um item da lixeira. */
export async function apagarDeVez(ator: Ator, tipo: TipoLixeira, id: string) {
	garantir(ator, "lixeira.apagar_antes", MSG);
	const r = await apagar({ ...vazio(), [tipo]: [id] }, ator.membroId);
	if (!r[tipo]) throw new ErroDeRegra("Este item não está na lixeira.");
	return r;
}

/** "Esvaziar lixeira": apaga de vez tudo o que está lá agora. */
export async function esvaziarLixeira(ator: Ator) {
	garantir(ator, "lixeira.apagar_antes", MSG);
	return apagar(await alvosAte(new Date(Date.now() + 1000)), ator.membroId);
}

/** Job das 4h: apaga de vez o que está na lixeira há mais de `lixeira.dias`. */
export async function purgarLixeira(agora = new Date()) {
	const limite = new Date(agora.getTime() - (await regra("lixeira.dias")) * DIA);
	const r = await apagar(await alvosAte(limite), null);
	return {
		clientes: r.cliente,
		projetos: r.projeto,
		pautas: r.pauta,
		criativos: r.criativo,
		itens: r.arquivo + r.contrato + r.contato + r.acesso + r.comentario + r.horas,
		arquivos: r.doStorage,
	};
}

/** Quantos itens há na lixeira (para o menu). */
export async function totalNaLixeira() {
	const r = await Promise.all(
		TIPOS_LIXEIRA.map((t) =>
			db.select({ n: sql<number>`count(*)::int` }).from(TABELA[t]).where(isNotNull(TABELA[t].excluidoEm)),
		),
	);
	return r.reduce((s, [x]) => s + (x?.n ?? 0), 0);
}
