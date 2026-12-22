"use client";

import { Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/projetos/acoes";
import { COR_PONTO_SAUDE, EtiquetaStatus, Iniciais, SeloNaLixeira, SeloSaude } from "@/components/clientes/visual";
import { BotaoLixeira } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { SelectFiltro } from "@/components/ui/campos";
import type { StatusCliente } from "@/lib/fluxo";
import { dataCurta, deIso, diasEntre, isoDoDia, plural } from "@/lib/formato";
import { GRAVIDADE, type Saude } from "@/lib/saude";
import { cn } from "@/lib/utils";
import { ProjetoModal } from "./projeto-modal";

export type LinhaPortfolio = {
	id: string;
	nome: string;
	descricao: string | null;
	gestorId: string | null;
	cliente: { id: string; nome: string; status: StatusCliente };
	status: "ativo" | "pausado" | "concluido";
	inicio: string | null;
	prazo: string | null;
	saude: Saude;
	motivo: string;
	pontualidade: number | null;
	refacao: number | null;
	total: number;
	entregues: number;
	equipe: string[];
	excluidoEm: string | null;
};

type Filtro = "ativos" | Saude | "excluidos";

const BLOCOS: { id: Filtro; nome: string; cor: string }[] = [
	{ id: "ativos", nome: "Projetos ativos", cor: "text-texto" },
	{ id: "em_risco", nome: "Em risco", cor: "text-erro" },
	{ id: "atencao", nome: "Em atenção", cor: "text-aviso" },
	{ id: "no_prazo", nome: "No prazo", cor: "text-cliente-ativo" },
];

const NOME_FILTRO: Record<Filtro, string> = {
	ativos: "ativos",
	em_risco: "em risco",
	atencao: "em atenção",
	no_prazo: "no prazo",
	concluido: "concluídos",
	excluidos: "na lixeira",
};

const concluido = (p: LinhaPortfolio) => p.status === "concluido" || p.saude === "concluido";
const saudeDe = (p: LinhaPortfolio): Saude => (concluido(p) ? "concluido" : p.saude);

function entrega(p: LinhaPortfolio, hoje: string) {
	if (p.excluidoEm) return null;
	if (concluido(p)) return { texto: "entregue", cor: "text-suave" };
	if (!p.prazo) return null;
	const n = diasEntre(hoje, p.prazo);
	if (n < 0) return { texto: `atrasado ${plural(-n, "dia", "dias")}`, cor: "font-semibold text-erro" };
	if (n === 0) return { texto: "entrega hoje", cor: "font-semibold text-aviso" };
	return { texto: `faltam ${plural(n, "dia", "dias")}`, cor: "text-suave" };
}

/** Na lixeira, o motivo da saúde ("2 pautas atrasadas") dá lugar a quando o projeto foi excluído. */
const motivoDe = (p: LinhaPortfolio) =>
	p.excluidoEm ? `Excluído em ${dataCurta(deIso(isoDoDia(new Date(p.excluidoEm))))}.` : p.motivo;

export function Portfolio({
	linhas,
	excluidos,
	cabecalho,
	clienteFixo,
	indicadores,
	metas,
	podeCriar,
	novoAberto,
	clientes,
	pessoas,
}: {
	linhas: LinhaPortfolio[];
	excluidos: LinhaPortfolio[];
	cabecalho: React.ReactNode;
	clienteFixo?: { id: string; status: StatusCliente };
	indicadores: { pontualidade: number | null; refacao: number | null };
	metas: { pontualidade: number; refacao: number };
	podeCriar: boolean;
	novoAberto: boolean;
	clientes: { id: string; nome: string; status: StatusCliente }[];
	pessoas: { id: string; nome: string }[];
}) {
	const router = useRouter();
	const [filtro, setFiltro] = useState<Filtro>("ativos");
	const [busca, setBusca] = useState("");
	const [cliente, setCliente] = useState("todos");
	const [mostrarConcluidos, setMostrarConcluidos] = useState(false);
	const [vista, setVista] = useState<"tabela" | "linha">("tabela");
	const [novo, setNovo] = useState(novoAberto);
	const [editando, setEditando] = useState<LinhaPortfolio | null>(null);
	const hoje = isoDoDia(new Date());

	const ativos = linhas.filter((p) => !concluido(p));
	const q = busca.trim().toLowerCase();
	const visiveis = (filtro === "excluidos" ? excluidos : linhas)
		.filter((p) => {
			const s = saudeDe(p);
			if (filtro === "excluidos") {
				// tudo o que está na lixeira
			} else if (filtro === "ativos") {
				if (s === "concluido" && !mostrarConcluidos) return false;
			} else if (filtro === "concluido") {
				if (s !== "concluido") return false;
			} else if (s !== filtro) return false;
			if (cliente !== "todos" && p.cliente.id !== cliente) return false;
			return !q || `${p.nome} ${p.cliente.nome}`.toLowerCase().includes(q);
		})
		.sort((a, b) =>
			filtro === "excluidos"
				? (b.excluidoEm ?? "").localeCompare(a.excluidoEm ?? "")
				: GRAVIDADE[saudeDe(a)] - GRAVIDADE[saudeDe(b)] || (a.prazo ?? "9").localeCompare(b.prazo ?? "9"),
		);
	const conta = (f: Filtro) => (f === "ativos" ? ativos.length : ativos.filter((p) => p.saude === f).length);
	const nomeClientes = [...new Map(linhas.map((p) => [p.cliente.id, p.cliente.nome])).entries()].sort((a, b) =>
		a[1].localeCompare(b[1], "pt-BR"),
	);
	const podeNovo = podeCriar && clienteFixo?.status !== "arquivado";

	async function restaurar(p: LinhaPortfolio) {
		const r = await acoes.restaurarProjeto(p.id);
		if (!r.ok) return void toast.error(r.erro);
		toast(`Projeto "${p.nome}" restaurado`);
		router.refresh();
	}

	const botoes = (p: LinhaPortfolio, className?: string) =>
		p.excluidoEm ? (
			<Button size="sm" variant="outline" className={className} onClick={() => restaurar(p)}>
				Restaurar
			</Button>
		) : (
			<span className={cn("flex shrink-0 items-center gap-0.5", className)}>
				<button
					type="button"
					aria-label={`Editar ${p.nome}`}
					title={`Editar ${p.nome}`}
					onClick={() => setEditando(p)}
					className="inline-flex items-center rounded-lg p-2 text-suave hover:bg-destaque-bg hover:text-destaque"
				>
					<Pencil className="size-4" />
				</button>
				<BotaoLixeira
					rotulo={`Excluir ${p.nome}`}
					titulo={`Excluir o projeto ${p.nome}?`}
					descricao="O projeto e as pautas dele vão para a lixeira. Dá para restaurar por 30 dias."
					aviso={`Projeto "${p.nome}" foi para a lixeira.`}
					excluir={() => acoes.excluirProjeto(p.id)}
					restaurar={() => acoes.restaurarProjeto(p.id)}
				/>
			</span>
		);

	return (
		<div className="mx-auto flex max-w-[1240px] flex-col gap-5">
			<div className="flex flex-wrap items-end justify-between gap-4 md:px-2">
				{cabecalho}
				{podeNovo && <Button onClick={() => setNovo(true)}>+ Novo projeto</Button>}
			</div>

			<div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
				<div role="radiogroup" aria-label="Filtrar por situação" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
					{BLOCOS.map((b) => {
						const on = filtro === b.id;
						return (
							<label
								key={b.id}
								className={cn(
									"cursor-pointer has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
									"flex flex-col gap-1 rounded-[14px] border bg-cartao px-[18px] py-4 text-left",
									on && b.id !== "ativos" ? "border-texto ring-1 ring-texto" : "border-borda",
								)}
							>
								<input
									type="radio"
									name="filtro-projetos"
									className="sr-only"
									checked={on}
									onChange={() => {}}
									onClick={() => setFiltro(on ? "ativos" : b.id)}
								/>
								<span className={cn("font-bold text-[26px] tabular-nums md:text-[30px]", b.cor)}>{conta(b.id)}</span>
								<span className="text-[13px] text-texto-3">{b.nome}</span>
							</label>
						);
					})}
				</div>
				<Indicador
					nome="Pontualidade média"
					valor={indicadores.pontualidade}
					dica={`Meta: ${metas.pontualidade}% ou mais`}
					bom={(v) => v >= metas.pontualidade}
				/>
				<Indicador
					nome="Refação média"
					valor={indicadores.refacao}
					dica={`Meta: até ${metas.refacao}%`}
					bom={(v) => v <= metas.refacao}
				/>
			</div>

			<main className="flex flex-col rounded-2xl border border-borda bg-cartao">
				<div className="flex flex-wrap items-center gap-2.5 border-borda border-b px-5 py-4">
					<h2 className="font-semibold text-[15px]">
						{plural(visiveis.length, "projeto", "projetos")} {NOME_FILTRO[filtro]}
					</h2>
					<span className="flex-1" />
					<label htmlFor="buscaProj" className="sr-only">
						Buscar projeto
					</label>
					<input
						id="buscaProj"
						type="search"
						value={busca}
						onChange={(e) => setBusca(e.target.value)}
						placeholder="Buscar projeto ou cliente"
						className="h-9 w-full rounded-lg border border-borda-forte px-3 text-[13px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30 sm:w-56"
					/>
					<SelectFiltro rotulo="Status" value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
						<option value="ativos">Todos os ativos</option>
						<option value="em_risco">Em risco</option>
						<option value="atencao">Em atenção</option>
						<option value="no_prazo">No prazo</option>
						<option value="concluido">Concluídos</option>
						{podeCriar && <option value="excluidos">Na lixeira ({excluidos.length})</option>}
					</SelectFiltro>
					{!clienteFixo && (
						<SelectFiltro rotulo="Cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}>
							<option value="todos">Todos</option>
							{nomeClientes.map(([id, nome]) => (
								<option key={id} value={id}>
									{nome}
								</option>
							))}
						</SelectFiltro>
					)}
					<label className="flex items-center gap-2 text-[13px] text-texto-2">
						<input
							type="checkbox"
							checked={mostrarConcluidos}
							onChange={(e) => setMostrarConcluidos(e.target.checked)}
							className="size-4 accent-[var(--color-destaque)]"
						/>
						Mostrar concluídos
					</label>
					<div role="radiogroup" aria-label="Visualização" className="hidden rounded-lg bg-secondary p-0.5 md:flex">
						{(["tabela", "linha"] as const).map((v) => (
							<label
								key={v}
								className={cn(
									"cursor-pointer has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
									"h-8 rounded-md px-3 font-semibold text-[13px]",
									vista === v ? "bg-cartao text-texto shadow-sm" : "text-suave",
								)}
							>
								<input
									type="radio"
									name="vista-projetos"
									className="sr-only"
									checked={vista === v}
									onChange={() => {}}
									onClick={() => setVista(v)}
								/>
								{v === "tabela" ? "Tabela" : "Linha do tempo"}
							</label>
						))}
					</div>
				</div>

				{visiveis.length === 0 ? (
					<p className="p-8 text-center text-sm text-suave">
						{linhas.length === 0 ? "Nenhum projeto ainda." : "Nenhum projeto com esses filtros."}
					</p>
				) : vista === "tabela" ? (
					<Tabela
						linhas={visiveis}
						hoje={hoje}
						abrir={(id) => router.push(`/projetos/${id}`)}
						acao={podeCriar ? botoes : undefined}
					/>
				) : (
					<LinhaDoTempo linhas={visiveis} hoje={hoje} abrir={(id) => router.push(`/projetos/${id}`)} />
				)}
			</main>

			{novo && (
				<ProjetoModal
					aberto
					fechar={() => setNovo(false)}
					clientes={clientes}
					pessoas={pessoas}
					clienteFixo={clienteFixo?.id}
				/>
			)}
			{editando && (
				<ProjetoModal
					aberto
					fechar={() => setEditando(null)}
					clientes={clientes}
					pessoas={pessoas}
					projeto={{
						id: editando.id,
						clienteId: editando.cliente.id,
						nome: editando.nome,
						descricao: editando.descricao ?? "",
						inicio: editando.inicio ?? "",
						prazo: editando.prazo ?? "",
						gestorId: editando.gestorId ?? "",
						status: editando.status,
					}}
				/>
			)}
		</div>
	);
}

function Indicador({
	nome,
	valor,
	dica,
	bom,
}: {
	nome: string;
	valor: number | null;
	dica: string;
	bom: (v: number) => boolean;
}) {
	return (
		<div className="flex flex-col gap-1.5 rounded-[14px] border border-borda bg-cartao px-[18px] py-4">
			<span
				className={cn(
					"font-bold text-[26px] tabular-nums md:text-[30px]",
					valor === null ? "text-suave" : bom(valor) ? "text-cliente-ativo" : "text-aviso",
				)}
			>
				{valor === null ? "—" : `${valor}%`}
			</span>
			<span className="text-[13px] text-texto-3">{nome}</span>
			<span className="h-1.5 overflow-hidden rounded-full bg-secondary">
				<span
					className={cn(
						"block h-full rounded-full",
						valor !== null && bom(valor) ? "bg-cliente-ativo-ponto" : "bg-cliente-alerta-ponto",
					)}
					style={{ width: `${valor ?? 0}%` }}
				/>
			</span>
			<span className="text-suave text-xs">{dica}</span>
		</div>
	);
}

const pct = (p: LinhaPortfolio) => (p.total ? Math.round((p.entregues / p.total) * 100) : 0);

function Tabela({
	linhas,
	hoje,
	abrir,
	acao,
}: {
	linhas: LinhaPortfolio[];
	hoje: string;
	abrir: (id: string) => void;
	acao?: (p: LinhaPortfolio, className?: string) => React.ReactNode;
}) {
	const colunas = "grid-cols-[minmax(0,1fr)_110px_160px_100px_80px_130px_100px]";
	return (
		<>
			<div className="hidden overflow-x-auto px-5 pt-3 pb-5 lg:block">
				<div className="flex min-w-[1000px] flex-col gap-1">
					<div className={cn("grid gap-3.5 px-3.5 py-2 text-suave text-xs", colunas, acao && "pr-24")}>
						<span>Projeto · Cliente</span>
						<span>Saúde ↓</span>
						<span>Progresso</span>
						<span>Pontualidade</span>
						<span>Refação</span>
						<span>Entrega</span>
						<span>Equipe</span>
					</div>
					{linhas.map((p) => {
						const e = entrega(p, hoje);
						return (
							<div key={p.id} className="relative">
								<Link
									href={`/projetos/${p.id}`}
									onClick={(ev) => {
										ev.preventDefault();
										abrir(p.id);
									}}
									className={cn(
										"grid items-center gap-3.5 rounded-xl border border-[#F0EFEC] px-3.5 py-3 text-left text-sm hover:bg-fundo",
										colunas,
										acao && "pr-24",
										p.excluidoEm && "opacity-60",
									)}
								>
									<span className="flex min-w-0 flex-col gap-0.5">
										<span className="truncate font-semibold">{p.nome}</span>
										<span className="truncate text-suave text-xs">
											{p.cliente.nome}
											{p.cliente.status !== "ativo" && (
												<EtiquetaStatus status={p.cliente.status} className="mx-1.5 px-2 py-0 text-[11px]" />
											)}
											{" · "}
											{motivoDe(p)}
										</span>
									</span>
									<span className="flex items-center gap-1.5 font-semibold text-xs">
										{p.excluidoEm ? (
											<SeloNaLixeira />
										) : (
											<>
												<span className={cn("size-2 rounded-full", COR_PONTO_SAUDE[saudeDe(p)])} aria-hidden />
												<SeloSaude saude={saudeDe(p)} className="bg-transparent px-0" />
											</>
										)}
									</span>
									<span className="flex flex-col gap-1">
										<span className="h-1.5 overflow-hidden rounded-full bg-secondary">
											<span className="block h-full rounded-full bg-destaque" style={{ width: `${pct(p)}%` }} />
										</span>
										<span className="text-suave text-xs">
											{p.entregues} de {plural(p.total, "pauta", "pautas")}
										</span>
									</span>
									<span className="tabular-nums">{p.pontualidade === null ? "—" : `${p.pontualidade}%`}</span>
									<span className="tabular-nums">{p.refacao === null ? "—" : `${p.refacao}%`}</span>
									<span className="flex flex-col gap-0.5">
										<span className="tabular-nums">{p.prazo ? dataCurta(deIso(p.prazo)) : "—"}</span>
										{e && <span className={cn("text-xs", e.cor)}>{e.texto}</span>}
									</span>
									<span className="flex -space-x-1.5">
										{p.equipe.slice(0, 4).map((n) => (
											<Iniciais key={n} nome={n} className="ring-2 ring-cartao" />
										))}
									</span>
								</Link>
								{acao?.(p, "absolute top-1/2 right-3 -translate-y-1/2")}
							</div>
						);
					})}
				</div>
			</div>
			<ul className="flex flex-col divide-y divide-borda lg:hidden">
				{linhas.map((p) => {
					const e = entrega(p, hoje);
					return (
						<li key={p.id} className="flex items-center pr-3">
							<Link
								href={`/projetos/${p.id}`}
								className={cn("flex min-w-0 flex-1 flex-col gap-1.5 px-4 py-3.5", p.excluidoEm && "opacity-60")}
							>
								<span className="flex items-start justify-between gap-3">
									<span className="flex min-w-0 flex-col">
										<span className="truncate font-semibold text-[15px]">{p.nome}</span>
										<span className="truncate text-suave text-xs">{p.cliente.nome}</span>
									</span>
									{p.excluidoEm ? (
										<SeloNaLixeira className="flex-none" />
									) : (
										<SeloSaude saude={saudeDe(p)} className="flex-none" />
									)}
								</span>
								<span className="text-texto-3 text-xs">{motivoDe(p)}</span>
								<span className="flex justify-between text-suave text-xs">
									<span>
										{p.entregues} de {plural(p.total, "pauta", "pautas")}
									</span>
									{p.prazo && (
										<span className={e?.cor}>
											{dataCurta(deIso(p.prazo))}
											{e ? ` · ${e.texto}` : ""}
										</span>
									)}
								</span>
							</Link>
							{acao?.(p)}
						</li>
					);
				})}
			</ul>
		</>
	);
}

const somarDias = (iso: string, n: number) => {
	const d = deIso(iso);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
};

function LinhaDoTempo({
	linhas,
	hoje,
	abrir,
}: {
	linhas: LinhaPortfolio[];
	hoje: string;
	abrir: (id: string) => void;
}) {
	// Janela de 9 semanas começando na segunda-feira de duas semanas atrás.
	const diaSemana = (deIso(hoje).getUTCDay() + 6) % 7;
	const inicio = somarDias(hoje, -diaSemana - 14);
	const total = 63;
	const semanas = Array.from({ length: 9 }, (_, i) => dataCurta(deIso(somarDias(inicio, i * 7))));
	const pos = (iso: string) => Math.min(100, Math.max(0, (diasEntre(inicio, iso) / total) * 100));
	const hojePos = pos(hoje);
	return (
		<div className="overflow-x-auto px-5 pt-3 pb-5">
			<div className="relative min-w-[900px]">
				<div className="grid grid-cols-[220px_minmax(0,1fr)] gap-4 py-2">
					<span />
					<div className="grid grid-cols-9 text-suave text-xs">
						{semanas.map((s) => (
							<span key={s}>{s}</span>
						))}
					</div>
				</div>
				{linhas.map((p) => {
					const ini = p.inicio ?? p.prazo ?? hoje;
					const fim = p.prazo ?? somarDias(ini, 14);
					const esq = pos(ini);
					const larg = Math.max(2, pos(fim) - esq);
					return (
						<div
							key={p.id}
							className="grid grid-cols-[220px_minmax(0,1fr)] items-center gap-4 border-[#F0EFEC] border-t py-2.5"
						>
							<button type="button" onClick={() => abrir(p.id)} className="flex min-w-0 flex-col text-left">
								<span className="truncate font-semibold text-sm">{p.nome}</span>
								<span className="truncate text-suave text-xs">{p.cliente.nome}</span>
							</button>
							<div className="relative h-7">
								<span
									className={cn(
										"absolute top-0 flex h-7 items-center overflow-hidden rounded-md",
										FUNDO_BARRA[corDaBarra(p)],
									)}
									style={{ left: `${esq}%`, width: `${larg}%` }}
									title={`${p.nome}: ${pct(p)}%`}
								>
									<span className={cn("h-full", COR_PONTO_SAUDE[corDaBarra(p)])} style={{ width: `${pct(p)}%` }} />
									<span className="absolute left-2 font-semibold text-[11px] text-texto">{pct(p)}%</span>
								</span>
							</div>
						</div>
					);
				})}
				<div className="pointer-events-none absolute top-0 bottom-0 grid w-full grid-cols-[220px_minmax(0,1fr)] gap-4">
					<span />
					<div className="relative">
						<span className="absolute top-0 bottom-0 w-px bg-erro" style={{ left: `${hojePos}%` }}>
							<span className="absolute -top-0.5 left-1 rounded bg-erro px-1 font-semibold text-[10px] text-white">
								Hoje
							</span>
						</span>
					</div>
				</div>
			</div>
		</div>
	);
}

/** Na linha do tempo, projeto na lixeira fica cinza como o concluído. */
const corDaBarra = (p: LinhaPortfolio): Saude => (p.excluidoEm ? "concluido" : saudeDe(p));

const FUNDO_BARRA: Record<Saude, string> = {
	em_risco: "bg-erro-bg",
	atencao: "bg-aviso-bg",
	no_prazo: "bg-cliente-ativo-bg",
	concluido: "bg-secondary",
};
