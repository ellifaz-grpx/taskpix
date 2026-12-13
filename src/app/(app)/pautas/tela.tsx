"use client";

import {
	DndContext,
	type DragEndEvent,
	DragOverlay,
	type DragStartEvent,
	KeyboardSensor,
	MouseSensor,
	TouchSensor,
	useDraggable,
	useDroppable,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import * as acoesCriativo from "@/app/(app)/criativos/acoes";
import { Iniciais } from "@/components/clientes/visual";
import { AcoesDoCriativo, paraEdicao } from "@/components/producao/editar-criativo";
import { NovoCriativoModal, type PautaOpcao } from "@/components/producao/novo-criativo";
import {
	AvisoCliente,
	COR_FASE,
	EtiquetaPasso,
	EtiquetaTipo,
	IconeBandeja,
	LegendaFases,
} from "@/components/producao/visual";
import { Button } from "@/components/ui/button";
import { SelectFiltro } from "@/components/ui/campos";
import type { LinhaCriativo } from "@/lib/criativos";
import {
	type Acao,
	type Ator,
	acaoDoArraste,
	aplicarAcao,
	areaDoRecebimento,
	estaNaBandeja,
	FASES,
	type Fase,
	faseDo,
	motivoParaNaoPermitir,
	ORDEM_PASSOS,
	PASSOS,
	primeiroPassoDaFase,
	ROTULO_FASE,
	type StatusCriativo,
} from "@/lib/fluxo";
import { dataCurta, deIso, isoDoDia, plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type Escopo = "todos" | "minha-pauta" | "minha-bandeja";
type Eu = Ator & { nome: string; subtitulo: string };

const ESCOPOS: { id: Escopo; nome: string }[] = [
	{ id: "todos", nome: "Todos" },
	{ id: "minha-pauta", nome: "Minha pauta" },
	{ id: "minha-bandeja", nome: "Minha bandeja" },
];

function noEscopo(escopo: Escopo, eu: Ator, c: LinhaCriativo) {
	if (escopo === "minha-pauta") return c.responsavel?.id === eu.membroId && !estaNaBandeja(c.status);
	if (escopo === "minha-bandeja") {
		const area = areaDoRecebimento(c.status);
		return !!area && eu.areas.includes(area);
	}
	return true;
}

const paraRegra = (c: LinhaCriativo) => ({
	status: c.status,
	responsavelId: c.responsavel?.id ?? null,
	statusCliente: c.cliente.status,
	statusPauta: c.pauta.status,
	pautaLiberada: c.pauta.liberada,
});

export function TelaPautas({
	eu,
	linhas: iniciais,
	vistaInicial,
	escopoInicial,
	pessoaInicial,
	podeCriar,
	novoAberto,
	pautas,
	editorias,
	pessoas,
}: {
	eu: Eu;
	linhas: LinhaCriativo[];
	vistaInicial: "lista" | "kanban";
	escopoInicial: Escopo;
	pessoaInicial?: string;
	podeCriar: boolean;
	novoAberto: boolean;
	pautas: PautaOpcao[];
	editorias: string[];
	pessoas: { id: string; nome: string }[];
}) {
	const router = useRouter();
	const pathname = usePathname();
	const [linhas, setLinhas] = useState(iniciais);
	useEffect(() => setLinhas(iniciais), [iniciais]);
	const [vista, setVista] = useState(vistaInicial);
	const [escopo, setEscopo] = useState(escopoInicial);
	const [busca, setBusca] = useState("");
	const [cliente, setCliente] = useState("todos");
	const [pessoa, setPessoa] = useState(pessoaInicial ?? "todos");
	const [fase, setFase] = useState<Fase | "todas">("todas");
	const [novo, setNovo] = useState(novoAberto);
	const hoje = isoDoDia(new Date());

	// Vista e escopo ficam na URL (dá para mandar o link "minha bandeja" para alguém).
	useEffect(() => {
		const q = new URLSearchParams();
		if (vista !== "lista") q.set("vista", vista);
		if (escopo !== "todos") q.set("escopo", escopo);
		if (pessoa !== "todos") q.set("responsavel", pessoa);
		const s = q.toString();
		router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
	}, [vista, escopo, pessoa, pathname, router]);

	const q = busca.trim().toLowerCase();
	const doEscopo = linhas.filter((c) => noEscopo(escopo, eu, c));
	const visiveis = doEscopo.filter(
		(c) =>
			(cliente === "todos" || c.cliente.id === cliente) &&
			(pessoa === "todos" || c.responsavel?.id === pessoa) &&
			(!q || `${c.nome} ${c.pauta.titulo} ${c.cliente.nome}`.toLowerCase().includes(q)),
	);
	const atrasado = (c: LinhaCriativo) => !!c.prazo && c.prazo < hoje && c.status !== "concluido";
	const atrasados = visiveis.filter(atrasado).length;
	const clientes = useMemo(
		() =>
			[...new Map(linhas.map((c) => [c.cliente.id, c.cliente.nome])).entries()].sort((a, b) =>
				a[1].localeCompare(b[1], "pt-BR"),
			),
		[linhas],
	);
	const responsaveis = useMemo(
		() =>
			[
				...new Map(
					linhas.flatMap((c) => (c.responsavel ? [[c.responsavel.id, c.responsavel.nome] as const] : [])),
				).entries(),
			].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")),
		[linhas],
	);

	async function mover(c: LinhaCriativo, acao: Acao) {
		const motivo = motivoParaNaoPermitir(eu, paraRegra(c), acao);
		if (motivo) return void toast.error(motivo);
		const mov = aplicarAcao(eu, { status: c.status, responsavelId: c.responsavel?.id ?? null }, acao);
		const antes = linhas;
		const resp = mov.responsavelId
			? mov.responsavelId === eu.membroId
				? { id: eu.membroId, nome: eu.nome }
				: c.responsavel
			: null;
		setLinhas((l) => l.map((x) => (x.id === c.id ? { ...x, status: mov.para, responsavel: resp } : x)));
		const r = await acoesCriativo.moverCriativo(c.id, acao);
		if (!r.ok) {
			setLinhas(antes);
			return void toast.error(r.erro);
		}
		toast(
			acao.tipo === "puxar"
				? `${c.nome} é seu agora`
				: `${c.nome} foi para ${PASSOS[mov.para as keyof typeof PASSOS]?.rotulo ?? "Publicado"}`,
		);
		router.refresh();
	}

	const podePuxar = (c: LinhaCriativo) => {
		const area = areaDoRecebimento(c.status);
		return !!area && eu.areas.includes(area) && !motivoParaNaoPermitir(eu, paraRegra(c), { tipo: "puxar" });
	};

	// Lápis e lixeira de cada criativo: Direção e Gestores (cadastro).
	const acoes = podeCriar
		? (c: LinhaCriativo, className?: string) => (
				<AcoesDoCriativo criativo={paraEdicao(c)} pessoas={pessoas} editorias={editorias} className={className} />
			)
		: undefined;

	const vazio =
		escopo === "minha-bandeja"
			? "Sua bandeja está vazia. Nada esperando você puxar."
			: escopo === "minha-pauta"
				? "Nenhum criativo com você agora."
				: "Nenhum criativo com esses filtros.";

	return (
		<div className="mx-auto flex max-w-[1400px] flex-col gap-5">
			<section className="rounded-2xl border border-borda bg-cartao">
				<div className="flex flex-col gap-5 border-borda border-b px-4 pt-5 pb-4 lg:px-8 lg:pt-7 lg:pb-5">
					<div className="flex flex-wrap items-end justify-between gap-4">
						<div className="flex flex-col gap-1.5">
							<p className="flex items-center gap-2 text-[13px] text-suave">
								<Iniciais nome={eu.nome} className="size-5 text-[10px]" />
								{eu.nome}
								{eu.subtitulo && ` · ${eu.subtitulo}`}
								<span aria-hidden>·</span>
								{plural(visiveis.length, "criativo", "criativos")} · {plural(atrasados, "atrasado", "atrasados")}
							</p>
							<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">Pautas e criativos</h1>
						</div>
						<div className="flex items-center gap-2">
							<div
								role="radiogroup"
								aria-label="Visualização"
								className="flex gap-0.5 rounded-[10px] bg-secondary p-[3px]"
							>
								{(["lista", "kanban"] as const).map((v) => (
									<label
										key={v}
										className={cn(
											"flex h-[34px] cursor-pointer items-center rounded-lg px-3.5 text-[13px] has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
											vista === v ? "bg-cartao font-semibold shadow-xs" : "text-texto-2",
										)}
									>
										<input
											type="radio"
											name="vista"
											className="sr-only"
											checked={vista === v}
											onChange={() => setVista(v)}
										/>
										{v === "lista" ? "Lista" : "Kanban"}
									</label>
								))}
							</div>
							{podeCriar && (
								<Button onClick={() => setNovo(true)} className="hidden sm:inline-flex">
									+ Novo criativo
								</Button>
							)}
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-2.5">
						<div
							role="radiogroup"
							aria-label="Escopo"
							className="relative flex min-w-0 max-w-full gap-1.5 overflow-x-auto"
						>
							{ESCOPOS.map((e) => {
								const n = linhas.filter((c) => noEscopo(e.id, eu, c)).length;
								const on = escopo === e.id;
								const bandeja = e.id === "minha-bandeja";
								return (
									<label
										key={e.id}
										className={cn(
											"flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3.5 font-medium text-[13px] has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
											on ? "border-texto bg-texto text-white" : "border-input bg-cartao text-texto-2",
										)}
									>
										<input
											type="radio"
											name="escopo"
											className="sr-only"
											checked={on}
											onChange={() => setEscopo(e.id)}
										/>
										{bandeja && <IconeBandeja />}
										{e.nome}
										<span
											className={cn(
												"flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-semibold text-[11px]",
												on
													? "bg-white/20 text-white"
													: bandeja && n > 0
														? "bg-aviso-bg text-aviso"
														: "bg-secondary text-texto-3",
											)}
										>
											{n}
										</span>
									</label>
								);
							})}
						</div>
						<label className="flex h-10 min-w-0 flex-[1_1_240px] items-center gap-2 rounded-[10px] border border-input px-3 text-suave sm:max-w-[360px]">
							<Search className="size-4 shrink-0" aria-hidden />
							<span className="sr-only">Buscar</span>
							<input
								value={busca}
								onChange={(e) => setBusca(e.target.value)}
								placeholder="Buscar criativo, pauta ou cliente"
								className="min-w-0 flex-1 bg-transparent text-sm text-texto outline-none placeholder:text-suave"
							/>
						</label>
						<SelectFiltro
							rotulo="Cliente"
							value={cliente}
							onChange={(e) => setCliente(e.target.value)}
							classeRotulo="hidden md:flex"
						>
							<option value="todos">Todos</option>
							{clientes.map(([id, nome]) => (
								<option key={id} value={id}>
									{nome}
								</option>
							))}
						</SelectFiltro>
						<SelectFiltro
							rotulo="Responsável"
							value={pessoa}
							onChange={(e) => setPessoa(e.target.value)}
							classeRotulo="hidden md:flex"
						>
							<option value="todos">Todos</option>
							{responsaveis.map(([id, nome]) => (
								<option key={id} value={id}>
									{nome}
								</option>
							))}
						</SelectFiltro>
						<span className="hidden flex-1 xl:block" />
						<LegendaFases className="hidden xl:flex" />
					</div>
					{vista === "lista" && (
						<div role="radiogroup" aria-label="Fase" className="relative -mb-1 flex gap-1.5 overflow-x-auto lg:hidden">
							{(["todas", ...FASES] as const).map((f) => {
								const n = f === "todas" ? visiveis.length : visiveis.filter((c) => faseDo(c.status) === f).length;
								const on = fase === f;
								return (
									<label
										key={f}
										className={cn(
											"flex h-8 shrink-0 cursor-pointer items-center rounded-full px-3 font-medium text-xs has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
											on ? (f === "todas" ? "bg-borda-forte text-texto" : COR_FASE[f].chip) : "text-texto-3",
										)}
									>
										<input type="radio" name="fase" className="sr-only" checked={on} onChange={() => setFase(f)} />
										{f === "todas" ? "Todas as fases" : ROTULO_FASE[f]} · {n}
									</label>
								);
							})}
						</div>
					)}
				</div>

				<div className="px-3 pt-4 pb-5 lg:px-8 lg:pt-6 lg:pb-8">
					{vista === "lista" ? (
						<Lista
							linhas={visiveis}
							faseCelular={fase}
							atrasado={atrasado}
							podePuxar={podePuxar}
							puxar={(c) => mover(c, { tipo: "puxar" })}
							vazio={vazio}
							acoes={acoes}
						/>
					) : (
						<Kanban
							linhas={visiveis}
							eu={eu}
							atrasado={atrasado}
							podePuxar={podePuxar}
							mover={mover}
							vazio={vazio}
							acoes={acoes}
						/>
					)}
				</div>
			</section>
			{podeCriar && (
				<Button onClick={() => setNovo(true)} className="fixed right-4 bottom-24 z-30 shadow-lg sm:hidden">
					+ Novo criativo
				</Button>
			)}
			{novo && (
				<NovoCriativoModal
					aberto
					fechar={() => setNovo(false)}
					pautas={pautas}
					pessoas={pessoas}
					editorias={editorias}
				/>
			)}
		</div>
	);
}

function Prazo({ c, atrasado, className }: { c: LinhaCriativo; atrasado: boolean; className?: string }) {
	return (
		<span className={cn("tabular-nums", atrasado ? "font-semibold text-erro" : "text-texto-3", className)}>
			{c.prazo ? dataCurta(deIso(c.prazo)) : "—"}
		</span>
	);
}

function Caminho({ c }: { c: LinhaCriativo }) {
	return (
		<span className="text-suave text-xs leading-snug">
			›{" "}
			<Link href={`/pautas/${c.pauta.id}`} className="relative z-10 hover:text-texto hover:underline">
				{c.pauta.titulo}
			</Link>{" "}
			- {c.cliente.nome} <AvisoCliente status={c.cliente.status} />
			{c.pauta.status === "aguardando_direcao" && (
				<span className="ml-1 rounded bg-erro-bg px-1.5 font-semibold text-[11px] text-erro">Aguardando Direção</span>
			)}
		</span>
	);
}

function BotaoPuxar({ onClick, className }: { onClick: () => void; className?: string }) {
	return (
		<Button size="sm" onClick={onClick} className={cn("relative z-10 h-8", className)}>
			Puxar para mim
		</Button>
	);
}

function Lista({
	linhas,
	faseCelular,
	atrasado,
	podePuxar,
	puxar,
	vazio,
	acoes,
}: {
	linhas: LinhaCriativo[];
	faseCelular: Fase | "todas";
	atrasado: (c: LinhaCriativo) => boolean;
	podePuxar: (c: LinhaCriativo) => boolean;
	puxar: (c: LinhaCriativo) => void;
	vazio: string;
	acoes?: (c: LinhaCriativo, className?: string) => React.ReactNode;
}) {
	if (!linhas.length) return <p className="p-8 text-center text-sm text-suave">{vazio}</p>;
	const colunas = acoes
		? "grid-cols-[minmax(0,1fr)_96px_130px_72px_252px_64px]"
		: "grid-cols-[minmax(0,1fr)_96px_130px_72px_252px]";
	return (
		<>
			<div className="hidden flex-col gap-1 lg:flex">
				<div className={cn("grid gap-4 px-3.5 pb-2 text-suave text-xs", colunas)}>
					<span>Criativo › Pauta - Cliente</span>
					<span>Tipo</span>
					<span>Responsável</span>
					<span>Prazo</span>
					<span>Status</span>
					{acoes && <span className="sr-only">Ações</span>}
				</div>
				{linhas.map((c) => (
					<div
						key={c.id}
						className={cn(
							"relative grid items-center gap-4 rounded-[10px] border border-[#F0EFEC] px-3.5 py-3 text-sm hover:bg-fundo",
							colunas,
						)}
					>
						<span className="flex min-w-0 flex-col gap-0.5">
							<Link href={`/criativos/${c.id}`} className="truncate font-medium after:absolute after:inset-0">
								{c.nome}
							</Link>
							<Caminho c={c} />
						</span>
						<EtiquetaTipo tipo={c.tipo} className="justify-self-start" />
						<span className="flex min-w-0 items-center gap-2 text-texto-2">
							{c.responsavel ? (
								<>
									<Iniciais nome={c.responsavel.nome} className="size-[22px] text-[11px]" />
									<span className="truncate">{c.responsavel.nome}</span>
								</>
							) : (
								<span className="text-suave">—</span>
							)}
						</span>
						<Prazo c={c} atrasado={atrasado(c)} />
						<span className="flex items-center gap-2">
							<EtiquetaPasso status={c.status} comBandeja={!podePuxar(c)} />
							{podePuxar(c) && <BotaoPuxar onClick={() => puxar(c)} />}
						</span>
						{acoes?.(c, "justify-self-end")}
					</div>
				))}
			</div>
			<ul className="flex flex-col gap-2 lg:hidden">
				{linhas
					.filter((c) => faseCelular === "todas" || faseDo(c.status) === faseCelular)
					.map((c) => (
						<li key={c.id} className="relative flex flex-col gap-2 rounded-xl border border-borda px-3.5 py-3">
							<span className="flex min-w-0 flex-col gap-0.5">
								<Link href={`/criativos/${c.id}`} className="font-semibold text-[15px] after:absolute after:inset-0">
									{c.nome}
								</Link>
								<Caminho c={c} />
							</span>
							<span className="flex flex-wrap items-center gap-2 text-xs">
								<EtiquetaPasso status={c.status} />
								<EtiquetaTipo tipo={c.tipo} />
								<span className="flex-1" />
								<Prazo c={c} atrasado={atrasado(c)} />
								{c.responsavel && <Iniciais nome={c.responsavel.nome} className="size-[22px] text-[11px]" />}
								{acoes?.(c)}
							</span>
							{podePuxar(c) && <BotaoPuxar onClick={() => puxar(c)} className="self-start" />}
						</li>
					))}
			</ul>
		</>
	);
}

// ── Kanban ─────────────────────────────────────────────────────────────

type Coluna = {
	id: string;
	nome: string;
	cor: string;
	destino: (c: LinhaCriativo) => StatusCriativo | null;
	tem: (c: LinhaCriativo) => boolean;
};

function colunasDe(modo: "fases" | "passos"): Coluna[] {
	if (modo === "fases") {
		return FASES.map((f) => ({
			id: f,
			nome: ROTULO_FASE[f],
			cor: COR_FASE[f].ponto,
			tem: (c) => faseDo(c.status) === f,
			// Soltar numa fase: se é a fase seguinte e o passo seguinte é o primeiro dela, avança; senão, atalho.
			destino: (c) => (faseDo(c.status) === f ? null : primeiroPassoDaFase(f)),
		}));
	}
	return ORDEM_PASSOS.map((p) => ({
		id: p,
		nome: PASSOS[p].rotulo,
		cor: COR_FASE[PASSOS[p].fase].ponto,
		tem: (c) => c.status === p,
		destino: () => p,
	}));
}

function Kanban({
	linhas,
	eu,
	atrasado,
	podePuxar,
	mover,
	vazio,
	acoes,
}: {
	linhas: LinhaCriativo[];
	eu: Ator;
	atrasado: (c: LinhaCriativo) => boolean;
	podePuxar: (c: LinhaCriativo) => boolean;
	mover: (c: LinhaCriativo, a: Acao) => Promise<void>;
	vazio: string;
	acoes?: (c: LinhaCriativo, className?: string) => React.ReactNode;
}) {
	const [modo, setModo] = useState<"fases" | "passos">("fases");
	const [arrastando, setArrastando] = useState<LinhaCriativo | null>(null);
	const acabouDeArrastar = useRef(false);
	const sensores = useSensors(
		useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
		useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
		useSensor(KeyboardSensor),
	);
	const colunas = colunasDe(modo);

	function inicio(e: DragStartEvent) {
		setArrastando(linhas.find((c) => c.id === e.active.id) ?? null);
	}

	function fim(e: DragEndEvent) {
		setArrastando(null);
		acabouDeArrastar.current = true;
		setTimeout(() => {
			acabouDeArrastar.current = false;
		}, 100);
		const c = linhas.find((x) => x.id === e.active.id);
		const col = colunas.find((x) => x.id === e.over?.id);
		if (!c || !col) return;
		const destino = col.destino(c);
		if (!destino) return;
		const acao = acaoDoArraste(c.status, destino);
		if (acao) void mover(c, acao);
	}

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center gap-2 text-[13px] text-suave">
				<span>Colunas:</span>
				{(["fases", "passos"] as const).map((m) => (
					<button
						key={m}
						type="button"
						aria-pressed={modo === m}
						onClick={() => setModo(m)}
						className={cn(
							"rounded-full px-3 py-1",
							modo === m ? "bg-secondary font-semibold text-texto" : "hover:bg-secondary",
						)}
					>
						{m === "fases" ? "Fases" : "Passos"}
					</button>
				))}
				<span className="hidden sm:inline">
					· Arraste um card para avançar ou usar o atalho (mesmas permissões dos botões).
				</span>
			</div>
			{linhas.length === 0 && <p className="p-6 text-center text-sm text-suave">{vazio}</p>}
			<DndContext sensors={sensores} onDragStart={inicio} onDragEnd={fim} onDragCancel={() => setArrastando(null)}>
				<div
					className={cn(
						"-mx-3 flex snap-x gap-4 overflow-x-auto px-3 pb-2 lg:mx-0 lg:px-0",
						modo === "fases" && "lg:grid lg:grid-cols-4 lg:overflow-visible",
					)}
				>
					{colunas.map((col) => (
						<ColunaKanban key={col.id} col={col} largura={modo === "passos"} arrastando={arrastando} eu={eu}>
							{linhas.filter(col.tem).map((c) => (
								<CartaoKanban
									key={c.id}
									c={c}
									atrasado={atrasado(c)}
									podePuxar={podePuxar(c)}
									puxar={() => mover(c, { tipo: "puxar" })}
									bloqueiaClique={acabouDeArrastar}
									acoes={acoes?.(c, "-mr-1.5")}
								/>
							))}
						</ColunaKanban>
					))}
				</div>
				<DragOverlay>
					{arrastando && (
						<div className="rotate-2 rounded-xl border border-borda bg-cartao p-3.5 font-medium text-sm shadow-lg">
							{arrastando.nome}
						</div>
					)}
				</DragOverlay>
			</DndContext>
		</div>
	);
}

function ColunaKanban({
	col,
	largura,
	arrastando,
	eu,
	children,
}: {
	col: Coluna;
	largura: boolean;
	arrastando: LinhaCriativo | null;
	eu: Ator;
	children: React.ReactNode[];
}) {
	const { setNodeRef, isOver } = useDroppable({ id: col.id });
	// Enquanto arrasta, a coluna mostra se aceita (mesma regra do servidor).
	let motivo: string | null = null;
	if (arrastando) {
		const destino = col.destino(arrastando);
		const acao = destino ? acaoDoArraste(arrastando.status, destino) : null;
		motivo = acao ? motivoParaNaoPermitir(eu, paraRegra(arrastando), acao) : null;
	}
	return (
		<section
			ref={setNodeRef}
			aria-label={col.nome}
			className={cn(
				"flex shrink-0 snap-start flex-col gap-2.5 rounded-[14px] bg-[#FAFAF9] p-3 transition-colors",
				largura ? "w-[260px]" : "w-[82vw] sm:w-[300px] lg:w-auto",
				isOver && (motivo ? "bg-erro-bg" : "bg-destaque-bg"),
			)}
		>
			<header className="flex items-center gap-2 px-1 pt-1">
				<span className={cn("size-2 rounded-full", col.cor)} aria-hidden />
				<h2 className="font-semibold text-sm">{col.nome}</h2>
				<span className="text-[13px] text-suave">{children.length}</span>
			</header>
			{isOver && motivo && <p className="px-1 text-erro text-xs">{motivo}</p>}
			{children}
		</section>
	);
}

function CartaoKanban({
	c,
	atrasado,
	podePuxar,
	puxar,
	bloqueiaClique,
	acoes,
}: {
	c: LinhaCriativo;
	atrasado: boolean;
	podePuxar: boolean;
	puxar: () => void;
	bloqueiaClique: React.RefObject<boolean>;
	acoes?: React.ReactNode;
}) {
	const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.id });
	return (
		<div
			ref={setNodeRef}
			{...attributes}
			{...listeners}
			className={cn(
				"relative flex cursor-grab touch-manipulation flex-col gap-2.5 rounded-xl border border-borda bg-cartao p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] active:cursor-grabbing",
				isDragging && "opacity-40",
			)}
		>
			<span className="flex flex-col gap-0.5">
				<Link
					href={`/criativos/${c.id}`}
					onClick={(e) => bloqueiaClique.current && e.preventDefault()}
					className="font-medium text-sm leading-snug after:absolute after:inset-0"
				>
					{c.nome}
				</Link>
				<Caminho c={c} />
			</span>
			<span className="flex flex-wrap items-center gap-1.5">
				<EtiquetaPasso status={c.status} />
				<EtiquetaTipo tipo={c.tipo} />
				<span className="flex-1" />
				<Prazo c={c} atrasado={atrasado} className="text-xs" />
				{c.responsavel && (
					<span title={c.responsavel.nome}>
						<Iniciais nome={c.responsavel.nome} className="size-[22px] text-[11px]" />
					</span>
				)}
				{acoes}
			</span>
			{estaNaBandeja(c.status) && (
				<span className="flex items-center gap-1.5 border-input border-t border-dashed pt-2 text-texto-3 text-xs">
					<IconeBandeja />
					{podePuxar ? <BotaoPuxar onClick={puxar} className="ml-auto h-7" /> : "Na bandeja · aguardando alguém puxar"}
				</span>
			)}
		</div>
	);
}
