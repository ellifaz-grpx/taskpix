"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Campo, Select, SelectFiltro } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { diaDaSemana, SITUACOES, type SituacaoPublicacao, somarDias } from "@/lib/calendario-comum";
import { ROTULO_TIPO, type TipoCriativo } from "@/lib/fluxo";
import { cn } from "@/lib/utils";
import { agendar } from "./acoes";

type Pub = {
	id: string;
	nome: string;
	tipo: TipoCriativo;
	em: string;
	dia: string;
	cliente: string;
	pauta: string;
	situacao: SituacaoPublicacao;
	movel: boolean;
};
type Pendente = { id: string; nome: string; cliente: string; pauta: string };

const MESES = [
	"janeiro",
	"fevereiro",
	"março",
	"abril",
	"maio",
	"junho",
	"julho",
	"agosto",
	"setembro",
	"outubro",
	"novembro",
	"dezembro",
];
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const SEMANA_LONGA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const fmtHora = new Intl.DateTimeFormat("pt-BR", {
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
	timeZone: "America/Sao_Paulo",
});
const hora = (iso: string) => fmtHora.format(new Date(iso));
const mesNum = (dia: string) => Number(dia.slice(5, 7)) - 1;
const nDia = (dia: string) => Number(dia.slice(8, 10));
const tituloMes = (dia: string) => `${MESES[mesNum(dia)]?.replace(/^./, (c) => c.toUpperCase())} ${dia.slice(0, 4)}`;
const diaTitulo = (dia: string) => `${nDia(dia)} de ${MESES[mesNum(dia)]}`;
const primeiroDoMes = (dia: string, delta: number) => {
	const a = Number(dia.slice(0, 4));
	const m = mesNum(dia) + delta;
	const d = new Date(Date.UTC(a, m, 1, 12));
	return d.toISOString().slice(0, 10);
};
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function TelaCalendario(props: {
	hoje: string;
	dia: string;
	vista: "mes" | "semana";
	clienteId: string | null;
	inicio: string;
	fim: string;
	publicacoes: Pub[];
	clientes: { id: string; nome: string }[];
	pendentes: Pendente[];
	podeAgendar: boolean;
}) {
	const { hoje, vista, clienteId, inicio, fim, clientes, pendentes, podeAgendar } = props;
	const router = useRouter();
	const [sel, setSel] = useState(props.dia);
	const [itens, setItens] = useState(props.publicacoes);
	const [vistaCel, setVistaCel] = useState<"semana" | "mes">("semana");
	const [agendando, setAgendando] = useState(false);
	const [arrastando, setArrastando] = useState<string | null>(null);
	const [alvo, setAlvo] = useState<string | null>(null);

	useEffect(() => setSel(props.dia), [props.dia]);
	useEffect(() => setItens(props.publicacoes), [props.publicacoes]);

	const porDia = useMemo(() => {
		const m = new Map<string, Pub[]>();
		for (const p of [...itens].sort((a, b) => a.em.localeCompare(b.em))) {
			const l = m.get(p.dia) ?? [];
			l.push(p);
			m.set(p.dia, l);
		}
		return m;
	}, [itens]);
	const doDia = (d: string) => porDia.get(d) ?? [];

	const mesAtual = props.dia.slice(0, 7);
	const grade: string[] = [];
	for (let d = inicio; d <= fim; d = somarDias(d, 1)) grade.push(d);
	const semanaInicio = somarDias(sel, -diaDaSemana(sel));
	const semana = Array.from({ length: 7 }, (_, i) => somarDias(semanaInicio, i));

	function ir(mudar: { dia?: string; vista?: "mes" | "semana"; cliente?: string | null }) {
		const q = new URLSearchParams();
		const v = mudar.vista ?? vista;
		if (v === "semana") q.set("vista", "semana");
		const d = mudar.dia ?? sel;
		if (d !== hoje) q.set("dia", d);
		const c = mudar.cliente === undefined ? clienteId : mudar.cliente;
		if (c) q.set("cliente", c);
		const s = q.toString();
		router.push(s ? `/calendario?${s}` : "/calendario", { scroll: false });
	}
	/** Muda o dia escolhido; se sair do mês carregado, busca o outro mês. */
	function escolher(d: string) {
		if (d.slice(0, 7) === mesAtual || (d >= inicio && d <= fim)) {
			setSel(d);
			if (d.slice(0, 7) !== mesAtual) ir({ dia: d });
		} else ir({ dia: d });
	}
	const anterior = (v: "mes" | "semana") =>
		v === "mes" ? ir({ dia: primeiroDoMes(sel, -1) }) : escolher(somarDias(sel, -7));
	const proximo = (v: "mes" | "semana") =>
		v === "mes" ? ir({ dia: primeiroDoMes(sel, 1) }) : escolher(somarDias(sel, 7));

	async function mover(id: string, novoDia: string, novaHora?: string) {
		const p = itens.find((x) => x.id === id);
		if (!p) return;
		if (!p.movel) return void toast.error("Esta publicação não pode mudar de dia.");
		const h = novaHora ?? hora(p.em);
		if (p.dia === novoDia && h === hora(p.em)) return;
		const quando = `${novoDia}T${h}`;
		const antes = itens;
		setItens(
			itens.map((x) => (x.id === id ? { ...x, dia: novoDia, em: new Date(`${quando}:00-03:00`).toISOString() } : x)),
		);
		const r = await agendar(id, quando);
		if (!r.ok) {
			setItens(antes);
			return void toast.error(r.erro);
		}
		toast.success(`${p.nome} agora sai em ${diaTitulo(novoDia)}, ${h}`);
		router.refresh();
	}

	const soltar = (d: string) => ({
		onDragOver: (e: React.DragEvent) => {
			if (!podeAgendar || !arrastando) return;
			e.preventDefault();
			setAlvo(d);
		},
		onDragLeave: () => setAlvo((a) => (a === d ? null : a)),
		onDrop: (e: React.DragEvent) => {
			e.preventDefault();
			setAlvo(null);
			const id = e.dataTransfer.getData("text/plain");
			setArrastando(null);
			if (id) void mover(id, d);
		},
	});
	const arrastar = (p: Pub) =>
		podeAgendar && p.movel
			? {
					draggable: true,
					onDragStart: (e: React.DragEvent) => {
						e.dataTransfer.setData("text/plain", p.id);
						e.dataTransfer.effectAllowed = "move";
						setArrastando(p.id);
					},
					onDragEnd: () => {
						setArrastando(null);
						setAlvo(null);
					},
				}
			: {};

	const doMes = itens.filter((p) => p.dia.startsWith(mesAtual));
	const conta = (...s: SituacaoPublicacao[]) => doMes.filter((p) => s.includes(p.situacao)).length;
	const numeros = [
		{ nome: "Publicações no mês", v: doMes.length, cor: "text-texto" },
		{ nome: "Já publicadas", v: conta("publicado"), cor: "text-texto" },
		{ nome: "Agendadas ou aprovadas", v: conta("agendado", "aprovado"), cor: "text-[#115E59]" },
		{ nome: "Ainda sem aprovação", v: conta("aguardando", "ajuste", "producao"), cor: "text-[#9A3412]" },
	];

	const selDoDia = doDia(sel);
	const nomeSel = `${sel === hoje ? "Hoje · " : ""}${SEMANA_LONGA[diaDaSemana(sel)]}`;

	return (
		<div className="mx-auto flex max-w-[1400px] flex-col gap-6 lg:flex-row lg:items-start">
			{/* ── Computador ───────────────────────────────────────── */}
			<main className="hidden min-w-0 flex-1 flex-col rounded-2xl border border-borda bg-cartao lg:flex">
				<div className="flex flex-col gap-4 border-borda border-b px-7 pt-6 pb-4">
					<div className="flex flex-wrap items-center justify-between gap-4">
						<div className="flex items-center gap-2.5">
							<h1 className="font-bold text-[28px] tracking-tight">
								{tituloMes(vista === "semana" ? semanaInicio : props.dia)}
							</h1>
							<Button
								variant="outline"
								size="icon"
								className="size-[34px]"
								aria-label={vista === "mes" ? "Mês anterior" : "Semana anterior"}
								onClick={() => anterior(vista)}
							>
								<ChevronLeft className="size-4" />
							</Button>
							<Button
								variant="outline"
								size="icon"
								className="size-[34px]"
								aria-label={vista === "mes" ? "Próximo mês" : "Próxima semana"}
								onClick={() => proximo(vista)}
							>
								<ChevronRight className="size-4" />
							</Button>
							<Button variant="outline" className="h-[34px] px-3 text-[13px]" onClick={() => escolher(hoje)}>
								Hoje
							</Button>
						</div>
						<div className="flex flex-wrap items-center gap-2.5">
							<SelectFiltro
								rotulo="Cliente"
								value={clienteId ?? ""}
								onChange={(e) => ir({ cliente: e.target.value || null })}
							>
								<option value="">Todos</option>
								{clientes.map((c) => (
									<option key={c.id} value={c.id}>
										{c.nome}
									</option>
								))}
							</SelectFiltro>
							<AlternarVista valor={vista} mudar={(v) => ir({ vista: v })} />
						</div>
					</div>
					<Legenda />
				</div>

				{vista === "mes" ? (
					<div className="pb-2">
						<div className="grid grid-cols-7 border-[#F0EFEC] border-b">
							{SEMANA.map((d) => (
								<span key={d} className="px-3 py-2.5 font-semibold text-texto-3 text-xs uppercase tracking-[0.04em]">
									{d}
								</span>
							))}
						</div>
						<div className="grid grid-cols-7">
							{grade.map((d) => {
								const ps = doDia(d);
								const fora = !d.startsWith(mesAtual);
								return (
									<div
										key={d}
										data-dia={d}
										{...soltar(d)}
										className={cn(
											"relative flex min-h-[122px] min-w-0 flex-col gap-1 border-[#F0EFEC] border-r border-b p-2",
											fora ? "bg-[#FAFAF9]" : sel === d ? "bg-destaque-bg" : "bg-cartao",
											sel === d && "shadow-[inset_0_0_0_2px_var(--color-destaque)]",
											alvo === d && "bg-destaque-bg shadow-[inset_0_0_0_2px_var(--color-destaque)]",
										)}
									>
										<button
											type="button"
											aria-pressed={sel === d}
											aria-label={`${diaTitulo(d)}, ${plural(ps.length, "publicação", "publicações")}`}
											onClick={() => escolher(d)}
											className="absolute inset-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-destaque"
										/>
										<NumeroDia dia={d} hoje={hoje} fora={fora} />
										{ps.slice(0, 3).map((p) => (
											<button
												type="button"
												key={p.id}
												data-pub={p.id}
												{...arrastar(p)}
												onClick={() => escolher(d)}
												title={`${hora(p.em)} ${p.nome} · ${p.cliente}`}
												className={cn(
													"relative block w-full truncate rounded-md px-1.5 py-[3px] text-left text-[11px] leading-[1.35]",
													arrastando === p.id && "opacity-40",
												)}
												style={{ background: SITUACOES[p.situacao].bg, color: SITUACOES[p.situacao].fg }}
											>
												<strong className="font-semibold">{hora(p.em)}</strong> {p.nome}
											</button>
										))}
										{ps.length > 3 && (
											<span className="pointer-events-none relative pl-1 text-[11px] text-texto-2">
												+{ps.length - 3} mais
											</span>
										)}
									</div>
								);
							})}
						</div>
					</div>
				) : (
					<div className="grid grid-cols-7 gap-2.5 px-5 pt-4 pb-6">
						{semana.map((d) => {
							const ps = doDia(d);
							return (
								<div
									key={d}
									data-dia={d}
									{...soltar(d)}
									className={cn("flex min-w-0 flex-col gap-2 rounded-xl p-1", alvo === d && "bg-destaque-bg")}
								>
									<button
										type="button"
										onClick={() => setSel(d)}
										className="flex flex-col gap-0.5 px-0.5 py-1 text-left"
									>
										<span className="font-semibold text-texto-3 text-xs uppercase">{SEMANA[diaDaSemana(d)]}</span>
										<NumeroDia dia={d} hoje={hoje} grande selecionado={sel === d} />
									</button>
									{ps.map((p) => (
										<Link
											key={p.id}
											href={`/criativos/${p.id}`}
											data-pub={p.id}
											{...arrastar(p)}
											className={cn(
												"flex flex-col gap-1.5 rounded-[10px] p-2.5 text-texto",
												arrastando === p.id && "opacity-40",
											)}
											style={{ background: SITUACOES[p.situacao].bg }}
										>
											<span className="font-semibold text-xs" style={{ color: SITUACOES[p.situacao].fg }}>
												{hora(p.em)} · {ROTULO_TIPO[p.tipo]}
											</span>
											<span className="font-medium text-[13px] leading-snug">{p.nome}</span>
											<span className="text-[11px] text-texto-2">{p.cliente}</span>
										</Link>
									))}
									{!ps.length && (
										<span className="rounded-[10px] border border-borda-forte border-dashed p-2.5 text-center text-suave text-xs">
											Livre
										</span>
									)}
								</div>
							);
						})}
					</div>
				)}
			</main>

			<aside className="hidden w-[340px] flex-none flex-col gap-4 lg:flex">
				{podeAgendar && (
					<Button className="h-12 rounded-xl font-semibold" onClick={() => setAgendando(true)}>
						<Plus className="size-4" /> Agendar publicação
					</Button>
				)}
				<section className="flex flex-col gap-3.5 rounded-2xl border border-borda bg-cartao p-5">
					<div className="flex flex-col gap-0.5">
						<span className="font-semibold text-texto-3 text-xs uppercase tracking-[0.06em]">{nomeSel}</span>
						<h2 className="font-semibold text-xl">{diaTitulo(sel)}</h2>
					</div>
					{selDoDia.map((p) => (
						<CartaoPublicacao key={p.id} p={p} podeAgendar={podeAgendar} reagendar={(d, h) => mover(p.id, d, h)} />
					))}
					{!selDoDia.length && (
						<p className="px-2 py-5 text-center text-sm text-suave">Nenhuma publicação neste dia.</p>
					)}
				</section>
				<section className="flex flex-col gap-2.5 rounded-2xl border border-borda bg-cartao p-5 text-sm">
					<h2 className="mb-1 font-semibold text-texto-3 text-xs uppercase tracking-[0.06em]">
						{MESES[mesNum(props.dia)]?.replace(/^./, (c) => c.toUpperCase())} em números
					</h2>
					{numeros.map((n) => (
						<div key={n.nome} className="flex justify-between">
							<span className="text-texto-2">{n.nome}</span>
							<strong className={cn("tabular-nums", n.cor)}>{n.v}</strong>
						</div>
					))}
					{podeAgendar && (
						<p className="mt-1 text-texto-3 text-xs leading-normal">
							Arraste uma publicação para outro dia para reagendar.
						</p>
					)}
				</section>
			</aside>

			{/* ── Celular ──────────────────────────────────────────── */}
			<div className="flex flex-col gap-4 lg:hidden">
				<div className="flex items-center justify-between gap-2">
					<div className="flex items-center gap-1">
						<h1 className="font-bold text-xl">{tituloMes(vistaCel === "semana" ? semanaInicio : props.dia)}</h1>
						<button
							type="button"
							aria-label="Anterior"
							onClick={() => anterior(vistaCel)}
							className="grid size-8 place-items-center text-texto-2"
						>
							<ChevronLeft className="size-4" />
						</button>
						<button
							type="button"
							aria-label="Próximo"
							onClick={() => proximo(vistaCel)}
							className="grid size-8 place-items-center text-texto-2"
						>
							<ChevronRight className="size-4" />
						</button>
					</div>
					<AlternarVista valor={vistaCel} mudar={setVistaCel} compacto />
				</div>
				{clientes.length > 1 && (
					<SelectFiltro
						rotulo="Cliente"
						value={clienteId ?? ""}
						onChange={(e) => ir({ cliente: e.target.value || null })}
						className="flex-1"
						classeRotulo="w-full"
					>
						<option value="">Todos</option>
						{clientes.map((c) => (
							<option key={c.id} value={c.id}>
								{c.nome}
							</option>
						))}
					</SelectFiltro>
				)}
				{vistaCel === "semana" ? (
					<div className="grid grid-cols-7 gap-1">
						{semana.map((d) => (
							<button
								type="button"
								key={d}
								aria-pressed={sel === d}
								onClick={() => escolher(d)}
								className={cn(
									"flex flex-col items-center gap-1 rounded-xl py-2",
									sel === d ? "bg-texto text-white" : d === hoje ? "bg-destaque-bg text-texto" : "bg-cartao text-texto",
								)}
							>
								<span className="text-[11px] opacity-80">{SEMANA[diaDaSemana(d)]}</span>
								<span className="font-bold text-[17px]">{nDia(d)}</span>
								<Pontos ps={doDia(d)} />
							</button>
						))}
					</div>
				) : (
					<div className="rounded-2xl border border-borda bg-cartao p-2">
						<div className="grid grid-cols-7 text-center">
							{SEMANA.map((d) => (
								<span key={d} className="py-1 font-semibold text-[11px] text-texto-3">
									{d[0]}
								</span>
							))}
							{grade.map((d) => (
								<button
									type="button"
									key={d}
									aria-pressed={sel === d}
									onClick={() => escolher(d)}
									className={cn(
										"flex flex-col items-center gap-0.5 rounded-lg py-1.5",
										!d.startsWith(mesAtual) && "text-suave",
										sel === d && "bg-texto text-white",
									)}
								>
									<span className={cn("font-semibold text-sm", d === hoje && sel !== d && "text-destaque")}>
										{nDia(d)}
									</span>
									<Pontos ps={doDia(d)} />
								</button>
							))}
						</div>
					</div>
				)}
				<h2 className="font-semibold text-texto-3 text-xs uppercase tracking-[0.06em]">
					{nomeSel} · {diaTitulo(sel)}
				</h2>
				{selDoDia.map((p) => (
					<Link
						key={p.id}
						href={`/criativos/${p.id}`}
						className="flex gap-3 rounded-[14px] border border-borda bg-cartao px-3.5 py-3 text-texto"
					>
						<span className="flex w-[46px] flex-none flex-col">
							<strong className="text-[15px]">{hora(p.em)}</strong>
							<span className="text-[11px] text-texto-3">{ROTULO_TIPO[p.tipo]}</span>
						</span>
						<span
							className="flex min-w-0 flex-1 flex-col gap-1 border-l-[3px] pl-3"
							style={{ borderColor: SITUACOES[p.situacao].fg }}
						>
							<span className="font-semibold text-sm">{p.nome}</span>
							<span className="text-texto-3 text-xs">{p.cliente}</span>
							<Etiqueta s={p.situacao} />
						</span>
					</Link>
				))}
				{!selDoDia.length && <p className="p-6 text-center text-sm text-suave">Nenhuma publicação neste dia.</p>}
				{podeAgendar && (
					<button
						type="button"
						onClick={() => setAgendando(true)}
						className="h-12 rounded-xl border border-[#D6D3D1] border-dashed text-sm text-texto"
					>
						+ Agendar publicação
					</button>
				)}
			</div>

			{agendando && (
				<DialogoAgendar
					pendentes={pendentes}
					dia={sel}
					fechar={() => setAgendando(false)}
					feito={(d) => {
						setAgendando(false);
						if (d.slice(0, 7) === mesAtual) setSel(d);
						router.refresh();
					}}
				/>
			)}
		</div>
	);
}

function AlternarVista({
	valor,
	mudar,
	compacto,
}: {
	valor: "mes" | "semana";
	mudar: (v: "mes" | "semana") => void;
	compacto?: boolean;
}) {
	const opcoes = (compacto ? ["semana", "mes"] : ["mes", "semana"]) as ("mes" | "semana")[];
	return (
		<div role="radiogroup" aria-label="Visualização" className="flex gap-0.5 rounded-[10px] bg-[#F5F5F4] p-[3px]">
			{opcoes.map((v) => (
				// biome-ignore lint/a11y/useSemanticElements: alternador segmentado
				<button
					type="button"
					role="radio"
					key={v}
					aria-checked={valor === v}
					onClick={() => mudar(v)}
					className={cn(
						"rounded-lg text-[13px] text-texto",
						compacto ? "h-7 px-2.5 text-xs" : "h-[30px] px-3.5",
						valor === v ? "bg-cartao font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-texto-2",
					)}
				>
					{v === "mes" ? "Mês" : "Semana"}
				</button>
			))}
		</div>
	);
}

function Legenda() {
	return (
		<div className="flex flex-wrap gap-3.5 text-texto-2 text-xs">
			{(Object.keys(SITUACOES) as SituacaoPublicacao[]).map((s) => (
				<span key={s} className="flex items-center gap-1.5">
					<span
						className="size-2.5 rounded-[3px] border"
						style={{ background: SITUACOES[s].bg, borderColor: SITUACOES[s].fg }}
					/>
					{SITUACOES[s].rotulo}
				</span>
			))}
		</div>
	);
}

function NumeroDia({
	dia,
	hoje,
	fora,
	grande,
	selecionado,
}: {
	dia: string;
	hoje: string;
	fora?: boolean;
	grande?: boolean;
	selecionado?: boolean;
}) {
	const ehHoje = dia === hoje;
	return (
		<span
			className={cn(
				"pointer-events-none relative flex items-center justify-center self-start rounded-full font-semibold",
				grande ? "h-[30px] min-w-[30px] px-1.5 font-bold text-[15px]" : "h-6 min-w-6 px-1.5 text-xs",
				ehHoje ? "bg-texto text-white" : selecionado ? "bg-destaque-bg" : fora ? "text-suave" : "text-texto",
			)}
		>
			{nDia(dia)}
		</span>
	);
}

function Pontos({ ps }: { ps: Pub[] }) {
	return (
		<span className="flex h-[5px] gap-0.5">
			{ps.slice(0, 3).map((p) => (
				<span key={p.id} className="size-[5px] rounded-full" style={{ background: SITUACOES[p.situacao].fg }} />
			))}
		</span>
	);
}

function Etiqueta({ s }: { s: SituacaoPublicacao }) {
	return (
		<span
			className="self-start rounded-full px-2 py-px font-semibold text-[11px]"
			style={{ background: SITUACOES[s].bg, color: SITUACOES[s].fg }}
		>
			{SITUACOES[s].rotulo}
		</span>
	);
}

function CartaoPublicacao({
	p,
	podeAgendar,
	reagendar,
}: {
	p: Pub;
	podeAgendar: boolean;
	reagendar: (dia: string, hora: string) => Promise<void>;
}) {
	const [editando, setEditando] = useState(false);
	const [quando, setQuando] = useState(`${p.dia}T${hora(p.em)}`);
	const video = p.tipo === "reels" || p.tipo === "stories";
	return (
		<div className="flex flex-col gap-2.5 rounded-xl border border-[#F0EFEC] p-3" data-cartao={p.id}>
			<div className="flex gap-3">
				<span
					className={cn("w-[52px] flex-none rounded-lg", video ? "h-[92px] bg-[#292524]" : "h-[65px] bg-[#EFEEEA]")}
				/>
				<span className="flex min-w-0 flex-1 flex-col gap-[3px]">
					<span className="font-semibold text-texto-2 text-xs tabular-nums">
						{hora(p.em)} · {ROTULO_TIPO[p.tipo]}
					</span>
					<span className="font-medium text-sm leading-snug">{p.nome}</span>
					<span className="text-texto-3 text-xs">{p.cliente}</span>
					<span className="mt-0.5">
						<Etiqueta s={p.situacao} />
					</span>
				</span>
			</div>
			{editando ? (
				<form
					className="flex gap-1.5"
					onSubmit={async (e) => {
						e.preventDefault();
						const [d, h] = quando.split("T");
						if (!d || !h) return;
						await reagendar(d, h);
						setEditando(false);
					}}
				>
					<label htmlFor={`quando-${p.id}`} className="sr-only">
						Novo dia e horário
					</label>
					<Input
						id={`quando-${p.id}`}
						type="datetime-local"
						value={quando}
						onChange={(e) => setQuando(e.target.value)}
						className="h-[34px] flex-1 px-2 text-[13px]"
					/>
					<Button type="submit" className="h-[34px] px-3 text-[13px]">
						Salvar
					</Button>
				</form>
			) : (
				<div className="flex gap-1.5">
					<Button variant="outline" asChild className="h-[34px] flex-1 text-[13px]">
						<Link href={`/criativos/${p.id}`}>Abrir criativo</Link>
					</Button>
					{podeAgendar && p.movel && (
						<Button variant="outline" className="h-[34px] flex-1 text-[13px]" onClick={() => setEditando(true)}>
							Reagendar
						</Button>
					)}
				</div>
			)}
		</div>
	);
}

function DialogoAgendar({
	pendentes,
	dia,
	fechar,
	feito,
}: {
	pendentes: Pendente[];
	dia: string;
	fechar: () => void;
	feito: (dia: string) => void;
}) {
	const [criativoId, setCriativoId] = useState(pendentes[0]?.id ?? "");
	const [quando, setQuando] = useState(`${dia}T10:00`);
	const [salvando, setSalvando] = useState(false);
	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent>
				<DialogTitle>Agendar publicação</DialogTitle>
				<DialogDescription>Escolha o criativo e quando ele vai ao ar.</DialogDescription>
				{pendentes.length ? (
					<form
						id="form-agendar"
						className="flex flex-col gap-4"
						onSubmit={async (e) => {
							e.preventDefault();
							setSalvando(true);
							const r = await agendar(criativoId, quando);
							setSalvando(false);
							if (!r.ok) return void toast.error(r.erro);
							toast.success("Publicação agendada");
							feito(r.dados.dia);
						}}
					>
						<Campo rotulo="Criativo" htmlFor="agendarCriativo">
							<Select id="agendarCriativo" value={criativoId} onChange={(e) => setCriativoId(e.target.value)}>
								{pendentes.map((c) => (
									<option key={c.id} value={c.id}>
										{c.nome} · {c.cliente}
									</option>
								))}
							</Select>
						</Campo>
						<Campo rotulo="Dia e horário" htmlFor="agendarQuando">
							<Input
								id="agendarQuando"
								type="datetime-local"
								value={quando}
								onChange={(e) => setQuando(e.target.value)}
								required
							/>
						</Campo>
					</form>
				) : (
					<p className="text-sm text-texto-2">Todos os criativos em andamento já têm data de publicação.</p>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={fechar}>
						Cancelar
					</Button>
					{pendentes.length > 0 && (
						<Button type="submit" form="form-agendar" disabled={salvando || !criativoId}>
							Agendar
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
