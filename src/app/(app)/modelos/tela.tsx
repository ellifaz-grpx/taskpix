"use client";

import { Check, Copy, LayoutTemplate, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Vazio } from "@/components/estados";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Campo, Select, Textarea } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { type FormatoCriativo, nomeDoCriativo, ROTULO_TIPO, TIPOS_CRIATIVO, type TipoCriativo } from "@/lib/fluxo";
import { dataCurta, deIso, plural } from "@/lib/formato";
import type { ModeloCompleto } from "@/lib/modelos";
import {
	datasDoItem,
	nomeDaPauta,
	nomeDoMes,
	RECORRENCIAS,
	type Recorrencia,
	ROTULO_RECORRENCIA,
	SEMANAS,
} from "@/lib/modelos-comum";
import { cn } from "@/lib/utils";
import * as acoes from "./acoes";

type Projeto = { id: string; nome: string; cliente: string; statusCliente: string };
type Item = ModeloCompleto["itens"][number];

const fmtH = (h: number) => `${String(Math.round(h * 100) / 100).replace(".", ",")}h`;
const tiposDo = (m: ModeloCompleto) => Array.from(new Set(m.itens.map((i) => ROTULO_TIPO[i.tipo])));

/** Área onde o criativo nasce: Reels e Stories passam pela Captação; o resto vai direto para a Criação. */
const areaDo = (t: TipoCriativo) => (t === "reels" || t === "stories" ? "Captação" : "Criação");
const COR_AREA: Record<string, string> = { Captação: "#F97316", Criação: "#8B5CF6" };

export function TelaModelos({
	modelos,
	selecionado,
	diasUteis,
	projetos,
	editorias,
	meses,
	podeEditar,
}: {
	modelos: ModeloCompleto[];
	selecionado: string | null;
	diasUteis: number;
	projetos: Projeto[];
	editorias: string[];
	meses: string[];
	podeEditar: boolean;
}) {
	const router = useRouter();
	const caminho = usePathname();
	const [editando, setEditando] = useState<ModeloCompleto | "novo" | null>(null);
	const atual = modelos.find((m) => m.id === selecionado) ?? null;
	const escolher = (id: string) => router.replace(`${caminho}?m=${id}`, { scroll: false });

	return (
		<div className="mx-auto flex max-w-[1400px] flex-col gap-5 lg:gap-6">
			<header className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<p className="text-sm text-texto-3">Configure uma vez, use todo mês</p>
					<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">Modelos de pauta</h1>
				</div>
				{podeEditar && (
					<Button variant="outline" onClick={() => setEditando("novo")}>
						<Plus className="size-4" /> Novo modelo
					</Button>
				)}
			</header>

			{modelos.length === 0 ? (
				<section className="rounded-2xl border border-borda bg-cartao">
					<Vazio
						icone={LayoutTemplate}
						titulo="Nenhum modelo de pauta ainda"
						descricao="Monte um modelo com os criativos que se repetem todo mês e crie a pauta do cliente em um clique."
						acao={podeEditar ? <Button onClick={() => setEditando("novo")}>Criar o primeiro modelo</Button> : undefined}
					/>
				</section>
			) : (
				<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
					{/* Lista de modelos: cartões no computador, fichas roláveis no celular. */}
					<nav aria-label="Modelos" className="-mx-4 lg:mx-0 lg:w-[260px] lg:shrink-0">
						<ul className="flex gap-2 overflow-x-auto px-4 pb-1 lg:flex-col lg:gap-3 lg:overflow-visible lg:px-0">
							{modelos.map((m) => {
								const on = m.id === atual?.id;
								return (
									<li key={m.id} className="shrink-0">
										<button
											type="button"
											onClick={() => escolher(m.id)}
											aria-current={on ? "true" : undefined}
											className={cn(
												"rounded-full border bg-cartao px-4 py-2 text-left text-sm lg:w-full lg:rounded-xl lg:px-4 lg:py-3.5",
												on ? "border-texto ring-1 ring-texto" : "border-borda hover:border-borda-forte",
											)}
										>
											<span className="block font-semibold text-texto">{m.nome}</span>
											<span className="hidden text-suave text-xs lg:mt-1 lg:block">
												{plural(m.itens.length, "criativo", "criativos")} · {ROTULO_RECORRENCIA[m.recorrencia]}
											</span>
											<span className="mt-2 hidden flex-wrap gap-1 lg:flex">
												{tiposDo(m).map((t) => (
													<span key={t} className="rounded bg-fundo px-1.5 py-0.5 text-[11px] text-texto-3">
														{t}
													</span>
												))}
											</span>
											<span className="mt-2 hidden text-texto-3 text-xs lg:block">
												{m.usos ? `Usado ${plural(m.usos, "vez", "vezes")}` : "Ainda não usado"}
											</span>
										</button>
									</li>
								);
							})}
						</ul>
					</nav>
					{atual && (
						<DetalheDoModelo
							key={atual.id}
							modelo={atual}
							diasUteis={diasUteis}
							projetos={projetos}
							editorias={editorias}
							meses={meses}
							podeEditar={podeEditar}
							editar={() => setEditando(atual)}
						/>
					)}
				</div>
			)}

			{editando && (
				<DialogoModelo
					modelo={editando === "novo" ? null : editando}
					fechar={() => setEditando(null)}
					criado={(id) => escolher(id)}
				/>
			)}
		</div>
	);
}

function DetalheDoModelo({
	modelo,
	diasUteis,
	projetos,
	editorias,
	meses,
	podeEditar,
	editar,
}: {
	modelo: ModeloCompleto;
	diasUteis: number;
	projetos: Projeto[];
	editorias: string[];
	meses: string[];
	podeEditar: boolean;
	editar: () => void;
}) {
	const router = useRouter();
	const caminho = usePathname();
	const [usando, setUsando] = useState(false);
	const [item, setItem] = useState<Item | "novo" | null>(null);
	const [fora, setFora] = useState<string[]>([]);
	const [mes, setMes] = useState(meses[1] ?? meses[0] ?? "");
	const [pend, iniciar] = useTransition();
	const entram = modelo.itens.filter((i) => !fora.includes(i.id));
	const horas = (usando ? entram : modelo.itens).reduce((s, i) => s + i.horas, 0);

	function duplicar() {
		iniciar(async () => {
			const r = await acoes.duplicar(modelo.id);
			if (!r.ok) return void toast.error(r.erro);
			toast.success("Modelo duplicado");
			router.replace(`${caminho}?m=${r.dados.id}`, { scroll: false });
		});
	}
	function remover(i: Item) {
		iniciar(async () => {
			const r = await acoes.removerCriativo(modelo.id, i.id);
			if (!r.ok) return void toast.error(r.erro);
			toast.success(`${i.nome} saiu do modelo`);
			router.refresh();
		});
	}
	const quando = (i: Item) =>
		usando ? `Publica ${dataCurta(deIso(datasDoItem(mes, i.semana, diasUteis).publicacao))}` : `Semana ${i.semana}`;

	return (
		<section className="min-w-0 flex-1 rounded-2xl border border-borda bg-cartao">
			<div className="flex flex-col gap-4 border-borda border-b p-5 lg:flex-row lg:items-start lg:justify-between lg:p-7">
				<div className="min-w-0">
					<h2 className="font-bold text-texto text-xl tracking-tight lg:text-[26px]">{modelo.nome}</h2>
					{modelo.descricao && <p className="mt-1 text-[15px] text-texto-2">{modelo.descricao}</p>}
					<p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-suave">
						<span>
							Recorrência: <span className="text-texto">{ROTULO_RECORRENCIA[modelo.recorrencia]}</span>
						</span>
						<span className="hidden lg:inline">
							Fluxo: <span className="text-texto">Planejamento → Captação → Criação → Entrega</span>
						</span>
						<span>
							Estimativa: <span className="text-texto">{fmtH(modelo.horas)}</span>
						</span>
						<span>{modelo.usos ? `Usado ${plural(modelo.usos, "vez", "vezes")}` : "Ainda não usado"}</span>
					</p>
				</div>
				{podeEditar && (
					<div className="flex shrink-0 flex-wrap gap-2">
						<Button variant="outline" onClick={editar}>
							<Pencil className="size-4" /> Editar
						</Button>
						<Button variant="outline" onClick={duplicar} disabled={pend}>
							<Copy className="size-4" /> Duplicar
						</Button>
						<Button onClick={() => setUsando(true)} disabled={usando || !modelo.itens.length} className="max-lg:hidden">
							Usar este modelo
						</Button>
					</div>
				)}
			</div>

			<div className="flex flex-col gap-6 p-5 lg:p-7">
				{usando && (
					<PainelUso
						modelo={modelo}
						entram={entram}
						projetos={projetos}
						meses={meses}
						mes={mes}
						setMes={setMes}
						fechar={() => {
							setUsando(false);
							setFora([]);
						}}
					/>
				)}

				<section className="flex flex-col gap-2">
					<div className="flex items-center justify-between">
						<h3 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">
							Criativos do modelo · {usando ? `${entram.length} de ${modelo.itens.length}` : modelo.itens.length}
						</h3>
						{podeEditar && !usando && (
							<Button variant="ghost" size="sm" className="text-destaque" onClick={() => setItem("novo")}>
								<Plus className="size-4" /> Adicionar criativo
							</Button>
						)}
					</div>
					{modelo.itens.length === 0 ? (
						<p className="rounded-xl border border-borda border-dashed px-4 py-6 text-center text-sm text-suave">
							Nenhum criativo neste modelo. {podeEditar && "Adicione os criativos que se repetem."}
						</p>
					) : (
						<>
							{/* Computador: tabela */}
							<div className="hidden lg:block">
								<div className="grid grid-cols-[minmax(0,1fr)_84px_132px_92px_108px_52px_56px] gap-3 px-3 pb-2 text-suave text-xs">
									<span>Nome padrão</span>
									<span>Tipo</span>
									<span>Editoria</span>
									<span>Área</span>
									<span>{usando ? "Publicação" : "Quando"}</span>
									<span>Horas</span>
									<span />
								</div>
								<ul className="flex flex-col gap-1.5">
									{modelo.itens.map((i) => {
										const sai = usando && fora.includes(i.id);
										return (
											<li
												key={i.id}
												className={cn(
													"grid grid-cols-[minmax(0,1fr)_84px_132px_92px_108px_52px_56px] items-center gap-3 rounded-xl border border-borda px-3 py-3 text-sm",
													sai && "opacity-45",
												)}
											>
												<span className="flex min-w-0 items-center gap-2.5">
													{usando && (
														<input
															type="checkbox"
															checked={!sai}
															onChange={() => setFora((f) => (sai ? f.filter((x) => x !== i.id) : [...f, i.id]))}
															aria-label={`Incluir ${i.nome}`}
															className="size-4 shrink-0 accent-destaque"
														/>
													)}
													<span className="min-w-0 font-medium text-texto leading-snug">{i.nome}</span>
												</span>
												<span>
													<span className="rounded-md bg-fundo px-2 py-0.5 text-texto-3 text-xs">
														{ROTULO_TIPO[i.tipo]}
													</span>
												</span>
												<span className="truncate text-texto-2">{i.editoria ?? "—"}</span>
												<span className="flex items-center gap-1.5 text-texto-2">
													<span className="size-2 rounded-full" style={{ background: COR_AREA[areaDo(i.tipo)] }} />
													{areaDo(i.tipo)}
												</span>
												<span className="text-texto-2">{quando(i)}</span>
												<span className="text-texto-2">{fmtH(i.horas)}</span>
												<span className="flex justify-end gap-0.5">
													{podeEditar && !usando && (
														<>
															<button
																type="button"
																onClick={() => setItem(i)}
																aria-label={`Editar ${i.nome}`}
																className="rounded-md p-1.5 text-suave hover:bg-fundo hover:text-texto"
															>
																<Pencil className="size-3.5" />
															</button>
															<button
																type="button"
																onClick={() => remover(i)}
																disabled={pend}
																aria-label={`Tirar ${i.nome} do modelo`}
																className="rounded-md p-1.5 text-suave hover:bg-erro-bg hover:text-erro"
															>
																<X className="size-3.5" />
															</button>
														</>
													)}
												</span>
											</li>
										);
									})}
								</ul>
							</div>
							{/* Celular: lista */}
							<ul className="flex flex-col gap-2 lg:hidden">
								{modelo.itens.map((i) => {
									const sai = usando && fora.includes(i.id);
									return (
										<li
											key={i.id}
											className={cn(
												"flex items-start gap-3 rounded-xl border border-borda px-3.5 py-3",
												sai && "opacity-45",
											)}
										>
											{usando && (
												<input
													type="checkbox"
													checked={!sai}
													onChange={() => setFora((f) => (sai ? f.filter((x) => x !== i.id) : [...f, i.id]))}
													aria-label={`Incluir ${i.nome}`}
													className="mt-1 size-4 accent-destaque"
												/>
											)}
											<button
												type="button"
												disabled={!podeEditar || usando}
												onClick={() => setItem(i)}
												className="min-w-0 flex-1 text-left"
											>
												<span className="block font-semibold text-[15px] text-texto">{i.nome}</span>
												<span className="block text-[13px] text-suave">
													{ROTULO_TIPO[i.tipo]}
													{i.editoria && ` · ${i.editoria}`} · {quando(i).toLowerCase()} · {fmtH(i.horas)}
												</span>
											</button>
										</li>
									);
								})}
							</ul>
						</>
					)}
					<p className="text-suave text-xs">
						O que está entre colchetes é preenchido em cada pauta ([MÊS] vira o mês escolhido). A publicação cai na
						quarta-feira da semana e o prazo de produção fica {plural(diasUteis, "dia útil", "dias úteis")} antes
						(Configurações › Metas e regras).
						{usando && ` Total: ${fmtH(horas)} estimadas.`}
					</p>
				</section>

				<div className="grid gap-5 lg:grid-cols-2">
					<section className="flex flex-col gap-2">
						<h3 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">Briefing padrão</h3>
						<p className="whitespace-pre-wrap rounded-xl bg-[#FAFAF9] px-4 py-3.5 text-[15px] text-texto-2 leading-relaxed">
							{modelo.briefing || "Sem briefing padrão."}
						</p>
					</section>
					<section className="flex flex-col gap-2">
						<h3 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">Checklist da pauta</h3>
						<ul className="flex flex-col gap-2 rounded-xl bg-[#FAFAF9] px-4 py-3.5 text-[15px] text-texto-2">
							{modelo.checklist.length === 0 && <li className="text-suave">Sem checklist.</li>}
							{modelo.checklist.map((k) => (
								<li key={k} className="flex items-start gap-2.5">
									<Check className="mt-1 size-4 shrink-0 text-destaque" aria-hidden />
									{k}
								</li>
							))}
						</ul>
					</section>
				</div>

				{podeEditar && !usando && modelo.itens.length > 0 && (
					<Button size="lg" className="h-12 w-full lg:hidden" onClick={() => setUsando(true)}>
						Usar este modelo
					</Button>
				)}
			</div>

			{item && (
				<DialogoItem
					modeloId={modelo.id}
					item={item === "novo" ? null : item}
					editorias={editorias}
					fechar={() => setItem(null)}
				/>
			)}
		</section>
	);
}

function PainelUso({
	modelo,
	entram,
	projetos,
	meses,
	mes,
	setMes,
	fechar,
}: {
	modelo: ModeloCompleto;
	entram: Item[];
	projetos: Projeto[];
	meses: string[];
	mes: string;
	setMes: (m: string) => void;
	fechar: () => void;
}) {
	const uid = useId();
	const router = useRouter();
	const [projetoId, setProjetoId] = useState(projetos[0]?.id ?? "");
	const [titulo, setTitulo] = useState(nomeDaPauta(modelo.nome, mes));
	const [tituloMexido, setTituloMexido] = useState(false);
	const [pend, iniciar] = useTransition();
	const projeto = projetos.find((p) => p.id === projetoId);
	const clientes = Array.from(new Set(projetos.map((p) => p.cliente)));

	function criar(e: React.FormEvent) {
		e.preventDefault();
		iniciar(async () => {
			const r = await acoes.usar(modelo.id, { projetoId, mes, titulo, itens: entram.map((i) => i.id) });
			if (!r.ok) return void toast.error(r.erro);
			toast.success(
				r.dados.status === "aguardando_direcao"
					? `Pauta criada com ${plural(r.dados.criativos, "criativo", "criativos")}. Aguarda o ok da Direção.`
					: `Pauta criada com ${plural(r.dados.criativos, "criativo", "criativos")}`,
			);
			router.push(`/pautas/${r.dados.id}`);
		});
	}

	return (
		<form
			onSubmit={criar}
			aria-label={`Criar pauta a partir de ${modelo.nome}`}
			className="flex flex-col gap-4 rounded-xl border border-destaque/30 bg-destaque-bg p-4 lg:p-5"
		>
			<div className="flex items-start justify-between gap-3">
				<h3 className="font-semibold text-[15px] text-texto">Criar pauta a partir de “{modelo.nome}”</h3>
				<button
					type="button"
					onClick={fechar}
					aria-label="Fechar"
					className="rounded-md p-1 text-suave hover:text-texto"
				>
					<X className="size-4" />
				</button>
			</div>
			{projetos.length === 0 ? (
				<p className="text-sm text-texto-2">
					Nenhum projeto pode receber pauta agora (clientes bloqueados ou arquivados ficam de fora).{" "}
					<Link href="/projetos" className="font-medium text-destaque underline">
						Ver projetos
					</Link>
				</p>
			) : (
				<>
					<div className="grid gap-3 lg:grid-cols-3">
						<Campo rotulo="Cliente e projeto" htmlFor={`${uid}-p`}>
							<Select id={`${uid}-p`} value={projetoId} onChange={(e) => setProjetoId(e.target.value)}>
								{clientes.map((c) => (
									<optgroup key={c} label={c}>
										{projetos
											.filter((p) => p.cliente === c)
											.map((p) => (
												<option key={p.id} value={p.id}>
													{c} · {p.nome}
												</option>
											))}
									</optgroup>
								))}
							</Select>
						</Campo>
						<Campo rotulo="Mês" htmlFor={`${uid}-m`}>
							<Select
								id={`${uid}-m`}
								value={mes}
								onChange={(e) => {
									setMes(e.target.value);
									if (!tituloMexido) setTitulo(nomeDaPauta(modelo.nome, e.target.value));
								}}
							>
								{meses.map((m) => (
									<option key={m} value={m}>
										{nomeDoMes(m)}
									</option>
								))}
							</Select>
						</Campo>
						<Campo rotulo="Nome da pauta" htmlFor={`${uid}-t`}>
							<Input
								id={`${uid}-t`}
								value={titulo}
								onChange={(e) => {
									setTitulo(e.target.value);
									setTituloMexido(true);
								}}
								required
								className="h-11"
							/>
						</Campo>
					</div>
					<p className="text-destaque-escuro text-sm">
						Serão criados <strong>{plural(entram.length, "criativo", "criativos")}</strong> em ToDo, com datas de
						publicação e prazos de produção já calculados. Desmarque na lista o que não entra; você ajusta os temas
						depois.
						{projeto?.statusCliente === "inadimplente" &&
							" Cliente inadimplente: a pauta pode precisar do ok da Direção."}
					</p>
					<div className="flex justify-end gap-2">
						<Button type="button" variant="ghost" onClick={fechar}>
							Cancelar
						</Button>
						<Button type="submit" disabled={pend || !entram.length || !projetoId}>
							{pend ? "Criando…" : "Criar pauta"}
						</Button>
					</div>
				</>
			)}
		</form>
	);
}

function DialogoModelo({
	modelo,
	fechar,
	criado,
}: {
	modelo: ModeloCompleto | null;
	fechar: () => void;
	criado: (id: string) => void;
}) {
	const uid = useId();
	const router = useRouter();
	const [nome, setNome] = useState(modelo?.nome ?? "");
	const [descricao, setDescricao] = useState(modelo?.descricao ?? "");
	const [recorrencia, setRecorrencia] = useState<Recorrencia>(modelo?.recorrencia ?? "mensal");
	const [briefing, setBriefing] = useState(modelo?.briefing ?? "");
	const [checklist, setChecklist] = useState((modelo?.checklist ?? []).join("\n"));
	const [pend, iniciar] = useTransition();

	function salvar(e: React.FormEvent) {
		e.preventDefault();
		iniciar(async () => {
			const r = await acoes.salvar(modelo?.id ?? null, {
				nome,
				descricao,
				recorrencia,
				briefing,
				checklist: checklist
					.split("\n")
					.map((l) => l.trim())
					.filter(Boolean),
			});
			if (!r.ok) return void toast.error(r.erro);
			toast.success(modelo ? "Modelo salvo" : "Modelo criado");
			fechar();
			if (!modelo) criado(r.dados.id);
			else router.refresh();
		});
	}
	function excluir() {
		if (!modelo) return;
		iniciar(async () => {
			const r = await acoes.excluir(modelo.id);
			if (!r.ok) return void toast.error(r.erro);
			toast.success("Modelo excluído");
			fechar();
			router.replace("/modelos", { scroll: false });
		});
	}

	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent className="sm:max-w-xl">
				<DialogTitle>{modelo ? "Editar modelo" : "Novo modelo de pauta"}</DialogTitle>
				<DialogDescription>
					Use [colchetes] no que muda a cada pauta. [MÊS] vira o mês escolhido ao usar o modelo.
				</DialogDescription>
				<form id={`${uid}-f`} onSubmit={salvar} className="flex flex-col gap-4">
					<div className="grid gap-4 sm:grid-cols-[1fr_180px]">
						<Campo rotulo="Nome" htmlFor={`${uid}-n`}>
							<Input
								id={`${uid}-n`}
								value={nome}
								onChange={(e) => setNome(e.target.value)}
								placeholder="Ex.: Plano de mídia mensal"
								required
								className="h-11"
							/>
						</Campo>
						<Campo rotulo="Recorrência" htmlFor={`${uid}-r`}>
							<Select
								id={`${uid}-r`}
								value={recorrencia}
								onChange={(e) => setRecorrencia(e.target.value as Recorrencia)}
							>
								{RECORRENCIAS.map((r) => (
									<option key={r} value={r}>
										{ROTULO_RECORRENCIA[r]}
									</option>
								))}
							</Select>
						</Campo>
					</div>
					<Campo rotulo="Descrição" htmlFor={`${uid}-d`}>
						<Input
							id={`${uid}-d`}
							value={descricao}
							onChange={(e) => setDescricao(e.target.value)}
							placeholder="Para que serve este modelo"
							className="h-11"
						/>
					</Campo>
					<Campo rotulo="Briefing padrão" htmlFor={`${uid}-b`}>
						<Textarea
							id={`${uid}-b`}
							value={briefing}
							onChange={(e) => setBriefing(e.target.value)}
							placeholder="Pauta do cliente para [MÊS]: [temas enviados]…"
						/>
					</Campo>
					<Campo rotulo="Checklist da pauta" dica="Um item por linha." htmlFor={`${uid}-c`}>
						<Textarea
							id={`${uid}-c`}
							value={checklist}
							onChange={(e) => setChecklist(e.target.value)}
							placeholder={"Pauta do cliente recebida\nDatas comemorativas revisadas"}
						/>
					</Campo>
				</form>
				<DialogFooter className="sm:justify-between">
					{modelo ? (
						<AlertDialog>
							<AlertDialogTrigger asChild>
								<Button variant="ghost" className="text-erro hover:bg-erro-bg hover:text-erro" disabled={pend}>
									<Trash2 className="size-4" /> Excluir modelo
								</Button>
							</AlertDialogTrigger>
							<AlertDialogContent>
								<AlertDialogTitle>Excluir o modelo {modelo.nome}?</AlertDialogTitle>
								<AlertDialogDescription>
									O modelo some da lista. As pautas já criadas com ele continuam como estão.
								</AlertDialogDescription>
								<AlertDialogFooter>
									<AlertDialogCancel>Cancelar</AlertDialogCancel>
									<AlertDialogAction onClick={excluir}>Excluir modelo</AlertDialogAction>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>
					) : (
						<span />
					)}
					<div className="flex gap-2">
						<Button variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						<Button type="submit" form={`${uid}-f`} disabled={pend}>
							{modelo ? "Salvar" : "Criar modelo"}
						</Button>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function DialogoItem({
	modeloId,
	item,
	editorias,
	fechar,
}: {
	modeloId: string;
	item: Item | null;
	editorias: string[];
	fechar: () => void;
}) {
	const uid = useId();
	const router = useRouter();
	const [tipo, setTipo] = useState<FormatoCriativo>(item?.tipo && item.tipo !== "tarefa" ? item.tipo : "post");
	const [tema, setTema] = useState(item?.tema ?? "");
	const [editoria, setEditoria] = useState(item?.editoria ?? "");
	const [semana, setSemana] = useState(item?.semana ?? 1);
	const [pend, iniciar] = useTransition();
	const opcoes = editoria && !editorias.includes(editoria) ? [editoria, ...editorias] : editorias;

	function salvar(e: React.FormEvent) {
		e.preventDefault();
		iniciar(async () => {
			const r = await acoes.salvarCriativo(modeloId, item?.id ?? null, { tipo, tema, editoria, semana });
			if (!r.ok) return void toast.error(r.erro);
			toast.success(item ? "Criativo salvo" : "Criativo adicionado ao modelo");
			fechar();
			router.refresh();
		});
	}

	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent>
				<DialogTitle>{item ? "Editar criativo do modelo" : "Adicionar criativo ao modelo"}</DialogTitle>
				<DialogDescription>
					Nome que vai aparecer: <strong className="text-texto">{nomeDoCriativo(tipo, tema || "[tema]")}</strong>
				</DialogDescription>
				<form id={`${uid}-f`} onSubmit={salvar} className="grid gap-4 sm:grid-cols-2">
					<Campo rotulo="Formato" htmlFor={`${uid}-t`}>
						<Select id={`${uid}-t`} value={tipo} onChange={(e) => setTipo(e.target.value as FormatoCriativo)}>
							{TIPOS_CRIATIVO.map((t) => (
								<option key={t} value={t}>
									{ROTULO_TIPO[t]}
								</option>
							))}
						</Select>
					</Campo>
					<Campo rotulo="Semana do mês" htmlFor={`${uid}-s`}>
						<Select id={`${uid}-s`} value={semana} onChange={(e) => setSemana(Number(e.target.value))}>
							{SEMANAS.map((s) => (
								<option key={s} value={s}>
									Semana {s}
								</option>
							))}
						</Select>
					</Campo>
					<Campo rotulo="Tema" htmlFor={`${uid}-tm`} className="sm:col-span-2" dica="Ex.: Venda · [produto]">
						<Input id={`${uid}-tm`} value={tema} onChange={(e) => setTema(e.target.value)} required className="h-11" />
					</Campo>
					<Campo rotulo="Editoria" htmlFor={`${uid}-e`} className="sm:col-span-2">
						<Select id={`${uid}-e`} value={editoria} onChange={(e) => setEditoria(e.target.value)}>
							<option value="">Sem editoria</option>
							{opcoes.map((o) => (
								<option key={o} value={o}>
									{o}
								</option>
							))}
						</Select>
					</Campo>
				</form>
				<DialogFooter>
					<Button variant="outline" onClick={fechar}>
						Cancelar
					</Button>
					<Button type="submit" form={`${uid}-f`} disabled={pend}>
						{item ? "Salvar" : "Adicionar"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
