"use client";

import { ChevronLeft, ChevronRight, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { CargaPessoa } from "@/lib/capacidade";
import { fmtHoras, SELOS, somar } from "@/lib/capacidade-comum";
import { type Area, FASES, type Fase, ROTULO_FASE } from "@/lib/fluxo";
import { dataCurta, deIso, ROTULO_AREA } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { atribuir } from "./acoes";

const COR_FASE: Record<Fase, string> = {
	planejamento: "#3B82F6",
	captacao: "#F97316",
	criacao: "#8B5CF6",
	entrega: "#14B8A6",
};
const PERFIL = { direcao: "Direção", gestor: "Gestor", colaborador: "Colaborador" } as const;
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const diaN = (iso: string) => Number(iso.slice(8));
const mesExt = (iso: string) =>
	[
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
	][Number(iso.slice(5, 7)) - 1];
function rotuloSemana(inicio: string, sexta: string) {
	return inicio.slice(5, 7) === sexta.slice(5, 7)
		? `${diaN(inicio)} a ${diaN(sexta)} de ${mesExt(sexta)}`
		: `${diaN(inicio)} de ${mesExt(inicio)} a ${diaN(sexta)} de ${mesExt(sexta)}`;
}
const curto = (iso: string) => `${diaN(iso)} ${MESES[Number(iso.slice(5, 7)) - 1]}`;

type Bandeja = {
	id: string;
	nome: string;
	cliente: string;
	area: Area;
	passo: string;
	horas: number;
	prazo: string | null;
	sugestaoId: string | null;
};

export function TelaEquipe({
	carga,
	bandeja,
	podeAtribuir,
	podeConvidar,
}: {
	carga: {
		inicio: string;
		sexta: string;
		atual: string;
		ehAtual: boolean;
		hoje: string;
		alerta: number;
		pessoas: CargaPessoa[];
	};
	bandeja: Bandeja[];
	podeAtribuir: boolean;
	podeConvidar: boolean;
	euId: string;
}) {
	const router = useRouter();
	const { inicio, sexta, pessoas, ehAtual, atual } = carga;
	const irSemana = (s: string) => router.push(s === atual ? "/equipe" : `/equipe?semana=${s}`, { scroll: false });
	const totalH = pessoas.reduce((s, p) => s + p.horas, 0);
	const totalCap = pessoas.reduce((s, p) => s + p.capacidade, 0);
	const sobre = pessoas.filter((p) => p.selo === "sobrecarga").length;
	const numeros = [
		{ nome: "Pessoas na equipe", v: String(pessoas.length), cor: "text-texto" },
		{ nome: `Horas alocadas de ${totalCap}h`, v: fmtHoras(totalH), cor: "text-texto" },
		{
			nome: "Criativos nas bandejas",
			v: String(bandeja.length),
			cor: bandeja.length ? "text-[#9A3412]" : "text-texto",
		},
		{ nome: "Sobrecarregados", v: String(sobre), cor: sobre ? "text-[#B91C1C]" : "text-texto" },
	];
	const nomeDe = (id: string | null) => pessoas.find((p) => p.id === id);

	return (
		<div className="mx-auto flex max-w-[1400px] flex-col gap-6">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="flex flex-col gap-1">
					<p className="text-sm text-texto-2">
						Semana de {rotuloSemana(inicio, sexta)}
						{ehAtual ? "" : inicio < atual ? " · já passou" : " · próxima"}
						<span className="lg:hidden">
							{" "}
							· {fmtHoras(totalH)} de {totalCap}h
						</span>
					</p>
					<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Equipe e capacidade</h1>
				</div>
				<div className="flex items-center gap-2">
					<Button
						variant="outline"
						size="icon"
						className="size-9"
						aria-label="Semana anterior"
						onClick={() => irSemana(somar(inicio, -7))}
					>
						<ChevronLeft className="size-4" />
					</Button>
					<Button
						variant="outline"
						size="icon"
						className="size-9"
						aria-label="Próxima semana"
						onClick={() => irSemana(somar(inicio, 7))}
					>
						<ChevronRight className="size-4" />
					</Button>
					{!ehAtual && (
						<Button variant="outline" className="h-9" onClick={() => irSemana(atual)}>
							Esta semana
						</Button>
					)}
					{podeConvidar && (
						<Button asChild className="hidden h-9 lg:inline-flex">
							<Link href="/equipe/acessos?convidar=1">
								<UserPlus className="size-4" /> Convidar pessoa
							</Link>
						</Button>
					)}
				</div>
			</div>

			<div className="hidden grid-cols-4 gap-4 lg:grid">
				{numeros.map((n) => (
					<div key={n.nome} className="flex flex-col gap-1 rounded-2xl border border-borda bg-cartao px-5 py-4">
						<span className={cn("font-bold text-[28px] tabular-nums tracking-tight", n.cor)}>{n.v}</span>
						<span className="text-sm text-texto-2">{n.nome}</span>
					</div>
				))}
			</div>

			<div className="flex flex-col gap-6 lg:flex-row lg:items-start">
				<div className="flex min-w-0 flex-1 flex-col gap-4">
					{pessoas.map((p) => (
						<CartaoPessoa key={p.id} p={p} />
					))}
					<GradeDias pessoas={pessoas} inicio={inicio} hoje={carga.hoje} />
				</div>

				<aside className="flex flex-col gap-4 lg:w-[360px] lg:flex-none">
					<section className="flex flex-col gap-3.5 rounded-2xl border border-borda bg-cartao p-5">
						<div className="flex flex-col gap-1">
							<h2 className="font-semibold text-texto-3 text-xs uppercase tracking-[0.06em]">
								Bandejas por área · {bandeja.length}
							</h2>
							<p className="text-[13px] text-texto-2 leading-normal">
								Criativos esperando alguém puxar.
								{podeAtribuir ? " Atribua direto daqui olhando a carga de cada um." : ""}
							</p>
						</div>
						{bandeja.map((b) => (
							<ItemBandeja
								key={b.id}
								b={b}
								pessoas={pessoas}
								podeAtribuir={podeAtribuir}
								sugestao={nomeDe(b.sugestaoId)}
							/>
						))}
						{!bandeja.length && (
							<p className="py-4 text-center text-sm text-suave">Nenhum criativo esperando. Bandejas vazias.</p>
						)}
					</section>
					<section className="hidden flex-col gap-2 rounded-2xl border border-borda bg-cartao p-5 text-[13px] text-texto-2 leading-relaxed lg:flex">
						<h2 className="font-semibold text-texto-3 text-xs uppercase tracking-[0.06em]">Como a carga é calculada</h2>
						<p>
							Cada criativo tem uma estimativa de horas por passo. A semana soma o que falta no trecho de cada pessoa
							(até a próxima bandeja ou o portal) dos criativos com prazo na semana, mais os atrasados e os sem prazo,
							contra a capacidade de cada um.
						</p>
						<p>
							Acima de {carga.alerta}% a pessoa aparece como <strong className="text-[#B91C1C]">sobrecarregada</strong>.
						</p>
					</section>
				</aside>
			</div>
		</div>
	);
}

function CartaoPessoa({ p }: { p: CargaPessoa }) {
	const selo = SELOS[p.selo];
	const escala = Math.max(p.horas, p.capacidade) || 1;
	const fases = FASES.filter((f) => p.fases[f] > 0);
	const papel = [PERFIL[p.perfil], p.areas.map((a) => ROTULO_AREA[a]).join(" e ")].filter(Boolean).join(" · ");
	return (
		<section className="flex flex-col gap-4 rounded-2xl border border-borda bg-cartao p-5" data-pessoa={p.nomeCurto}>
			<div className="flex items-center gap-3">
				<span className="grid size-10 flex-none place-items-center rounded-full bg-destaque-bg font-semibold text-destaque">
					{p.nomeCurto[0]}
				</span>
				<span className="flex min-w-0 flex-1 flex-col">
					<span className="truncate font-semibold">{p.nome}</span>
					<span className="truncate text-texto-3 text-xs">{papel}</span>
				</span>
				<span
					className="flex flex-none items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold text-xs"
					style={{ background: selo.bg, color: selo.fg }}
				>
					<span className="size-1.5 rounded-full" style={{ background: selo.fg }} />
					{selo.rotulo}
				</span>
				<Link
					href={`/criativos?vista=lista&responsavel=${p.id}`}
					className="hidden flex-none font-medium text-destaque text-sm sm:block"
				>
					Ver pauta
				</Link>
			</div>
			<div className="flex flex-col gap-2">
				<div className="flex items-baseline justify-between text-sm">
					<span className="text-texto-2">
						<strong className="text-texto">{fmtHoras(p.horas)}</strong> de {p.capacidade}h na semana
					</span>
					<strong className="tabular-nums" style={{ color: p.selo === "folga" ? undefined : selo.fg }}>
						{p.pct}%
					</strong>
				</div>
				<div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[#F5F5F4]">
					{fases.map((f) => (
						<span
							key={f}
							title={`${ROTULO_FASE[f]}: ${fmtHoras(p.fases[f])}`}
							className="h-full"
							style={{ width: `${(p.fases[f] / escala) * 100}%`, background: COR_FASE[f] }}
						/>
					))}
				</div>
				{fases.length > 0 && (
					<div className="flex flex-wrap gap-x-3.5 gap-y-1 text-texto-2 text-xs">
						{fases.map((f) => (
							<span key={f} className="flex items-center gap-1.5">
								<span className="size-2 rounded-sm" style={{ background: COR_FASE[f] }} />
								{ROTULO_FASE[f]} {fmtHoras(p.fases[f])}
							</span>
						))}
					</div>
				)}
			</div>
			<div className="grid grid-cols-3 gap-2 border-[#F0EFEC] border-t pt-3 text-texto-2 text-xs">
				<span className="flex flex-col">
					<strong className="text-base text-texto">{p.naPauta}</strong>na pauta
				</span>
				<span className="flex flex-col">
					<strong className={cn("text-base", p.atrasados ? "text-[#B91C1C]" : "text-texto")}>{p.atrasados}</strong>
					{p.atrasados === 1 ? "atrasado" : "atrasados"}
				</span>
				<span className="flex flex-col">
					<strong className="text-base text-texto">{p.proximaEntrega ? curto(p.proximaEntrega) : "—"}</strong>próxima
					entrega
				</span>
			</div>
		</section>
	);
}

function GradeDias({ pessoas, inicio, hoje }: { pessoas: CargaPessoa[]; inicio: string; hoje: string }) {
	const dias = [0, 1, 2, 3, 4].map((k) => somar(inicio, k));
	const NOMES = ["Seg", "Ter", "Qua", "Qui", "Sex"];
	return (
		<section className="hidden flex-col gap-4 rounded-2xl border border-borda bg-cartao p-5 lg:flex">
			<div className="flex items-center justify-between">
				<h2 className="font-semibold text-texto-3 text-xs uppercase tracking-[0.06em]">Horas por dia</h2>
				<span className="flex gap-3 text-texto-2 text-xs">
					<span className="flex items-center gap-1.5">
						<span className="size-2.5 rounded-sm border border-[#BBF7D0] bg-[#F0FDF4]" />
						folga
					</span>
					<span className="flex items-center gap-1.5">
						<span className="size-2.5 rounded-sm border border-[#E7E5E4] bg-[#F5F5F4]" />
						cheio
					</span>
					<span className="flex items-center gap-1.5">
						<span className="size-2.5 rounded-sm border border-[#FCA5A5] bg-[#FEF2F2]" />
						acima de 8h
					</span>
				</span>
			</div>
			<div className="grid grid-cols-[120px_repeat(5,minmax(0,1fr))] gap-1.5 text-sm">
				<span />
				{dias.map((d, i) => (
					<span key={d} className={cn("text-center font-semibold text-texto-3 text-xs", d === hoje && "text-destaque")}>
						{NOMES[i]} {diaN(d)}
					</span>
				))}
				{pessoas.map((p) => (
					<Linha key={p.id} p={p} />
				))}
			</div>
		</section>
	);
}

function Linha({ p }: { p: CargaPessoa }) {
	return (
		<>
			<span className="flex items-center truncate font-semibold">{p.nomeCurto}</span>
			{p.dias.map((h, i) => {
				const cap = p.capacidade / 5;
				const cls =
					h > 8
						? "border-[#FCA5A5] bg-[#FEF2F2] font-semibold text-[#B91C1C]"
						: h >= cap * 0.875
							? "border-[#E7E5E4] bg-[#F5F5F4]"
							: "border-[#BBF7D0] bg-[#F0FDF4]";
				return (
					// biome-ignore lint/suspicious/noArrayIndexKey: os 5 dias úteis, sempre na mesma ordem
					<span key={i} className={cn("flex h-9 items-center justify-center rounded-lg border tabular-nums", cls)}>
						{fmtHoras(h)}
					</span>
				);
			})}
		</>
	);
}

function ItemBandeja({
	b,
	pessoas,
	podeAtribuir,
	sugestao,
}: {
	b: Bandeja;
	pessoas: CargaPessoa[];
	podeAtribuir: boolean;
	sugestao?: CargaPessoa;
}) {
	const router = useRouter();
	const [escolha, setEscolha] = useState(b.sugestaoId ?? pessoas[0]?.id ?? "");
	const [salvando, iniciar] = useTransition();
	const opcoes = [...pessoas].sort(
		(x, y) => Number(y.areas.includes(b.area)) - Number(x.areas.includes(b.area)) || x.pct - y.pct,
	);
	const corArea = b.area === "captacao" ? "#9A3412" : "#5B21B6";
	return (
		<div className="flex flex-col gap-2.5 rounded-xl border border-[#F0EFEC] p-3" data-bandeja={b.id}>
			<span className="flex items-center justify-between gap-2 text-xs">
				<span className="font-semibold" style={{ color: corArea }}>
					{ROTULO_AREA[b.area]} · {b.passo}
				</span>
				<span className="text-texto-3">
					≈ {fmtHoras(b.horas)}
					{b.prazo ? ` · ${dataCurta(deIso(b.prazo))}` : ""}
				</span>
			</span>
			<Link href={`/criativos/${b.id}`} className="flex flex-col">
				<span className="font-medium text-sm">{b.nome}</span>
				<span className="text-texto-3 text-xs">{b.cliente}</span>
			</Link>
			{podeAtribuir ? (
				<>
					<div className="flex gap-1.5">
						<label htmlFor={`atr-${b.id}`} className="sr-only">
							Atribuir a
						</label>
						<select
							id={`atr-${b.id}`}
							value={escolha}
							onChange={(e) => setEscolha(e.target.value)}
							className="h-9 min-w-0 flex-1 cursor-pointer rounded-lg border border-borda-forte bg-cartao px-2.5 text-[13px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
						>
							{opcoes.map((p) => (
								<option key={p.id} value={p.id}>
									{p.nomeCurto} · {p.pct}%{p.areas.includes(b.area) ? "" : " (outra área)"}
								</option>
							))}
						</select>
						<Button
							className="h-9 px-3 text-[13px]"
							disabled={salvando || !escolha}
							onClick={() =>
								iniciar(async () => {
									const r = await atribuir(b.id, escolha);
									if (!r.ok) return void toast.error(r.erro);
									const quem = pessoas.find((p) => p.id === escolha)?.nomeCurto;
									toast.success(`${b.nome} foi para ${quem}`);
									router.refresh();
								})
							}
						>
							Atribuir
						</Button>
					</div>
					{sugestao && (
						<span className="text-texto-3 text-xs">
							Sugestão: {sugestao.nomeCurto} ({sugestao.pct}% da semana)
						</span>
					)}
				</>
			) : (
				sugestao && (
					<span className="text-texto-3 text-xs">
						Quem tem mais folga: {sugestao.nomeCurto} ({sugestao.pct}%)
					</span>
				)
			)}
		</div>
	);
}
