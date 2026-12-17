import "server-only";
import { and, asc, count, desc, eq, gte, isNotNull, isNull, ne, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
	arquivo,
	cliente,
	comentario,
	criativo,
	liberacao,
	lista,
	membro,
	pauta,
	projeto,
	registroHoras,
} from "@/db/schema";
import { historicoDosCriativos, listarCriativos, moverCriativo } from "@/lib/criativos";
import { ErroDeRegra } from "@/lib/erros";
import { ConteudoPauta, type DadosConteudoPauta, primeiraMensagem } from "@/lib/esquemas";
import { type Ator, type Fase, faseDaPauta, faseDo, primeiroPassoDaFase, type StatusCriativo } from "@/lib/fluxo";
import { diasEntre, isoDoDia } from "@/lib/formato";
import { notificar, pessoasDaDirecao } from "@/lib/notificacoes";
import { garantir, pode } from "@/lib/permissoes";

async function pautaComCliente(pautaId: string) {
	const [x] = await db
		.select({
			pauta,
			projeto: {
				id: projeto.id,
				nome: projeto.nome,
				gestorId: projeto.gestorId,
				excluidoEm: projeto.excluidoEm,
				driveUrl: projeto.driveUrl,
			},
			cliente: {
				id: cliente.id,
				nome: cliente.nome,
				status: cliente.status,
				excluidoEm: cliente.excluidoEm,
				driveUrl: cliente.driveUrl,
			},
		})
		.from(pauta)
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(eq(pauta.id, pautaId));
	if (!x) throw new ErroDeRegra("Pauta não encontrada.");
	return x;
}

function exigirEditavel(x: Awaited<ReturnType<typeof pautaComCliente>>) {
	if (x.pauta.excluidoEm || x.projeto.excluidoEm || x.cliente.excluidoEm) {
		throw new ErroDeRegra("Esta pauta está na lixeira. Restaure antes de mexer.");
	}
	if (x.cliente.status === "arquivado") throw new ErroDeRegra("Cliente arquivado: projeto só para consulta.");
}

/** Briefing, referências em link, roteiro e legenda da pauta. Quem produz também edita. */
export async function salvarConteudoPauta(ator: Ator, pautaId: string, dados: DadosConteudoPauta) {
	garantir(ator, "criativo.produzir");
	const r = ConteudoPauta.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const x = await pautaComCliente(pautaId);
	exigirEditavel(x);
	const mudar: Partial<typeof pauta.$inferInsert> = {};
	for (const [k, v] of Object.entries(r.data)) if (v !== undefined) Object.assign(mudar, { [k]: v });
	if (Object.keys(mudar).length) await db.update(pauta).set(mudar).where(eq(pauta.id, pautaId));
	return { projetoId: x.projeto.id };
}

/**
 * Caixa Etapa da pauta: leva cada criativo ao primeiro passo da fase escolhida (atalho).
 * Cada criativo passa pela mesma regra; os que não podem ficam onde estão e voltam na resposta.
 */
export async function moverPautaParaFase(ator: Ator, pautaId: string, fase: Fase) {
	const destino = primeiroPassoDaFase(fase);
	// Tarefas andam pelas etapas delas: ficam como estão.
	const cs = (await listarCriativos({ pautaId })).filter((c) => c.status !== destino && c.tipo !== "tarefa");
	let movidos = 0;
	const recusados: { nome: string; motivo: string }[] = [];
	for (const c of cs) {
		try {
			await moverCriativo(ator, c.id, { tipo: "atalho", para: destino });
			movidos++;
		} catch (e) {
			recusados.push({ nome: c.nome, motivo: e instanceof Error ? e.message : "Não deu para mover." });
		}
	}
	return { movidos, recusados };
}

// ── Liberação (cliente Inadimplente) ───────────────────────────────────

/** Pede (ou reforça) o ok da Direção para esta pauta. */
export async function pedirLiberacao(ator: Ator & { nome: string }, pautaId: string, motivo: string | null) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores pedem liberação.");
	const x = await pautaComCliente(pautaId);
	exigirEditavel(x);
	if (x.cliente.status !== "inadimplente") throw new ErroDeRegra("O cliente não está inadimplente: não precisa de ok.");
	if (x.pauta.liberadaEm) throw new ErroDeRegra("Esta pauta já foi liberada pela Direção.");
	const texto = motivo?.trim().slice(0, 500) || null;
	const [aberto] = await db
		.select({ id: liberacao.id })
		.from(liberacao)
		.where(and(eq(liberacao.pautaId, pautaId), isNull(liberacao.decisao)));
	if (aberto) {
		await db
			.update(liberacao)
			.set({ motivo: texto, pedidoPor: ator.membroId, pedidoEm: new Date() })
			.where(eq(liberacao.id, aberto.id));
	} else {
		await db.insert(liberacao).values({ pautaId, pedidoPor: ator.membroId, motivo: texto });
	}
	await avisarDirecao(ator, pautaId, x.pauta.titulo, x.cliente.nome);
	return { projetoId: x.projeto.id };
}

export async function avisarDirecao(
	ator: { membroId: string; nome: string },
	pautaId: string,
	titulo: string,
	cliente: string,
) {
	await notificar(
		await pessoasDaDirecao(),
		{
			evento: "liberacao_pedido",
			titulo: `${ator.nome} pediu ok para a pauta ${titulo} (${cliente})`,
			href: `/pautas/${pautaId}?liberacao=1`,
		},
		ator.membroId,
	);
}

/** Direção decide. Liberar vale só para esta pauta, inclusive o envio ao portal. */
export async function decidirLiberacao(
	ator: Ator & { nome: string },
	pautaId: string,
	decisao: "liberado" | "negado",
	recado: string | null,
) {
	garantir(ator, "pauta.liberar", "Só a Direção libera pautas de cliente inadimplente.");
	const x = await pautaComCliente(pautaId);
	exigirEditavel(x);
	if (x.pauta.liberadaEm) throw new ErroDeRegra("Esta pauta já foi liberada.");
	const texto = recado?.trim().slice(0, 500) || null;
	const pedido = await db.transaction(async (tx) => {
		let [aberto] = await tx
			.select({ id: liberacao.id, pedidoPor: liberacao.pedidoPor })
			.from(liberacao)
			.where(and(eq(liberacao.pautaId, pautaId), isNull(liberacao.decisao)))
			.for("update");
		if (!aberto) {
			// A Direção pode liberar sem pedido (ex.: abriu a pauta antes de alguém pedir).
			[aberto] = await tx
				.insert(liberacao)
				.values({ pautaId, pedidoPor: ator.membroId })
				.returning({ id: liberacao.id, pedidoPor: liberacao.pedidoPor });
		}
		const a = aberto as { id: string; pedidoPor: string };
		await tx
			.update(liberacao)
			.set({ decisao, decididoPor: ator.membroId, recado: texto, decididoEm: new Date() })
			.where(eq(liberacao.id, a.id));
		if (decisao === "liberado") {
			await tx
				.update(pauta)
				.set({
					liberadaEm: new Date(),
					...(x.pauta.status === "aguardando_direcao" ? { status: "ativa" as const } : {}),
				})
				.where(eq(pauta.id, pautaId));
		}
		return a;
	});
	await notificar(
		[pedido.pedidoPor],
		{
			evento: "liberacao_decidida",
			titulo:
				decisao === "liberado"
					? `${ator.nome} liberou a pauta ${x.pauta.titulo}${texto ? `: “${texto}”` : ""}`
					: `${ator.nome} não liberou a pauta ${x.pauta.titulo}${texto ? `: “${texto}”` : ""}`,
			href: `/pautas/${pautaId}`,
		},
		ator.membroId,
	);
	return { projetoId: x.projeto.id };
}

/** O que a tela de liberação mostra. Valor em aberto e atraso: só para a Direção. */
export async function dadosDaLiberacao(ator: Ator, pautaId: string) {
	const x = await pautaComCliente(pautaId);
	const pedidos = await db
		.select({
			id: liberacao.id,
			motivo: liberacao.motivo,
			decisao: liberacao.decisao,
			recado: liberacao.recado,
			pedidoEm: liberacao.pedidoEm,
			decididoEm: liberacao.decididoEm,
			pedidoPorId: liberacao.pedidoPor,
			pedidoPor: sql<string>`(select coalesce(${membro.apelido}, ${membro.nome}) from ${membro} where ${membro.id} = ${liberacao.pedidoPor})`,
			decididoPor: sql<
				string | null
			>`(select coalesce(${membro.apelido}, ${membro.nome}) from ${membro} where ${membro.id} = ${liberacao.decididoPor})`,
		})
		.from(liberacao)
		.where(eq(liberacao.pautaId, pautaId))
		.orderBy(desc(liberacao.pedidoEm));
	let financeiro: { valorEmAberto: number | null; diasDeAtraso: number | null; liberacoesNoMes: number } | null = null;
	if (pode(ator.perfil, "pauta.liberar")) {
		const [c] = await db
			.select({ valor: cliente.valorEmAberto, desde: cliente.inadimplenteDesde })
			.from(cliente)
			.where(eq(cliente.id, x.cliente.id));
		const hoje = isoDoDia(new Date());
		const [n] = await db
			.select({ n: count() })
			.from(liberacao)
			.innerJoin(pauta, eq(pauta.id, liberacao.pautaId))
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.where(
				and(
					eq(projeto.clienteId, x.cliente.id),
					eq(liberacao.decisao, "liberado"),
					gte(liberacao.decididoEm, new Date(`${hoje.slice(0, 7)}-01T03:00:00Z`)),
				),
			);
		financeiro = {
			valorEmAberto: c?.valor != null ? Number(c.valor) : null,
			diasDeAtraso: c?.desde ? diasEntre(c.desde, hoje) : null,
			liberacoesNoMes: n?.n ?? 0,
		};
	}
	return { pedidos, aberto: pedidos.find((p) => !p.decisao) ?? null, financeiro };
}

// ── Tela da pauta ──────────────────────────────────────────────────────

export async function pautaCompleta(pautaId: string) {
	const x = await pautaComCliente(pautaId).catch(() => null);
	if (!x) return null;
	const criativos = await listarCriativos({ pautaId });
	const ids = criativos.map((c) => c.id);
	const [arquivos, comentarios, historico, horas, criador, naLixeira] = await Promise.all([
		db
			.select({
				id: arquivo.id,
				categoria: arquivo.categoria,
				origem: arquivo.origem,
				nome: arquivo.nome,
				mime: arquivo.mime,
				tamanhoBytes: arquivo.tamanhoBytes,
				url: arquivo.url,
				storageKey: arquivo.storageKey,
				criadoEm: arquivo.criadoEm,
				enviadoPor: membro.apelido,
				enviadoPorNome: membro.nome,
			})
			.from(arquivo)
			.leftJoin(membro, eq(membro.id, arquivo.enviadoPor))
			.where(and(eq(arquivo.pautaId, pautaId), isNull(arquivo.excluidoEm)))
			.orderBy(asc(arquivo.ordem), asc(arquivo.criadoEm)),
		db
			.select({
				id: comentario.id,
				texto: comentario.texto,
				criadoEm: comentario.criadoEm,
				editadoEm: comentario.editadoEm,
				autorId: comentario.autorId,
				autor: membro.apelido,
				autorNome: membro.nome,
			})
			.from(comentario)
			.leftJoin(membro, eq(membro.id, comentario.autorId))
			.where(and(eq(comentario.pautaId, pautaId), isNull(comentario.excluidoEm)))
			.orderBy(asc(comentario.criadoEm)),
		historicoDosCriativos(ids),
		ids.length
			? db
					.select({
						id: registroHoras.id,
						criativoId: registroHoras.criativoId,
						criativo: criativo.nome,
						minutos: registroHoras.minutos,
						passo: registroHoras.passo,
						dia: registroHoras.dia,
						membroId: registroHoras.membroId,
						pessoa: membro.apelido,
						pessoaNome: membro.nome,
					})
					.from(registroHoras)
					.innerJoin(membro, eq(membro.id, registroHoras.membroId))
					.innerJoin(criativo, eq(criativo.id, registroHoras.criativoId))
					.where(and(eq(criativo.pautaId, pautaId), isNull(criativo.excluidoEm), isNull(registroHoras.excluidoEm)))
					.orderBy(desc(registroHoras.dia), desc(registroHoras.criadoEm))
			: Promise.resolve([]),
		db.select({ nome: membro.nome, apelido: membro.apelido }).from(membro).where(eq(membro.id, x.pauta.criadoPor)),
		// Criativos excluídos desta pauta (Restaurar por 30 dias).
		db
			.select({ id: criativo.id, nome: criativo.nome, tipo: criativo.tipo, excluidoEm: criativo.excluidoEm })
			.from(criativo)
			.where(and(eq(criativo.pautaId, pautaId), isNotNull(criativo.excluidoEm)))
			.orderBy(desc(criativo.excluidoEm)),
	]);
	const lixeira = !!(x.pauta.excluidoEm || x.projeto.excluidoEm || x.cliente.excluidoEm);
	return {
		...x,
		lixeira,
		criadoPor: criador[0] ? criador[0].apelido || criador[0].nome : "—",
		criativos,
		criativosNaLixeira: naLixeira.map((c) => ({ ...c, excluidoEm: (c.excluidoEm as Date).toISOString() })),
		fase: criativos.length ? faseDaPauta(criativos.map((c) => c.status)) : ("planejamento" as Fase),
		arquivos: arquivos.map((a) => ({ ...a, enviadoPor: a.enviadoPor || a.enviadoPorNome || "—" })),
		comentarios: comentarios.map((c) => ({ ...c, autor: c.autor || c.autorNome || "—" })),
		historico,
		horas: horas.map((h) => ({ ...h, pessoa: h.pessoa || h.pessoaNome })),
	};
}

// ── Apoio às telas ─────────────────────────────────────────────────────

/** Opções editáveis em Configurações (editorias, objetivos). */
export async function opcoesDeLista(tipo: "editoria" | "objetivo") {
	const l = await db
		.select({ valor: lista.valor })
		.from(lista)
		.where(and(eq(lista.tipo, tipo), eq(lista.ativo, true)))
		.orderBy(asc(lista.ordem), asc(lista.valor));
	return l.map((x) => x.valor);
}

/** Pautas que podem receber criativo novo ("+ Novo criativo" da barra de cima). */
export async function pautasParaNovoCriativo() {
	return db
		.select({ id: pauta.id, titulo: pauta.titulo, projeto: projeto.nome, cliente: cliente.nome })
		.from(pauta)
		.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
		.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
		.where(
			and(
				isNull(pauta.excluidoEm),
				isNull(projeto.excluidoEm),
				isNull(cliente.excluidoEm),
				eq(pauta.interna, false),
				ne(pauta.status, "concluida"),
				notInArray(cliente.status, ["arquivado", "bloqueado"]),
			),
		)
		.orderBy(asc(cliente.nome), asc(pauta.prazo), asc(pauta.titulo));
}

export type PautaDoKanban = Awaited<ReturnType<typeof pautasDoKanban>>[number];

/**
 * Tela Pautas: as pautas ativas, cada uma na fase do criativo mais atrasado (faseDaPauta),
 * com quantos criativos estão em cada fase. Pauta concluída, na lixeira ou de cliente arquivado fica de fora.
 */
export async function pautasDoKanban() {
	const [pautas, criativos] = await Promise.all([
		db
			.select({
				id: pauta.id,
				titulo: pauta.titulo,
				prazo: pauta.prazo,
				status: pauta.status,
				projetoId: projeto.id,
				projeto: projeto.nome,
				clienteId: cliente.id,
				cliente: cliente.nome,
				statusCliente: cliente.status,
			})
			.from(pauta)
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(
				and(
					isNull(pauta.excluidoEm),
					isNull(projeto.excluidoEm),
					isNull(cliente.excluidoEm),
					ne(cliente.status, "arquivado"),
					ne(pauta.status, "concluida"),
				),
			)
			.orderBy(sql`${pauta.prazo} asc nulls last`, asc(pauta.criadoEm)),
		db
			.select({
				pautaId: criativo.pautaId,
				status: criativo.status,
				prazo: criativo.prazo,
				responsavel: membro.apelido,
				responsavelNome: membro.nome,
			})
			.from(criativo)
			.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
			.leftJoin(membro, eq(membro.id, criativo.responsavelId))
			.where(and(isNull(criativo.excluidoEm), isNull(pauta.excluidoEm), ne(pauta.status, "concluida"))),
	]);
	const hoje = isoDoDia(new Date());
	return pautas.map((p) => {
		const cs = criativos.filter((c) => c.pautaId === p.id);
		const porFase: Record<Fase, number> = { planejamento: 0, captacao: 0, criacao: 0, entrega: 0 };
		let publicados = 0;
		for (const c of cs) {
			if (c.status === "concluido") publicados++;
			else porFase[faseDo(c.status as StatusCriativo)]++;
		}
		return {
			...p,
			fase: faseDaPauta(cs.map((c) => c.status as StatusCriativo)),
			criativos: cs.length,
			publicados,
			porFase,
			atrasados: cs.filter((c) => c.status !== "concluido" && !!c.prazo && c.prazo < hoje).length,
			pessoas: [
				...new Set(
					cs.flatMap((c) =>
						c.status !== "concluido" && c.responsavelNome ? [c.responsavel || c.responsavelNome.split(" ")[0]] : [],
					),
				),
			] as string[],
		};
	});
}
