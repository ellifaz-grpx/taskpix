"use client";

import { ArrowDown, ArrowUp, Check, Lock, Pencil, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/campos";
import { Input } from "@/components/ui/input";
import {
	GRUPOS_DE_REGRAS,
	OPCOES_PORTAL,
	PORTAL_FIXO,
	REGRAS,
	TIPOS_DE_LISTA,
	type TipoLista,
} from "@/lib/configuracoes-comum";
import { EVENTOS, type Evento, ORDEM_EVENTOS, SO_EMAIL } from "@/lib/eventos";
import { FASES, ORDEM_PASSOS, PASSOS, type Passo, ROTULO_FASE, ROTULO_TIPO, type TipoCriativo } from "@/lib/fluxo";
import { cn } from "@/lib/utils";
import * as acoes from "./acoes";

const COR_FASE = { planejamento: "#3B82F6", captacao: "#F97316", criacao: "#8B5CF6", entrega: "#14B8A6" } as const;
const TIPOS: TipoCriativo[] = ["reels", "post", "carrossel", "stories", "anuncio"];

/** Botão "Salvar alterações" com o estado de quem salva. */
function useSalvar() {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const salvar = (fn: () => Promise<{ ok: true } | { ok: false; erro: string }>, msg = "Alterações salvas") =>
		iniciar(async () => {
			const r = await fn();
			if (!r.ok) return void toast.error(r.erro);
			toast.success(msg);
			router.refresh();
		});
	return { salvando, salvar };
}

function Rodape({ sujo, salvando, salvar }: { sujo: boolean; salvando: boolean; salvar: () => void }) {
	return (
		<div className="sticky bottom-20 -mx-5 -mb-5 flex items-center justify-end gap-3 rounded-b-2xl border-borda border-t bg-cartao/95 px-5 py-3 backdrop-blur lg:bottom-0 lg:-mx-7 lg:-mb-7 lg:px-7">
			{sujo && <span className="text-[13px] text-texto-3">Alterações não salvas</span>}
			<Button onClick={salvar} disabled={!sujo || salvando} className="h-11 px-5 shadow-sm">
				{salvando ? "Salvando…" : "Salvar alterações"}
			</Button>
		</div>
	);
}

function Interruptor({
	ligado,
	mudar,
	rotulo,
	travado,
}: {
	ligado: boolean;
	mudar?: (v: boolean) => void;
	rotulo: string;
	travado?: boolean;
}) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={ligado}
			aria-label={rotulo}
			disabled={travado}
			onClick={() => mudar?.(!ligado)}
			className={cn(
				"relative h-6 w-11 flex-none rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60",
				ligado ? "bg-destaque" : "bg-[#D6D3D1]",
			)}
		>
			<span
				className={cn(
					"absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]",
					ligado ? "left-[22px]" : "left-0.5",
				)}
			/>
		</button>
	);
}

// ── Metas e regras ─────────────────────────────────────────────────────

export function SecaoMetas({ regras }: { regras: Record<string, number> }) {
	const [v, setV] = useState<Record<string, string>>(
		Object.fromEntries(Object.entries(regras).map(([k, n]) => [k, String(n).replace(".", ",")])),
	);
	const { salvando, salvar } = useSalvar();
	const mudados = Object.fromEntries(
		Object.entries(v)
			.map(([k, s]) => [k, Number(s.replace(",", "."))] as const)
			.filter(([k, n]) => n !== regras[k]),
	);
	return (
		<div className="flex flex-col gap-5">
			{GRUPOS_DE_REGRAS.map((g) => (
				<section key={g.nome} className="flex flex-col rounded-xl border border-borda">
					<h3 className="border-borda border-b px-4 py-3 font-semibold text-sm">{g.nome}</h3>
					{g.chaves.map((k) => {
						const r = REGRAS[k];
						if (!r) return null;
						return (
							<label
								key={k}
								htmlFor={`regra-${k}`}
								className="flex items-center justify-between gap-4 border-[#F5F5F4] border-b px-4 py-3 last:border-0"
							>
								<span className="flex min-w-0 flex-col">
									<span className="font-medium text-sm">{r.nome}</span>
									<span className="text-texto-3 text-xs">{r.ajuda}</span>
								</span>
								<span className="flex flex-none items-center gap-2">
									<Input
										id={`regra-${k}`}
										inputMode={r.decimal ? "decimal" : "numeric"}
										value={v[k] ?? ""}
										onChange={(e) => setV({ ...v, [k]: e.target.value })}
										className="h-9 w-20 text-right tabular-nums"
									/>
									<span className="w-20 text-[13px] text-texto-2">{r.unidade}</span>
								</span>
							</label>
						);
					})}
				</section>
			))}
			<Rodape
				sujo={Object.keys(mudados).length > 0}
				salvando={salvando}
				salvar={() => salvar(() => acoes.salvarRegras(mudados))}
			/>
		</div>
	);
}

// ── Horas estimadas ────────────────────────────────────────────────────

const fmtTotal = (h: number) => {
	const hh = Math.floor(h);
	const mm = Math.round((h - hh) * 60);
	return mm ? `${hh}h${String(mm).padStart(2, "0")}` : `${hh}h`;
};

export function SecaoHoras({ horas }: { horas: { passo: Passo; tipo: TipoCriativo; horas: number }[] }) {
	const chave = (p: Passo, t: TipoCriativo) => `${p}:${t}`;
	const inicial = Object.fromEntries(horas.map((h) => [chave(h.passo, h.tipo), h.horas]));
	const [v, setV] = useState<Record<string, string>>(
		Object.fromEntries(Object.entries(inicial).map(([k, n]) => [k, String(n).replace(".", ",")])),
	);
	const { salvando, salvar } = useSalvar();
	const num = (k: string) => Number((v[k] ?? "0").replace(",", ".")) || 0;
	const contam = ORDEM_PASSOS.filter((p) => PASSOS[p].contaHoras);
	const mudadas = contam.flatMap((p) =>
		TIPOS.flatMap((t) => {
			const k = chave(p, t);
			return num(k) !== (inicial[k] ?? 0) ? [{ passo: p, tipo: t, horas: num(k) }] : [];
		}),
	);
	const nota = (p: Passo) =>
		PASSOS[p].contaHoras ? null : p === "aprovacao" ? "tempo do cliente" : p === "todo" ? "fila" : "recebimento";
	return (
		<div className="flex flex-col gap-4">
			<div className="overflow-x-auto rounded-xl border border-borda">
				<table className="w-full min-w-[620px] text-sm">
					<thead>
						<tr className="border-borda border-b text-left text-texto-3 text-xs">
							<th className="px-4 py-2.5 font-semibold">Passo</th>
							{TIPOS.map((t) => (
								<th key={t} className="px-2 py-2.5 text-center font-semibold">
									{ROTULO_TIPO[t]}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{ORDEM_PASSOS.map((p) => (
							<tr key={p} className="border-[#F5F5F4] border-b">
								<td className="px-4 py-1.5">
									<span className="flex items-center gap-2">
										<span className="size-2 flex-none rounded-full" style={{ background: COR_FASE[PASSOS[p].fase] }} />
										<span className="flex flex-col">
											<span className="font-medium">{PASSOS[p].rotulo}</span>
											{nota(p) && <span className="text-[11px] text-texto-3">{nota(p)}</span>}
										</span>
									</span>
								</td>
								{TIPOS.map((t) => (
									<td key={t} className="px-2 py-1.5 text-center">
										{PASSOS[p].contaHoras ? (
											<Input
												aria-label={`${PASSOS[p].rotulo} em ${ROTULO_TIPO[t]}, horas`}
												inputMode="decimal"
												value={v[chave(p, t)] ?? "0"}
												onChange={(e) => setV({ ...v, [chave(p, t)]: e.target.value })}
												className="mx-auto h-8 w-16 px-2 text-center tabular-nums"
											/>
										) : (
											<span className="text-suave">—</span>
										)}
									</td>
								))}
							</tr>
						))}
						<tr className="bg-fundo font-semibold">
							<td className="px-4 py-2.5">Total por criativo</td>
							{TIPOS.map((t) => (
								<td key={t} className="px-2 py-2.5 text-center tabular-nums">
									{fmtTotal(contam.reduce((s, p) => s + num(chave(p, t)), 0))}
								</td>
							))}
						</tr>
					</tbody>
				</table>
			</div>
			<p className="text-[13px] text-texto-3 leading-relaxed">
				Valores em horas (0,25 = 15 min). Passos com — não contam na carga: são fila (recebimento e ToDo) ou tempo do
				cliente (aprovação). Captação é por peça: numa diária com vários criativos, o tempo é dividido entre eles.
			</p>
			<Rodape
				sujo={mudadas.length > 0}
				salvando={salvando}
				salvar={() => salvar(() => acoes.salvarHoras(mudadas), "Horas estimadas salvas")}
			/>
		</div>
	);
}

// ── Listas ─────────────────────────────────────────────────────────────

type Item = { id: string; tipo: TipoLista; valor: string; ordem: number; ativo: boolean };

export function SecaoListas({ listas }: { listas: Item[] }) {
	return (
		<div className="flex flex-col gap-5">
			<section className="flex flex-col gap-2.5 rounded-xl border border-borda p-4">
				<h3 className="flex items-center gap-2 font-semibold text-sm">
					Tipos de criativo <Lock className="size-3.5 text-suave" aria-label="fixo" />
				</h3>
				<div className="flex flex-wrap gap-1.5">
					{TIPOS.map((t) => (
						<span key={t} className="rounded-full border border-borda bg-fundo px-3 py-1 text-[13px]">
							{ROTULO_TIPO[t]}
						</span>
					))}
				</div>
				<p className="text-texto-3 text-xs">Os formatos são fixos: cada um tem prévia, horas e checklist próprios.</p>
			</section>
			{(Object.keys(TIPOS_DE_LISTA) as TipoLista[]).map((tipo) => (
				<Lista key={tipo} tipo={tipo} itens={listas.filter((l) => l.tipo === tipo)} />
			))}
			<p className="text-[13px] text-texto-3">
				Renomear muda as escolhas daqui para frente; o que já foi salvo continua com o nome antigo. Desativar tira o
				item das opções sem apagar o histórico.
			</p>
		</div>
	);
}

function Lista({ tipo, itens }: { tipo: TipoLista; itens: Item[] }) {
	const router = useRouter();
	const [novo, setNovo] = useState("");
	const [editando, setEditando] = useState<string | null>(null);
	const [texto, setTexto] = useState("");
	const [ocupado, iniciar] = useTransition();
	const rodar = (fn: () => Promise<{ ok: true } | { ok: false; erro: string }>, depois?: () => void) =>
		iniciar(async () => {
			const r = await fn();
			if (!r.ok) return void toast.error(r.erro);
			depois?.();
			router.refresh();
		});
	const mover = (i: number, d: -1 | 1) => {
		const ids = itens.map((x) => x.id);
		const j = i + d;
		if (j < 0 || j >= ids.length) return;
		[ids[i], ids[j]] = [ids[j] as string, ids[i] as string];
		rodar(() => acoes.reordenarLista(tipo, ids));
	};
	return (
		<section className="flex flex-col gap-2.5 rounded-xl border border-borda p-4" data-lista={tipo}>
			<h3 className="font-semibold text-sm">
				{TIPOS_DE_LISTA[tipo]} <span className="font-normal text-texto-3">· {itens.filter((i) => i.ativo).length}</span>
			</h3>
			<ul className="flex flex-col divide-y divide-[#F5F5F4]">
				{itens.map((it, i) => (
					<li key={it.id} className="flex items-center gap-2 py-1.5">
						{editando === it.id ? (
							<form
								className="flex flex-1 gap-1.5"
								onSubmit={(e) => {
									e.preventDefault();
									rodar(
										() => acoes.renomearItem(it.id, texto),
										() => setEditando(null),
									);
								}}
							>
								<Input
									aria-label="Novo nome"
									value={texto}
									onChange={(e) => setTexto(e.target.value)}
									className="h-8 flex-1"
								/>
								<Button type="submit" size="icon" className="size-8" aria-label="Salvar nome" disabled={ocupado}>
									<Check className="size-4" />
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="size-8"
									aria-label="Cancelar"
									onClick={() => setEditando(null)}
								>
									<X className="size-4" />
								</Button>
							</form>
						) : (
							<>
								<span className={cn("flex-1 text-sm", !it.ativo && "text-suave line-through")}>{it.valor}</span>
								<button
									type="button"
									aria-label={`Subir ${it.valor}`}
									disabled={ocupado || i === 0}
									onClick={() => mover(i, -1)}
									className="grid size-7 place-items-center rounded text-texto-3 hover:bg-fundo disabled:opacity-30"
								>
									<ArrowUp className="size-3.5" />
								</button>
								<button
									type="button"
									aria-label={`Descer ${it.valor}`}
									disabled={ocupado || i === itens.length - 1}
									onClick={() => mover(i, 1)}
									className="grid size-7 place-items-center rounded text-texto-3 hover:bg-fundo disabled:opacity-30"
								>
									<ArrowDown className="size-3.5" />
								</button>
								<button
									type="button"
									aria-label={`Renomear ${it.valor}`}
									onClick={() => {
										setEditando(it.id);
										setTexto(it.valor);
									}}
									className="grid size-7 place-items-center rounded text-texto-3 hover:bg-fundo"
								>
									<Pencil className="size-3.5" />
								</button>
								<Interruptor
									ligado={it.ativo}
									rotulo={`${it.valor} ativo`}
									mudar={(v) => rodar(() => acoes.ativarItem(it.id, v))}
								/>
							</>
						)}
					</li>
				))}
			</ul>
			<form
				className="flex gap-1.5"
				onSubmit={(e) => {
					e.preventDefault();
					if (!novo.trim()) return;
					rodar(
						() => acoes.adicionarItem(tipo, novo),
						() => setNovo(""),
					);
				}}
			>
				<Input
					aria-label={`Novo item em ${TIPOS_DE_LISTA[tipo]}`}
					placeholder="Novo item"
					value={novo}
					onChange={(e) => setNovo(e.target.value)}
					className="h-9 flex-1"
				/>
				<Button type="submit" variant="outline" className="h-9" disabled={ocupado || !novo.trim()}>
					<Plus className="size-4" /> Adicionar
				</Button>
			</form>
		</section>
	);
}

// ── Notificações ───────────────────────────────────────────────────────

const QUEM: Record<Evento, string> = {
	mencao: "Quem foi mencionado",
	bandeja: "Pessoas da área que recebe",
	criativo_atribuido: "Quem passou a ser responsável",
	ajuste_cliente: "Responsável pelo criativo",
	criativo_atrasado: "Responsável, no dia seguinte ao prazo",
	aprovado_cliente: "Responsável e gestor do projeto",
	liberacao_pedido: "Direção",
	liberacao_decidida: "Quem pediu",
	contrato_vencendo: "Direção",
	cliente_status: "Direção e gestores",
	novo_link_portal: "Gestor do projeto",
	resumo_dia: "Todo dia às 8h, só por e-mail",
};

export function SecaoNotificacoes({ padrao }: { padrao: Record<Evento, { sistema: boolean; email: boolean }> }) {
	const [v, setV] = useState(padrao);
	const { salvando, salvar } = useSalvar();
	const sujo = ORDEM_EVENTOS.some((e) => v[e].sistema !== padrao[e].sistema || v[e].email !== padrao[e].email);
	return (
		<div className="flex flex-col gap-4">
			<div className="overflow-x-auto rounded-xl border border-borda">
				<table className="w-full min-w-[560px] text-sm">
					<thead>
						<tr className="border-borda border-b text-left text-texto-3 text-xs">
							<th className="px-4 py-2.5 font-semibold">Quando</th>
							<th className="px-2 py-2.5 text-center font-semibold">No sistema</th>
							<th className="px-2 py-2.5 text-center font-semibold">E-mail</th>
							<th className="px-2 py-2.5 text-center font-semibold">WhatsApp</th>
						</tr>
					</thead>
					<tbody>
						{ORDEM_EVENTOS.map((e) => (
							<tr key={e} className="border-[#F5F5F4] border-b last:border-0">
								<td className="px-4 py-2.5">
									<span className="flex flex-col">
										<span className="font-medium">{EVENTOS[e].nome}</span>
										<span className="text-texto-3 text-xs">{QUEM[e]}</span>
									</span>
								</td>
								<td className="px-2 text-center">
									{SO_EMAIL.includes(e) ? (
										<span className="text-suave">—</span>
									) : (
										<span className="inline-flex">
											<Interruptor
												ligado={v[e].sistema}
												rotulo={`${EVENTOS[e].nome} no sistema`}
												mudar={(x) => setV({ ...v, [e]: { ...v[e], sistema: x } })}
											/>
										</span>
									)}
								</td>
								<td className="px-2 text-center">
									<span className="inline-flex">
										<Interruptor
											ligado={v[e].email}
											rotulo={`${EVENTOS[e].nome} por e-mail`}
											mudar={(x) => setV({ ...v, [e]: { ...v[e], email: x } })}
										/>
									</span>
								</td>
								<td className="px-2 text-center">
									<span className="inline-flex">
										<Interruptor ligado={false} rotulo={`${EVENTOS[e].nome} por WhatsApp`} travado />
									</span>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<p className="text-[13px] text-texto-3 leading-relaxed">
				Este é o padrão da equipe. Cada pessoa pode mudar o seu em{" "}
				<Link href="/notificacoes/preferencias" className="font-medium text-destaque">
					Notificações › Preferências
				</Link>
				. WhatsApp chega numa próxima versão.
			</p>
			<Rodape sujo={sujo} salvando={salvando} salvar={() => salvar(() => acoes.salvarNotificacoes(v))} />
		</div>
	);
}

// ── Portal ─────────────────────────────────────────────────────────────

export function SecaoPortal({ portal, regras }: { portal: Record<string, boolean>; regras: Record<string, number> }) {
	const [v, setV] = useState(portal);
	const { salvando, salvar } = useSalvar();
	const sujo = Object.keys(v).some((k) => v[k] !== portal[k]);
	return (
		<div className="flex flex-col gap-4">
			<section className="flex flex-col rounded-xl border border-borda">
				{PORTAL_FIXO.map((o) => (
					<div key={o.nome} className="flex items-center justify-between gap-4 border-[#F5F5F4] border-b px-4 py-3">
						<span className="flex flex-col">
							<span className="font-medium text-sm">{o.nome}</span>
							<span className="text-texto-3 text-xs">{o.ajuda}</span>
						</span>
						<Interruptor ligado rotulo={o.nome} travado />
					</div>
				))}
				{Object.entries(OPCOES_PORTAL).map(([k, o]) => (
					<div
						key={k}
						className="flex items-center justify-between gap-4 border-[#F5F5F4] border-b px-4 py-3 last:border-0"
					>
						<span className="flex flex-col">
							<span className="font-medium text-sm">{o.nome}</span>
							<span className="text-texto-3 text-xs">{o.ajuda}</span>
						</span>
						<Interruptor ligado={!!v[k]} rotulo={o.nome} mudar={(x) => setV({ ...v, [k]: x })} />
					</div>
				))}
			</section>
			<p className="text-[13px] text-texto-3">
				O link vale {regras["portal.validade_dias"]} dias e o lembrete sai {regras["portal.lembrete_dias"]} dias depois
				do envio. Esses prazos ficam em{" "}
				<Link href="/configuracoes/metas" className="font-medium text-destaque">
					Metas e regras
				</Link>
				.
			</p>
			<Rodape sujo={sujo} salvando={salvando} salvar={() => salvar(() => acoes.salvarPortal(v))} />
		</div>
	);
}

// ── Empresa ────────────────────────────────────────────────────────────

export function SecaoEmpresa({ empresa }: { empresa: { nome: string; cnpj: string; email: string } }) {
	const [v, setV] = useState(empresa);
	const { salvando, salvar } = useSalvar();
	const sujo = v.nome !== empresa.nome || v.cnpj !== empresa.cnpj || v.email !== empresa.email;
	return (
		<div className="flex flex-col gap-4">
			<div className="grid gap-4 sm:grid-cols-2">
				<Campo rotulo="Nome da agência" htmlFor="emp-nome">
					<Input id="emp-nome" value={v.nome} onChange={(e) => setV({ ...v, nome: e.target.value })} />
				</Campo>
				<Campo rotulo="CNPJ" htmlFor="emp-cnpj">
					<Input
						id="emp-cnpj"
						inputMode="numeric"
						placeholder="00.000.000/0000-00"
						value={v.cnpj}
						onChange={(e) => setV({ ...v, cnpj: e.target.value })}
					/>
				</Campo>
				<Campo
					rotulo="E-mail de contato"
					htmlFor="emp-email"
					dica="Aparece no portal para o cliente falar com a agência."
				>
					<Input
						id="emp-email"
						type="email"
						placeholder="contato@girapix.com.br"
						value={v.email}
						onChange={(e) => setV({ ...v, email: e.target.value })}
					/>
				</Campo>
				<Campo rotulo="Fuso horário" htmlFor="emp-fuso" dica="Todos os prazos e horários usam este fuso.">
					<Input id="emp-fuso" value="Brasília (GMT-3)" disabled />
				</Campo>
			</div>
			<Rodape sujo={sujo} salvando={salvando} salvar={() => salvar(() => acoes.salvarEmpresa(v))} />
		</div>
	);
}

// ── Fluxo (só leitura) ─────────────────────────────────────────────────

export function SecaoFluxo() {
	return (
		<div className="flex flex-col gap-4">
			{FASES.map((f, n) => (
				<section key={f} className="flex flex-col gap-3 rounded-xl border border-borda p-4">
					<h3 className="flex items-center gap-2 font-semibold text-sm">
						<span className="size-2.5 rounded-full" style={{ background: COR_FASE[f] }} />
						{n + 1} · {ROTULO_FASE[f]}
					</h3>
					<div className="flex flex-wrap gap-2">
						{ORDEM_PASSOS.filter((p) => PASSOS[p].fase === f).map((p) => {
							const def: { rotulo: string; recebimento?: string } = PASSOS[p];
							return (
								<span
									key={p}
									className="flex items-center gap-2 rounded-lg border border-borda bg-fundo px-3 py-1.5 text-[13px]"
								>
									{def.rotulo}
									{def.recebimento && (
										<span className="rounded-full bg-[#FFF7ED] px-2 py-px font-semibold text-[#9A3412] text-[11px]">
											recebimento
										</span>
									)}
								</span>
							);
						})}
					</div>
				</section>
			))}
			<p className="text-[13px] text-texto-3 leading-relaxed">
				Passos de <strong>recebimento</strong> são os que caem na bandeja da área para alguém puxar. Nesta versão o
				fluxo é fixo: as regras de bandeja, portal, carga e indicadores dependem dele.
			</p>
		</div>
	);
}
