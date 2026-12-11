"use client";

import { CalendarDays, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EtiquetaStatus, Iniciais, LogoCliente, TextoSaude } from "@/components/clientes/visual";
import { BotaoLixeira } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { SelectFiltro } from "@/components/ui/campos";
import type { LinhaCliente } from "@/lib/clientes";
import type { StatusCliente } from "@/lib/fluxo";
import { dataComAno, plural } from "@/lib/formato";
import { cn } from "@/lib/utils";
import * as acoes from "./acoes";

type Filtro = "todos" | StatusCliente | "vencendo" | "excluidos";

const BLOCOS: { id: Filtro; nome: string; cor: string }[] = [
	{ id: "todos", nome: "Todos", cor: "text-texto" },
	{ id: "ativo", nome: "Ativos", cor: "text-cliente-ativo" },
	{ id: "inadimplente", nome: "Inadimplentes", cor: "text-cliente-inadimplente" },
	{ id: "bloqueado", nome: "Bloqueados", cor: "text-texto" },
	{ id: "alerta", nome: "Em alerta", cor: "text-cliente-alerta" },
	{ id: "arquivado", nome: "Arquivados", cor: "text-cliente-arquivado" },
];

const NOME_FILTRO: Record<Filtro, string> = {
	todos: "",
	ativo: "ativos",
	inadimplente: "inadimplentes",
	bloqueado: "bloqueados",
	alerta: "em alerta",
	arquivado: "arquivados",
	vencendo: "com contrato vencendo em 60 dias",
	excluidos: "na lixeira",
};

const FILTROS = new Set<string>(Object.keys(NOME_FILTRO));

function falta(l: LinhaCliente) {
	if (l.diasParaVencer === null) return null;
	if (l.status === "arquivado" || l.diasParaVencer < 0) return { texto: "encerrado", forte: false };
	if (l.vencendo) return { texto: `vence em ${plural(l.diasParaVencer, "dia", "dias")}`, forte: true };
	const meses = Math.round(l.diasParaVencer / 30);
	return { texto: `faltam ${plural(meses, "mês", "meses")}`, forte: false };
}

export function TelaClientes({
	linhas,
	nichos,
	podeCriar,
	podeExcluir,
	veContratos,
	filtroInicial,
}: {
	linhas: LinhaCliente[];
	nichos: string[];
	podeCriar: boolean;
	podeExcluir: boolean;
	veContratos: boolean;
	filtroInicial: string;
}) {
	const [filtro, setFiltro] = useState<Filtro>(FILTROS.has(filtroInicial) ? (filtroInicial as Filtro) : "todos");
	const [nicho, setNicho] = useState("todos");
	const [busca, setBusca] = useState("");

	const q = busca.trim().toLowerCase();
	const q2 = q.replace(/\D/g, "");
	const router = useRouter();
	const naLixeira = linhas.filter((l) => l.excluidoEm);
	const ativos = linhas.filter((l) => !l.excluidoEm);
	const visiveis = (filtro === "excluidos" ? naLixeira : ativos).filter(
		(l) =>
			(filtro === "todos" || filtro === "excluidos" || (filtro === "vencendo" ? l.vencendo : l.status === filtro)) &&
			(nicho === "todos" || l.nicho === nicho) &&
			(!q || l.busca.includes(q) || (q2.length >= 3 && l.busca.includes(q2))),
	);
	const conta = (f: Filtro) => (f === "todos" ? ativos.length : ativos.filter((l) => l.status === f).length);
	const vencendo = ativos.filter((l) => l.vencendo);

	async function restaurar(l: LinhaCliente) {
		const r = await acoes.restaurarCliente(l.id);
		if (!r.ok) return void toast.error(r.erro);
		toast(`${l.nome} restaurado, com os projetos que foram junto`);
		router.refresh();
	}

	const lixeira = (l: LinhaCliente) =>
		!podeExcluir ? null : l.excluidoEm ? (
			<Button size="sm" variant="outline" onClick={() => restaurar(l)}>
				Restaurar
			</Button>
		) : (
			<BotaoLixeira
				rotulo={`Excluir ${l.nome}`}
				titulo={`Excluir ${l.nome}?`}
				descricao={
					l.projetosAtivos
						? `O cliente e ${plural(l.projetosAtivos, "projeto", "projetos")} dele vão para a lixeira. Dá para restaurar por 30 dias.`
						: "O cliente vai para a lixeira. Dá para restaurar por 30 dias."
				}
				aviso={`${l.nome} foi para a lixeira.`}
				excluir={() => acoes.excluirCliente(l.id)}
				restaurar={() => acoes.restaurarCliente(l.id)}
			/>
		);
	const temAcoes = podeCriar || podeExcluir;
	const botoes = (l: LinhaCliente, className?: string) =>
		temAcoes && (
			<span className={cn("flex shrink-0 items-center gap-0.5", className)}>
				{podeCriar && !l.excluidoEm && (
					<Link
						href={`/clientes/${l.id}`}
						aria-label={`Editar ${l.nome}`}
						title={`Editar ${l.nome}`}
						className="inline-flex items-center rounded-lg p-2 text-suave hover:bg-destaque-bg hover:text-destaque"
					>
						<Pencil className="size-4" />
					</Link>
				)}
				{lixeira(l)}
			</span>
		);
	const titulo = `${plural(visiveis.length, "cliente", "clientes")}${NOME_FILTRO[filtro] ? ` ${NOME_FILTRO[filtro]}` : ""}`;

	return (
		<div className="mx-auto flex max-w-[1240px] flex-col gap-5">
			<div className="flex flex-wrap items-end justify-between gap-4 md:px-2">
				<div className="flex flex-col gap-1.5">
					<p className="text-[13px] text-suave">Carteira da agência</p>
					<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">Clientes</h1>
				</div>
				{podeCriar && (
					<Button asChild>
						<Link href="/clientes/novo">+ Novo cliente</Link>
					</Button>
				)}
			</div>

			<div role="radiogroup" aria-label="Filtrar clientes" className="grid grid-cols-3 gap-2 md:grid-cols-6 md:gap-3">
				{BLOCOS.map((b) => {
					const on = filtro === b.id;
					return (
						<label
							key={b.id}
							className={cn(
								"cursor-pointer has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
								"flex min-w-0 flex-col gap-1 rounded-[14px] border bg-cartao px-3 py-3 text-left md:px-[18px] md:py-4",
								on ? "border-texto ring-1 ring-texto" : "border-borda",
							)}
						>
							<input
								type="radio"
								name="filtro-clientes"
								className="sr-only"
								checked={on}
								onChange={() => {}}
								onClick={() => setFiltro(on ? "todos" : b.id)}
							/>
							<span className={cn("font-bold text-[26px] tabular-nums md:text-[30px]", b.cor)}>{conta(b.id)}</span>
							<span className="truncate text-[12px] text-texto-3 md:text-[13px]">{b.nome}</span>
						</label>
					);
				})}
			</div>

			{veContratos && vencendo.length > 0 && (
				<div
					role="status"
					className="flex flex-wrap items-center gap-3.5 rounded-[14px] border border-erro-borda bg-erro-bg px-[18px] py-3.5 text-[#7F1D1D] text-sm"
				>
					<CalendarDays className="size-[18px] flex-none text-erro" aria-hidden />
					<span className="min-w-[240px] flex-1">
						<strong className="font-semibold">
							{vencendo.length === 1
								? "1 contrato vence nos próximos 60 dias:"
								: `${vencendo.length} contratos vencem nos próximos 60 dias:`}
						</strong>{" "}
						{vencendo.map((l) => `${l.nome} (${plural(l.diasParaVencer ?? 0, "dia", "dias")})`).join(", ")}
					</span>
					<button
						type="button"
						onClick={() => setFiltro("vencendo")}
						className="h-[34px] rounded-lg border border-[#FCA5A5] bg-cartao px-3.5 font-semibold text-[#991B1B] text-[13px]"
					>
						Ver contratos
					</button>
				</div>
			)}

			<main className="flex flex-col rounded-2xl border border-borda bg-cartao">
				<div className="flex flex-wrap items-center gap-2.5 border-borda border-b px-5 py-4">
					<h2 className="font-semibold text-[15px]">{titulo}</h2>
					<span className="flex-1" />
					<label htmlFor="buscaCli" className="sr-only">
						Buscar cliente
					</label>
					<input
						id="buscaCli"
						type="search"
						value={busca}
						onChange={(e) => setBusca(e.target.value)}
						placeholder="Buscar cliente, CNPJ ou contato"
						className="h-9 w-full rounded-lg border border-borda-forte px-3 text-[13px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30 sm:w-60"
					/>
					<SelectFiltro rotulo="Status" value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
						<option value="todos">Todos</option>
						<option value="ativo">Ativos</option>
						<option value="inadimplente">Inadimplentes</option>
						<option value="bloqueado">Bloqueados</option>
						<option value="alerta">Em alerta</option>
						<option value="arquivado">Arquivados</option>
						{veContratos && <option value="vencendo">Contrato vence em 60 dias</option>}
						{podeExcluir && <option value="excluidos">Na lixeira ({naLixeira.length})</option>}
					</SelectFiltro>
					<SelectFiltro rotulo="Nicho" value={nicho} onChange={(e) => setNicho(e.target.value)}>
						<option value="todos">Todos</option>
						{nichos.map((n) => (
							<option key={n}>{n}</option>
						))}
					</SelectFiltro>
				</div>

				{/* Computador: tabela */}
				<div className="hidden overflow-x-auto px-5 pt-3 pb-5 lg:block">
					<div className="flex min-w-[1040px] flex-col gap-1">
						<div
							className={cn(
								"grid grid-cols-[minmax(0,1fr)_130px_110px_100px_150px_120px_170px] gap-3.5 px-3.5 py-2 text-suave text-xs",
								temAcoes && "pr-24",
							)}
						>
							<span>Cliente</span>
							<span>Status</span>
							<span>Projetos ativos</span>
							<span>Saúde</span>
							<span>{veContratos ? "Contrato até" : ""}</span>
							<span>Responsável</span>
							<span>Contato principal</span>
						</div>
						{visiveis.map((l) => {
							const f = falta(l);
							return (
								<div key={l.id} className="relative">
									<Link
										href={`/clientes/${l.id}`}
										className={cn(
											"grid grid-cols-[minmax(0,1fr)_130px_110px_100px_150px_120px_170px] items-center gap-3.5 rounded-xl border border-[#F0EFEC] px-3.5 py-3 text-sm hover:bg-fundo",
											temAcoes && "pr-24",
											(l.status === "arquivado" || l.excluidoEm) && "opacity-60",
										)}
									>
										<span className="flex min-w-0 items-center gap-3">
											<LogoCliente nome={l.nome} logoUrl={l.logoUrl} />
											<span className="flex min-w-0 flex-col gap-0.5">
												<span className="truncate font-semibold">{l.nome}</span>
												<span className="truncate text-suave text-xs">
													{[l.nicho, l.tamanho].filter(Boolean).join(" · ") || "—"}
												</span>
											</span>
										</span>
										<EtiquetaStatus status={l.status} className="justify-self-start" />
										<span className="text-texto-2">
											<strong className="font-semibold text-texto">{l.projetosAtivos}</strong>{" "}
											{l.projetosAtivos === 1 ? "projeto" : "projetos"}
										</span>
										<span className="justify-self-start">
											<TextoSaude saude={l.saude} />
										</span>
										<span className="flex flex-col gap-0.5">
											{veContratos && l.contratoFim ? (
												<>
													<span className="tabular-nums">{dataComAno(l.contratoFim)}</span>
													{f && (
														<span className={cn("text-xs", f.forte ? "font-semibold text-erro" : "text-suave")}>
															{f.texto}
														</span>
													)}
												</>
											) : (
												<span className="text-suave">{veContratos ? "Sem contrato" : ""}</span>
											)}
										</span>
										<span className="flex min-w-0 items-center gap-2 text-texto-2">
											{l.responsavel ? (
												<>
													<Iniciais nome={l.responsavel} />
													<span className="truncate">{l.responsavel}</span>
												</>
											) : (
												<span className="text-suave">—</span>
											)}
										</span>
										<span className="flex min-w-0 flex-col gap-0.5">
											<span className="truncate">{l.contato?.nome ?? "—"}</span>
											{l.contato?.cargo && <span className="truncate text-suave text-xs">{l.contato.cargo}</span>}
										</span>
									</Link>
									{botoes(l, "absolute top-1/2 right-3 -translate-y-1/2")}
								</div>
							);
						})}
					</div>
				</div>

				{/* Celular e tablet: cartões */}
				<ul className="flex flex-col divide-y divide-borda lg:hidden">
					{visiveis.map((l) => {
						const f = falta(l);
						return (
							<li key={l.id} className="flex items-center pr-3">
								<Link
									href={`/clientes/${l.id}`}
									className={cn(
										"flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5",
										(l.status === "arquivado" || l.excluidoEm) && "opacity-60",
									)}
								>
									<LogoCliente nome={l.nome} logoUrl={l.logoUrl} />
									<span className="flex min-w-0 flex-1 flex-col gap-1">
										<span className="truncate font-semibold text-[15px]">{l.nome}</span>
										<span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
											<EtiquetaStatus status={l.status} />
											<TextoSaude saude={l.saude} />
										</span>
										{veContratos && f && (
											<span className={cn("text-xs", f.forte ? "font-semibold text-erro" : "text-suave")}>
												Contrato {f.texto}
											</span>
										)}
									</span>
								</Link>
								{botoes(l, "pr-2")}
							</li>
						);
					})}
				</ul>

				{visiveis.length === 0 && (
					<p className="p-8 text-center text-sm text-suave">Nenhum cliente com esses filtros.</p>
				)}
			</main>
		</div>
	);
}
