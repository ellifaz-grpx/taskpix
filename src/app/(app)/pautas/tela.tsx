"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AvisoCliente, COR_FASE, LegendaFases } from "@/components/producao/visual";
import { SelectFiltro } from "@/components/ui/campos";
import { FASES, type Fase, ROTULO_FASE } from "@/lib/fluxo";
import { dataCurta, deIso, isoDoDia, plural } from "@/lib/formato";
import type { PautaDoKanban } from "@/lib/pautas";
import { cn } from "@/lib/utils";

/** Kanban macro: cada pauta na fase do criativo mais atrasado, com a distribuição dos criativos por fase. */
export function TelaPautas({ pautas }: { pautas: PautaDoKanban[] }) {
	const [busca, setBusca] = useState("");
	const [cliente, setCliente] = useState("todos");
	const [faseCelular, setFaseCelular] = useState<Fase>("planejamento");
	const hoje = isoDoDia(new Date());
	const q = busca.trim().toLowerCase();
	const visiveis = pautas.filter(
		(p) =>
			(cliente === "todos" || p.clienteId === cliente) &&
			(!q || `${p.titulo} ${p.cliente} ${p.projeto}`.toLowerCase().includes(q)),
	);
	const clientes = useMemo(
		() =>
			[...new Map(pautas.map((p) => [p.clienteId, p.cliente])).entries()].sort((a, b) =>
				a[1].localeCompare(b[1], "pt-BR"),
			),
		[pautas],
	);
	const atrasadas = visiveis.filter((p) => !!p.prazo && p.prazo < hoje).length;

	return (
		<div className="mx-auto flex max-w-[1400px] flex-col gap-5">
			<section className="rounded-2xl border border-borda bg-cartao">
				<div className="flex flex-col gap-5 border-borda border-b px-4 pt-5 pb-4 lg:px-8 lg:pt-7 lg:pb-5">
					<div className="flex flex-col gap-1.5">
						<p className="text-[13px] text-suave">
							{plural(visiveis.length, "pauta ativa", "pautas ativas")} · {plural(atrasadas, "atrasada", "atrasadas")} ·
							cada pauta fica na fase do criativo mais atrasado
						</p>
						<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">Pautas</h1>
					</div>
					<div className="flex flex-wrap items-center gap-2.5">
						<label className="flex h-10 min-w-0 flex-[1_1_240px] items-center gap-2 rounded-[10px] border border-input px-3 text-suave sm:max-w-[360px]">
							<Search className="size-4 shrink-0" aria-hidden />
							<span className="sr-only">Buscar</span>
							<input
								value={busca}
								onChange={(e) => setBusca(e.target.value)}
								placeholder="Buscar pauta, projeto ou cliente"
								className="min-w-0 flex-1 bg-transparent text-sm text-texto outline-none placeholder:text-suave"
							/>
						</label>
						<SelectFiltro rotulo="Cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}>
							<option value="todos">Todos</option>
							{clientes.map(([id, nome]) => (
								<option key={id} value={id}>
									{nome}
								</option>
							))}
						</SelectFiltro>
						<span className="hidden flex-1 xl:block" />
						<Link href="/criativos" className="font-medium text-[13px] text-destaque">
							Ver por passo, em Criativos →
						</Link>
					</div>
					<div role="radiogroup" aria-label="Fase" className="relative -mb-1 flex gap-1.5 overflow-x-auto lg:hidden">
						{FASES.map((f) => {
							const on = faseCelular === f;
							return (
								<label
									key={f}
									className={cn(
										"flex h-9 shrink-0 cursor-pointer items-center rounded-full border px-3 font-medium text-[13px]",
										on ? "border-texto bg-texto text-white" : "border-input bg-cartao text-texto-2",
									)}
								>
									<input type="radio" name="fase" className="sr-only" checked={on} onChange={() => setFaseCelular(f)} />
									{ROTULO_FASE[f]} · {visiveis.filter((p) => p.fase === f).length}
								</label>
							);
						})}
					</div>
				</div>
				<div className="grid gap-4 px-3 pt-4 pb-5 lg:grid-cols-4 lg:px-8 lg:pt-6 lg:pb-8">
					{FASES.map((f) => {
						const daFase = visiveis.filter((p) => p.fase === f);
						return (
							<section
								key={f}
								aria-label={ROTULO_FASE[f]}
								className={cn(
									"flex min-w-0 flex-col gap-2.5 rounded-xl bg-fundo p-2.5",
									f !== faseCelular && "max-lg:hidden",
								)}
							>
								<h2 className="flex items-center gap-2 px-1 pt-0.5 font-semibold text-sm">
									<span className={cn("size-2 rounded-full", COR_FASE[f].ponto)} aria-hidden />
									{ROTULO_FASE[f]}
									<span className="font-normal text-suave">{daFase.length}</span>
								</h2>
								{daFase.length === 0 && <p className="px-1 py-6 text-center text-suave text-xs">Nenhuma pauta aqui.</p>}
								{daFase.map((p) => (
									<CartaoPauta key={p.id} p={p} atrasada={!!p.prazo && p.prazo < hoje} />
								))}
							</section>
						);
					})}
				</div>
				<LegendaFases className="px-4 pb-5 lg:px-8" />
			</section>
		</div>
	);
}

function CartaoPauta({ p, atrasada }: { p: PautaDoKanban; atrasada: boolean }) {
	const ativos = p.criativos - p.publicados;
	const descricao = `${FASES.map((f) => `${ROTULO_FASE[f]}: ${p.porFase[f]}`).join(", ")}, publicados: ${p.publicados}`;
	return (
		<article className="relative rounded-xl border border-borda bg-cartao p-3.5 shadow-xs hover:border-borda-forte">
			<h3 className="font-semibold text-sm leading-snug">
				<Link href={`/pautas/${p.id}`} className="after:absolute after:inset-0">
					{p.titulo}
				</Link>
			</h3>
			<p className="mt-0.5 text-suave text-xs leading-snug">
				{p.cliente} <AvisoCliente status={p.statusCliente} /> · {p.projeto}
			</p>
			{p.status === "aguardando_direcao" && (
				<span className="mt-1.5 inline-block rounded bg-erro-bg px-1.5 font-semibold text-[11px] text-erro">
					Aguardando Direção
				</span>
			)}
			{p.criativos > 0 ? (
				<>
					<div className="mt-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={descricao}>
						{FASES.map((f) =>
							p.porFase[f] ? <span key={f} className={COR_FASE[f].ponto} style={{ flex: p.porFase[f] }} /> : null,
						)}
						{p.publicados > 0 && <span className="bg-texto" style={{ flex: p.publicados }} />}
					</div>
					<p className="mt-1.5 text-texto-3 text-xs">
						{plural(p.criativos, "criativo", "criativos")}
						{p.publicados > 0 && ` · ${plural(p.publicados, "publicado", "publicados")}`}
						{p.atrasados > 0 && (
							<span className="font-semibold text-erro"> · {plural(p.atrasados, "atrasado", "atrasados")}</span>
						)}
					</p>
				</>
			) : (
				<p className="mt-2 text-texto-3 text-xs">Sem criativos ainda</p>
			)}
			<div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
				<span className="truncate text-texto-3">{ativos > 0 ? p.pessoas.slice(0, 3).join(", ") : ""}</span>
				<span className={cn("shrink-0 tabular-nums", atrasada ? "font-semibold text-erro" : "text-texto-3")}>
					{p.prazo ? `Prazo ${dataCurta(deIso(p.prazo))}` : "Sem prazo"}
				</span>
			</div>
		</article>
	);
}
