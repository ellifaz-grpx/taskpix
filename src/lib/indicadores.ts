import "server-only";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import {
	cliente,
	criativo,
	criativoTransicao,
	lista,
	membro,
	pauta,
	portalDecisao,
	projeto,
	versao,
} from "@/db/schema";
import { cargaDaEquipe } from "@/lib/capacidade";
import { regra } from "@/lib/configuracoes";
import type { Ator, StatusCriativo } from "@/lib/fluxo";
import { isoDoDia } from "@/lib/formato";
import {
	type CriativoBase,
	type DecisaoBase,
	type IdPeriodo,
	mesCurto,
	motivos,
	PERIODOS,
	participantes,
	periodos,
	type Resumo,
	resumir,
	seisMeses,
	seloDe,
	tempoPorFase,
} from "@/lib/indicadores-comum";
import { pode } from "@/lib/permissoes";

/** Tudo o que a tela Indicadores mostra, já filtrado por período, cliente e pessoa. */

async function base() {
	const [cs, ts, ds] = await Promise.all([
		db
			.select({
				id: criativo.id,
				clienteId: cliente.id,
				prazo: criativo.prazo,
				responsavelId: criativo.responsavelId,
			})
			.from(criativo)
			.innerJoin(pauta, eq(pauta.id, criativo.pautaId))
			.innerJoin(projeto, eq(projeto.id, pauta.projetoId))
			.innerJoin(cliente, eq(cliente.id, projeto.clienteId))
			.where(
				and(
					isNull(criativo.excluidoEm),
					isNull(pauta.excluidoEm),
					isNull(projeto.excluidoEm),
					isNull(cliente.excluidoEm),
				),
			),
		db
			.select({
				criativoId: criativoTransicao.criativoId,
				para: criativoTransicao.para,
				tipo: criativoTransicao.tipo,
				por: criativoTransicao.por,
				em: criativoTransicao.em,
			})
			.from(criativoTransicao)
			.where(ne(criativoTransicao.tipo, "formato")) // não é movimento: não conta tempo nem participação
			.orderBy(asc(criativoTransicao.em)),
		db
			.select({
				criativoId: versao.criativoId,
				decisao: portalDecisao.decisao,
				motivo: lista.valor,
				em: portalDecisao.em,
			})
			.from(portalDecisao)
			.innerJoin(versao, eq(versao.id, portalDecisao.versaoId))
			.leftJoin(lista, eq(lista.id, portalDecisao.motivoRefacaoId)),
	]);
	const porCriativo = new Map<string, CriativoBase>();
	for (const c of cs) porCriativo.set(c.id, { ...c, transicoes: [] });
	for (const t of ts) porCriativo.get(t.criativoId)?.transicoes.push({ ...t, para: t.para as StatusCriativo });
	const decisoes = ds
		.filter((d) => porCriativo.has(d.criativoId))
		.map((d) => ({ ...d, motivo: d.motivo ?? null }) as DecisaoBase & { criativoId: string });
	return { criativos: [...porCriativo.values()], decisoes };
}

async function metas() {
	const [pontualidade, refacao, atraso, primeira, tempo, entregues] = await Promise.all([
		regra("meta.pontualidade"),
		regra("meta.refacao"),
		regra("meta.atraso_medio_dias"),
		regra("meta.aprovados_primeira"),
		regra("meta.tempo_aprovacao_dias"),
		regra("meta.entregues_mes"),
	]);
	return { pontualidade, refacao, atraso, primeira, tempo, entregues };
}

export type Filtros = { periodo: IdPeriodo; clienteId: string | null; pessoaId: string | null };

export function lerFiltros(sp: Record<string, string | string[] | undefined>): Filtros {
	const s = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : null);
	const p = s("periodo");
	return {
		periodo: PERIODOS.some((x) => x.id === p) ? (p as IdPeriodo) : "mes",
		clienteId: s("cliente"),
		pessoaId: s("pessoa"),
	};
}

const variacao = (a: number | null, b: number | null) =>
	a === null || b === null ? null : Math.round((a - b) * 10) / 10;

export async function painelDeIndicadores(ator: Ator, filtrosBrutos: Filtros, agora = new Date()) {
	const veTodos = pode(ator.perfil, "cadastro.criar");
	const filtros = { ...filtrosBrutos, pessoaId: veTodos ? filtrosBrutos.pessoaId : ator.membroId };
	const hoje = isoDoDia(agora);
	const per = periodos(filtros.periodo, hoje);
	const [{ criativos: todos, decisoes: todasDecisoes }, m, clientes, pessoas, carga] = await Promise.all([
		base(),
		metas(),
		db
			.select({ id: cliente.id, nome: cliente.nome, status: cliente.status })
			.from(cliente)
			.where(isNull(cliente.excluidoEm))
			.orderBy(asc(cliente.nome)),
		db
			.select({ id: membro.id, nome: membro.nome, apelido: membro.apelido, perfil: membro.perfil, ativo: membro.ativo })
			.from(membro)
			.orderBy(asc(membro.nome)),
		veTodos ? cargaDaEquipe(null, agora) : Promise.resolve(null),
	]);

	const doCliente = (c: CriativoBase) => !filtros.clienteId || c.clienteId === filtros.clienteId;
	const daPessoa = (c: CriativoBase) => !filtros.pessoaId || participantes(c).has(filtros.pessoaId);
	const criativos = todos.filter((c) => doCliente(c) && daPessoa(c));
	const ids = new Set(criativos.map((c) => c.id));
	const decisoes = todasDecisoes.filter((d) => ids.has(d.criativoId));

	const atual = resumir(criativos, per.atual);
	const anterior = resumir(criativos, per.anterior);
	const metaEntregues = m.entregues * per.meses;
	const kpis = [
		{
			id: "pontualidade",
			nome: "Pontualidade",
			valor: atual.pontualidade,
			unidade: "%",
			meta: `meta ${m.pontualidade}%`,
			selo: seloDe(atual.pontualidade, m.pontualidade, "pct_maior"),
			delta: variacao(atual.pontualidade, anterior.pontualidade),
			maiorMelhor: true,
			deltaUnidade: "pontos",
		},
		{
			id: "refacao",
			nome: "Refação",
			valor: atual.refacao,
			unidade: "%",
			meta: `meta até ${m.refacao}%`,
			selo: seloDe(atual.refacao, m.refacao, "pct_menor"),
			delta: variacao(atual.refacao, anterior.refacao),
			maiorMelhor: false,
			deltaUnidade: "pontos",
		},
		{
			id: "atraso",
			nome: "Atraso médio",
			valor: atual.atrasoMedio ?? (atual.entregues ? 0 : null),
			unidade: "dias",
			meta: `meta até ${String(m.atraso).replace(".", ",")} ${m.atraso === 1 ? "dia" : "dias"}`,
			selo: seloDe(atual.atrasoMedio ?? (atual.entregues ? 0 : null), m.atraso, "dias"),
			delta: variacao(
				atual.atrasoMedio ?? (atual.entregues ? 0 : null),
				anterior.atrasoMedio ?? (anterior.entregues ? 0 : null),
			),
			maiorMelhor: false,
			deltaUnidade: "dias",
		},
		{
			id: "entregues",
			nome: "Criativos entregues",
			valor: atual.entregues,
			unidade: "",
			meta: filtros.clienteId || filtros.pessoaId ? "da seleção" : `meta ${metaEntregues}`,
			selo: filtros.clienteId || filtros.pessoaId ? null : seloDe(atual.entregues, metaEntregues, "qtd"),
			delta: atual.entregues - anterior.entregues,
			maiorMelhor: true,
			deltaUnidade: "",
		},
		{
			id: "primeira",
			nome: "Aprovados de primeira",
			valor: atual.aprovadosPrimeira,
			unidade: "%",
			meta: `meta ${m.primeira}%`,
			selo: seloDe(atual.aprovadosPrimeira, m.primeira, "pct_maior"),
			delta: variacao(atual.aprovadosPrimeira, anterior.aprovadosPrimeira),
			maiorMelhor: true,
			deltaUnidade: "pontos",
		},
		{
			id: "tempo",
			nome: "Tempo de aprovação",
			valor: atual.tempoAprovacao,
			unidade: "dias",
			meta: `meta até ${String(m.tempo).replace(".", ",")} ${m.tempo === 1 ? "dia" : "dias"}`,
			selo: seloDe(atual.tempoAprovacao, m.tempo, "dias"),
			delta: variacao(atual.tempoAprovacao, anterior.tempoAprovacao),
			maiorMelhor: false,
			deltaUnidade: "dias",
		},
	];

	const meses = seisMeses(per.atual.fim).map((p) => ({ mes: mesCurto(p.inicio), r: resumir(criativos, p) }));
	const graficos = {
		pontualidade: meses.map((x) => ({ mes: x.mes, valor: x.r.pontualidade })),
		refacao: meses.map((x) => ({ mes: x.mes, valor: x.r.refacao })),
		metaPontualidade: m.pontualidade,
		metaRefacao: m.refacao,
	};

	const linha = (nome: string, r: Resumo, extra: string, id: string) => ({
		id,
		nome,
		entregues: r.entregues,
		pontualidade: r.pontualidade,
		refacao: r.refacao,
		atrasoMedio: r.atrasoMedio ?? (r.entregues ? 0 : null),
		extra,
	});
	const fmtDias = (d: number | null) =>
		d === null ? "—" : `${String(d).replace(".", ",")} ${d <= 1 && d > -1 ? "dia" : "dias"}`;

	const porCliente = clientes
		.filter((c) => !filtros.clienteId || c.id === filtros.clienteId)
		.map((c) => {
			const r = resumir(
				criativos.filter((x) => x.clienteId === c.id),
				per.atual,
			);
			return linha(c.nome, r, fmtDias(r.tempoAprovacao), c.id);
		})
		.filter((l) => l.entregues > 0 || l.id === filtros.clienteId);

	const cargaDe = new Map((carga?.pessoas ?? []).map((p) => [p.id, p]));
	const fmtH = (h: number) => `${String(Math.round(h * 10) / 10).replace(".", ",")}h`;
	const porPessoa = pessoas
		.filter((p) => (veTodos ? !filtros.pessoaId || p.id === filtros.pessoaId : p.id === ator.membroId))
		.map((p) => {
			const meus = criativos.filter((c) => participantes(c).has(p.id));
			const r = resumir(meus, per.atual);
			const cg = cargaDe.get(p.id);
			return {
				...linha(p.apelido || p.nome, r, cg ? `${fmtH(cg.horas)} / ${fmtH(cg.capacidade)}` : "—", p.id),
				ativo: p.ativo,
			};
		})
		.filter((l) => l.entregues > 0 || l.id === filtros.pessoaId)
		.map(({ ativo: _, ...l }) => l);

	return {
		filtros,
		veTodos,
		titulo: per.titulo,
		vs: per.vs,
		kpis,
		graficos,
		porCliente,
		porPessoa,
		fases: tempoPorFase(criativos, per.atual),
		motivos: motivos(decisoes, per.atual),
		metas: { pontualidade: m.pontualidade, refacao: m.refacao },
		opcoes: {
			clientes: clientes
				.filter((c) => c.status !== "arquivado" || c.id === filtros.clienteId)
				.map(({ id, nome }) => ({ id, nome })),
			pessoas: pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.apelido || p.nome })),
		},
	};
}
export type PainelIndicadores = Awaited<ReturnType<typeof painelDeIndicadores>>;
