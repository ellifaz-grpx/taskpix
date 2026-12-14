"use client";

import { Download } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectFiltro } from "@/components/ui/campos";
import type { PainelIndicadores } from "@/lib/indicadores";
import { PERIODOS, SELOS } from "@/lib/indicadores-comum";
import { cn } from "@/lib/utils";

const num = (v: number) => String(v).replace(".", ",");
const dias = (v: number) => `${num(v)} ${Math.abs(v) <= 1 ? "dia" : "dias"}`;
const fmt = (v: number | null, unidade: string) =>
	v === null ? "—" : unidade === "%" ? `${v}%` : unidade === "dias" ? dias(v) : num(v);

type Kpi = PainelIndicadores["kpis"][number];
type Linha = PainelIndicadores["porCliente"][number];

function Variacao({ k, vs }: { k: Kpi; vs: string }) {
	if (k.delta === null) return <span className="text-suave">sem comparação com {vs}</span>;
	if (k.delta === 0) return <span className="text-suave">igual a {vs}</span>;
	const bom = k.delta > 0 === k.maiorMelhor;
	const quanto =
		k.deltaUnidade === "pontos"
			? `${num(Math.abs(k.delta))} ${Math.abs(k.delta) === 1 ? "ponto" : "pontos"}`
			: k.deltaUnidade === "dias"
				? dias(Math.abs(k.delta))
				: num(Math.abs(k.delta));
	return (
		<span className={bom ? "text-[#166534]" : "text-[#B91C1C]"}>
			{k.delta > 0 ? "↑" : "↓"} {quanto} vs {vs}
		</span>
	);
}

function CartaoKpi({ k, vs }: { k: Kpi; vs: string }) {
	const s = k.selo ? SELOS[k.selo] : null;
	return (
		<div className="flex flex-col gap-1.5 rounded-2xl border border-borda bg-cartao p-4 lg:p-5">
			<span className="text-[13px] text-texto-3">{k.nome}</span>
			<span className="font-bold text-[26px] text-texto tabular-nums leading-tight tracking-tight lg:text-[30px]">
				{fmt(k.valor, k.unidade)}
			</span>
			<span className="flex flex-wrap items-center gap-1.5 text-xs">
				{s && (
					<span className="rounded-md px-1.5 py-0.5 font-medium" style={{ background: s.bg, color: s.fg }}>
						{s.nome}
					</span>
				)}
				<span className="text-suave">{k.meta}</span>
			</span>
			<span className="hidden text-xs lg:block">
				<Variacao k={k} vs={vs} />
			</span>
		</div>
	);
}

/** Barras verticais por mês, com a linha da meta. Uma série só: sem legenda; valores escritos sobre as barras. */
function GraficoMensal({
	titulo,
	sub,
	dados,
	meta,
	escala,
	cor,
	corClara,
}: {
	titulo: string;
	sub: string;
	dados: { mes: string; valor: number | null }[];
	meta: number;
	escala: number;
	cor: string;
	corClara: string;
}) {
	const descricao = `${titulo}: ${dados.map((d) => `${d.mes} ${d.valor === null ? "sem dados" : `${d.valor}%`}`).join(", ")}. Meta de ${meta}%.`;
	return (
		<section className="flex flex-col gap-4 rounded-2xl border border-borda bg-cartao p-5">
			<div>
				<h2 className="font-semibold text-[15px] text-texto">{titulo}</h2>
				<p className="text-suave text-xs">{sub}</p>
			</div>
			<figure aria-label={descricao}>
				<div className="relative h-40 border-borda border-b">
					<div className="absolute top-5 right-12 bottom-0 left-0">
						<div
							className="pointer-events-none absolute inset-x-0 z-10 border-texto-3 border-t border-dashed"
							style={{ bottom: `${(Math.min(meta, escala) / escala) * 100}%` }}
						>
							<span className="-right-12 -translate-y-1/2 absolute top-0 w-11 text-right text-[11px] text-texto-3 leading-tight">
								meta {meta}%
							</span>
						</div>
						<div className="flex h-full items-end gap-2">
							{dados.map((d, i) => {
								const ultimo = i === dados.length - 1;
								const h = d.valor === null ? 0 : (Math.min(d.valor, escala) / escala) * 100;
								return (
									<div
										key={d.mes}
										className="group flex h-full flex-1 justify-center"
										title={`${d.mes}: ${d.valor === null ? "sem dados" : `${d.valor}%`}`}
									>
										<div className="relative flex h-full w-full max-w-10 items-end">
											<div
												className="relative w-full rounded-t-[4px] transition-opacity group-hover:opacity-80"
												style={{ height: `${h}%`, minHeight: d.valor ? 2 : 0, background: ultimo ? cor : corClara }}
											>
												<span
													className={cn(
														"-top-4 -translate-x-1/2 absolute left-1/2 z-20 bg-cartao px-0.5 text-[11px] tabular-nums leading-none",
														ultimo ? "font-semibold text-texto" : "text-texto-3",
													)}
												>
													{d.valor === null ? "—" : `${d.valor}%`}
												</span>
											</div>
										</div>
									</div>
								);
							})}
						</div>
					</div>
				</div>
				<div className="mt-1.5 mr-12 flex gap-2">
					{dados.map((d) => (
						<span key={d.mes} className="flex-1 text-center text-[11px] text-suave">
							{d.mes}
						</span>
					))}
				</div>
			</figure>
		</section>
	);
}

function Barras({
	itens,
	cor,
	rotuloValor,
}: {
	itens: { nome: string; valor: number; destaque?: boolean; nota?: string }[];
	cor: string;
	rotuloValor: (v: number) => string;
}) {
	const max = Math.max(1, ...itens.map((i) => i.valor));
	return (
		<ul className="flex flex-col gap-3">
			{itens.map((i) => (
				<li key={i.nome} className="flex flex-col gap-1" title={`${i.nome}: ${rotuloValor(i.valor)}`}>
					<span className="flex items-baseline justify-between gap-3 text-[13px]">
						<span className={cn("text-texto-2", i.destaque && "font-semibold text-texto")}>
							{i.nome}
							{i.nota && (
								<span className="ml-2 rounded bg-[#FFF7ED] px-1.5 py-0.5 font-medium text-[#9A3412] text-[11px]">
									{i.nota}
								</span>
							)}
						</span>
						<span className={cn("tabular-nums text-texto-2", i.destaque && "font-semibold text-texto")}>
							{rotuloValor(i.valor)}
						</span>
					</span>
					<span className="h-2 w-full rounded-full bg-fundo">
						<span
							className="block h-2 rounded-full"
							style={{ width: `${(i.valor / max) * 100}%`, background: cor, opacity: i.destaque ? 1 : 0.7 }}
						/>
					</span>
				</li>
			))}
		</ul>
	);
}

export function TelaIndicadores({ painel }: { painel: PainelIndicadores }) {
	const router = useRouter();
	const caminho = usePathname();
	const [visao, setVisao] = useState<"cliente" | "pessoa">("cliente");
	const { filtros } = painel;
	const linhas: Linha[] = visao === "cliente" ? painel.porCliente : painel.porPessoa;
	const colExtra = visao === "cliente" ? "Aprovação do cliente" : "Carga da semana";

	function filtrar(k: "periodo" | "cliente" | "pessoa", v: string) {
		const q = new URLSearchParams();
		const atual = {
			periodo: filtros.periodo,
			cliente: filtros.clienteId ?? "",
			pessoa: painel.veTodos ? (filtros.pessoaId ?? "") : "",
		};
		const novo = { ...atual, [k]: v };
		for (const [c, x] of Object.entries(novo)) if (x && !(c === "periodo" && x === "mes")) q.set(c, x);
		router.replace(q.size ? `${caminho}?${q}` : caminho, { scroll: false });
	}

	function exportar() {
		const cab = [
			visao === "cliente" ? "Cliente" : "Pessoa",
			"Entregues",
			"Pontualidade (%)",
			"Refação (%)",
			"Atraso médio (dias)",
			colExtra,
		];
		const cel = (v: string | number | null) => {
			const t = v === null ? "" : String(v);
			return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
		};
		const corpo = linhas.map((l) =>
			[l.nome, l.entregues, l.pontualidade, l.refacao, l.atrasoMedio === null ? null : num(l.atrasoMedio), l.extra]
				.map(cel)
				.join(";"),
		);
		const csv = `﻿${[cab.join(";"), ...corpo].join("\n")}`;
		const a = document.createElement("a");
		a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
		a.download = `indicadores-${visao === "cliente" ? "por-cliente" : "por-pessoa"}-${filtros.periodo}.csv`;
		a.click();
		URL.revokeObjectURL(a.href);
	}

	const fora = (l: Linha) => ({
		p: l.pontualidade !== null && l.pontualidade < painel.metas.pontualidade,
		r: l.refacao !== null && l.refacao > painel.metas.refacao,
	});
	const gargalo = painel.fases.find((f) => f.gargalo);

	return (
		<div className="mx-auto flex max-w-[1400px] flex-col gap-5 lg:gap-6">
			<header className="flex flex-col gap-4">
				<div>
					<p className="text-sm text-texto-3">{painel.titulo}</p>
					<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">Indicadores</h1>
				</div>
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
					<SelectFiltro rotulo="Período" value={filtros.periodo} onChange={(e) => filtrar("periodo", e.target.value)}>
						{PERIODOS.map((p) => (
							<option key={p.id} value={p.id}>
								{p.nome}
							</option>
						))}
					</SelectFiltro>
					<SelectFiltro
						rotulo="Cliente"
						value={filtros.clienteId ?? ""}
						onChange={(e) => filtrar("cliente", e.target.value)}
						className="max-w-48"
					>
						<option value="">Todos</option>
						{painel.opcoes.clientes.map((c) => (
							<option key={c.id} value={c.id}>
								{c.nome}
							</option>
						))}
					</SelectFiltro>
					{painel.veTodos && (
						<SelectFiltro
							rotulo="Pessoa"
							value={filtros.pessoaId ?? ""}
							onChange={(e) => filtrar("pessoa", e.target.value)}
							className="max-w-40"
						>
							<option value="">Todas</option>
							{painel.opcoes.pessoas.map((p) => (
								<option key={p.id} value={p.id}>
									{p.nome}
								</option>
							))}
						</SelectFiltro>
					)}
					<Button variant="outline" size="sm" className="ml-auto max-lg:hidden" onClick={exportar}>
						<Download className="size-4" /> Exportar
					</Button>
				</div>
				{!painel.veTodos && <p className="text-sm text-texto-3">Mostrando os criativos em que você trabalhou.</p>}
			</header>

			<section aria-label="Resumo" className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4 xl:grid-cols-6">
				{painel.kpis.map((k) => (
					<CartaoKpi key={k.id} k={k} vs={painel.vs} />
				))}
			</section>

			<div className="grid gap-4 lg:grid-cols-2">
				<GraficoMensal
					titulo="Pontualidade por mês"
					sub="quanto mais alto, melhor"
					dados={painel.graficos.pontualidade}
					meta={painel.graficos.metaPontualidade}
					escala={100}
					cor="#0F766E"
					corClara="#99F6E4"
				/>
				<div className="max-lg:hidden">
					<GraficoMensal
						titulo="Refação por mês"
						sub="quanto mais baixo, melhor"
						dados={painel.graficos.refacao}
						meta={painel.graficos.metaRefacao}
						escala={Math.max(30, ...painel.graficos.refacao.map((d) => d.valor ?? 0))}
						cor="#EA580C"
						corClara="#FDBA74"
					/>
				</div>
			</div>

			<section className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h2 className="font-semibold text-[15px] text-texto">Detalhamento</h2>
					{painel.veTodos && (
						<div role="tablist" aria-label="Detalhar por" className="flex rounded-lg bg-fundo p-0.5 text-[13px]">
							{(
								[
									["cliente", "Por cliente"],
									["pessoa", "Por pessoa"],
								] as const
							).map(([id, nome]) => (
								<button
									key={id}
									type="button"
									role="tab"
									aria-selected={visao === id}
									onClick={() => setVisao(id)}
									className={cn(
										"rounded-md px-3 py-1.5",
										visao === id ? "bg-cartao font-semibold text-texto shadow-sm" : "text-texto-3",
									)}
								>
									{nome}
								</button>
							))}
						</div>
					)}
				</div>
				{linhas.length === 0 ? (
					<p className="py-6 text-center text-sm text-suave">Nenhum criativo entregue no período.</p>
				) : (
					<>
						<table className="w-full text-sm max-lg:hidden">
							<thead>
								<tr className="border-borda border-b text-left text-suave text-xs">
									<th className="py-2 pr-3 font-normal">{visao === "cliente" ? "Cliente" : "Pessoa"}</th>
									<th className="py-2 pr-3 text-right font-normal">Entregues</th>
									<th className="py-2 pr-3 text-right font-normal">Pontualidade</th>
									<th className="py-2 pr-3 text-right font-normal">Refação</th>
									<th className="py-2 pr-3 text-right font-normal">Atraso médio</th>
									<th className="py-2 text-right font-normal">{colExtra}</th>
								</tr>
							</thead>
							<tbody>
								{linhas.map((l) => {
									const f = fora(l);
									return (
										<tr key={l.id} className="border-borda border-b last:border-0">
											<td className="py-3 pr-3 font-medium text-texto">{l.nome}</td>
											<td className="py-3 pr-3 text-right tabular-nums">{l.entregues}</td>
											<td className={cn("py-3 pr-3 text-right tabular-nums", f.p && "font-semibold text-[#9A3412]")}>
												{fmt(l.pontualidade, "%")}
											</td>
											<td className={cn("py-3 pr-3 text-right tabular-nums", f.r && "font-semibold text-[#9A3412]")}>
												{fmt(l.refacao, "%")}
											</td>
											<td className="py-3 pr-3 text-right tabular-nums">{fmt(l.atrasoMedio, "dias")}</td>
											<td className="py-3 text-right text-texto-2 tabular-nums">{l.extra}</td>
										</tr>
									);
								})}
							</tbody>
						</table>
						<ul className="flex flex-col gap-2 lg:hidden">
							{linhas.map((l) => {
								const f = fora(l);
								return (
									<li key={l.id} className="rounded-xl border border-borda px-3.5 py-3">
										<span className="block font-semibold text-[15px] text-texto">{l.nome}</span>
										<span className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-texto-3">
											<span>{l.entregues} entregues</span>
											<span className={cn(f.p && "font-semibold text-[#9A3412]")}>
												{fmt(l.pontualidade, "%")} no prazo
											</span>
											<span className={cn(f.r && "font-semibold text-[#9A3412]")}>{fmt(l.refacao, "%")} refação</span>
										</span>
									</li>
								);
							})}
						</ul>
					</>
				)}
				<p className="text-suave text-xs">
					Em laranja: fora da meta (pontualidade abaixo de {painel.metas.pontualidade}%, refação acima de{" "}
					{painel.metas.refacao}%).
					{visao === "pessoa" && " Cada criativo conta para todas as pessoas que trabalharam nele."}
				</p>
			</section>

			<div className="grid gap-4 lg:grid-cols-2">
				<section className="flex flex-col gap-4 rounded-2xl border border-borda bg-cartao p-5 max-lg:hidden">
					<div>
						<h2 className="font-semibold text-[15px] text-texto">Onde o tempo vai</h2>
						<p className="text-suave text-xs">Dias médios em cada fase, por criativo</p>
					</div>
					<Barras
						itens={painel.fases.map((f) => ({
							nome: f.nome,
							valor: f.dias,
							destaque: f.gargalo,
							nota: f.gargalo ? "gargalo" : undefined,
						}))}
						cor="#0F766E"
						rotuloValor={dias}
					/>
					{gargalo?.id === "aprovacao" && (
						<p className="text-[13px] text-texto-3">
							A espera pela aprovação do cliente é a etapa mais longa. Lembretes automáticos no portal podem encurtar
							esse tempo.
						</p>
					)}
				</section>
				<section className="flex flex-col gap-4 rounded-2xl border border-borda bg-cartao p-5">
					<div>
						<h2 className="font-semibold text-[15px] text-texto">Por que refazemos</h2>
						<p className="text-suave text-xs">Motivo marcado em cada pedido de ajuste</p>
					</div>
					{painel.motivos.length ? (
						<Barras
							itens={painel.motivos.map((m) => ({ nome: m.nome, valor: m.pct }))}
							cor="#EA580C"
							rotuloValor={(v) => `${v}%`}
						/>
					) : (
						<p className="py-4 text-center text-sm text-suave">Nenhum pedido de ajuste no período.</p>
					)}
				</section>
			</div>
		</div>
	);
}
