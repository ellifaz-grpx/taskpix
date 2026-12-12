"use client";

import { Copy, Link2, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/pautas/acoes";
import { Iniciais } from "@/components/clientes/visual";
import {
	type ArquivoTela,
	GradeDeConteudo,
	ListaDeArquivos,
	Miniatura,
	useEnviarPara,
} from "@/components/producao/arquivos";
import { CaixaDeComentario, ListaDeComentarios } from "@/components/producao/comentarios";
import { Historico, textoDaTransicao } from "@/components/producao/historico";
import { AbaHoras, type RegistroTela } from "@/components/producao/horas";
import { NovoCriativoModal } from "@/components/producao/novo-criativo";
import { AvisoCliente, BarraDeFases, EtiquetaPasso, EtiquetaTipo, LegendaFases } from "@/components/producao/visual";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/campos";
import { Input } from "@/components/ui/input";
import type { LinhaCriativo } from "@/lib/criativos";
import { type Ator, FASES, type Fase, ROTULO_FASE, type StatusCliente } from "@/lib/fluxo";
import { dataCurta, deIso, isoDoDia, plural } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { type DadosLiberacao, PainelLiberacao } from "./liberacao";

export type Aba = "geral" | "comentarios" | "documentos" | "links" | "horas" | "historico";

type Pauta = {
	id: string;
	titulo: string;
	briefing: string;
	roteiro: string;
	legenda: string;
	referencias: { titulo: string; url: string }[];
	prazo: string | null;
	status: "aguardando_direcao" | "ativa" | "concluida";
	liberada: boolean;
	criadaEm: string;
	criadoPor: string;
	concluidaEm: string | null;
};

type Arquivo = ArquivoTela & { categoria: string };

export function TelaPauta({
	eu,
	aba,
	pauta,
	projeto,
	cliente,
	fase,
	criativos,
	arquivos,
	comentarios,
	historico,
	horas,
	liberacao,
	pessoas,
	editorias,
	podeGerir,
	podeLiberar,
	editavel,
	lixeira,
	abrirLiberacao,
}: {
	eu: Ator;
	aba: Aba;
	pauta: Pauta;
	projeto: { id: string; nome: string };
	cliente: { id: string; nome: string; status: StatusCliente };
	fase: Fase;
	criativos: LinhaCriativo[];
	arquivos: Arquivo[];
	comentarios: { id: string; texto: string; criadoEm: string; autorId: string | null; autor: string }[];
	historico: { id: string; criativo: string; de: string | null; para: string; tipo: string; em: string; por: string }[];
	horas: RegistroTela[];
	liberacao: DadosLiberacao | null;
	pessoas: { id: string; nome: string }[];
	editorias: string[];
	podeGerir: boolean;
	podeLiberar: boolean;
	editavel: boolean;
	lixeira: boolean;
	abrirLiberacao: boolean;
}) {
	const router = useRouter();
	const [novo, setNovo] = useState(false);
	const [movendo, iniciar] = useTransition();
	const conteudo = arquivos.filter((a) => a.categoria === "conteudo");
	const referencias = arquivos.filter((a) => a.categoria === "referencia");
	const documentos = arquivos.filter((a) => a.categoria === "documento" && a.origem === "sistema");
	const links = arquivos.filter((a) => a.categoria === "documento" && a.origem !== "sistema");
	const concluida = pauta.status === "concluida";
	const hoje = isoDoDia(new Date());

	const abas: { id: Aba; nome: string; n?: number }[] = [
		{ id: "geral", nome: "Visão geral" },
		{ id: "comentarios", nome: "Comentários", n: comentarios.length },
		{ id: "documentos", nome: "Documentos", n: documentos.length },
		{ id: "links", nome: "Links", n: links.length },
		{ id: "horas", nome: "Horas" },
		{ id: "historico", nome: "Histórico" },
	];

	function moverFase(f: string) {
		if (f === fase) return;
		iniciar(async () => {
			const r = await acoes.moverPautaParaFase(pauta.id, f);
			if (!r.ok) return void toast.error(r.erro);
			const { movidos, recusados } = r.dados;
			if (movidos) toast(`${plural(movidos, "criativo foi", "criativos foram")} para ${ROTULO_FASE[f as Fase]}`);
			if (recusados.length)
				toast.error(
					`${plural(recusados.length, "criativo ficou", "criativos ficaram")} onde estava: ${recusados[0]?.motivo}`,
				);
			router.refresh();
		});
	}

	async function comentar(texto: string, mencoes: string[]) {
		const r = await acoes.comentarNaPauta(pauta.id, { texto, mencoes });
		if (!r.ok) {
			toast.error(r.erro);
			return false;
		}
		router.refresh();
		return true;
	}

	const caixa = (
		<CaixaDeComentario pessoas={pessoas} enviar={comentar} desativado={editavel ? null : "Pauta só para consulta."} />
	);

	return (
		<div className="mx-auto flex max-w-[1400px] flex-wrap items-start gap-6">
			<main className="flex min-w-0 flex-[999_1_600px] flex-col rounded-2xl border border-borda bg-cartao">
				<div className="flex flex-col gap-2.5 px-4 pt-5 lg:px-8 lg:pt-7">
					<div className="flex items-center justify-between gap-3">
						<p className="text-[13px] text-suave">
							<Link href={`/clientes/${cliente.id}`} className="hover:text-destaque">
								{cliente.nome}
							</Link>{" "}
							·{" "}
							<Link href={`/projetos/${projeto.id}`} className="hover:text-destaque">
								{projeto.nome}
							</Link>
						</p>
						<Link
							href={`/projetos/${projeto.id}`}
							aria-label="Fechar"
							className="flex size-8 items-center justify-center rounded-lg text-texto-3 hover:bg-secondary"
						>
							<X className="size-[18px]" />
						</Link>
					</div>
					<div className="flex flex-wrap items-center gap-2.5">
						<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">{pauta.titulo}</h1>
						<AvisoCliente status={cliente.status} className="px-2.5 py-[3px] text-xs" />
						{pauta.status === "aguardando_direcao" && (
							<span className="rounded-full bg-erro-bg px-2.5 py-[3px] font-semibold text-erro text-xs">
								Aguardando Direção
							</span>
						)}
						{concluida && (
							<span className="rounded-full bg-secondary px-2.5 py-[3px] font-semibold text-texto-3 text-xs">
								Concluída
							</span>
						)}
						{lixeira && (
							<span className="rounded-full bg-secondary px-2.5 py-[3px] font-semibold text-texto-3 text-xs">
								Na lixeira
							</span>
						)}
					</div>
					<div className="mt-3">
						<BarraDeFases atual={fase} concluido={concluida} />
					</div>
					<nav
						aria-label="Abas da pauta"
						className="-mb-px mt-3 flex gap-6 overflow-x-auto border-borda border-b text-sm"
					>
						{abas.map((a) => (
							<Link
								key={a.id}
								href={a.id === "geral" ? `/pautas/${pauta.id}` : `/pautas/${pauta.id}?aba=${a.id}`}
								replace
								scroll={false}
								aria-current={aba === a.id ? "page" : undefined}
								className={cn(
									"shrink-0 border-b-2 pb-3",
									aba === a.id
										? "border-destaque font-semibold text-texto"
										: "border-transparent text-texto-3 hover:text-texto",
								)}
							>
								{a.nome} {a.n ? <span className="text-suave">{a.n}</span> : null}
							</Link>
						))}
					</nav>
				</div>

				<div className="flex flex-col gap-8 px-4 pt-6 pb-8 lg:px-8 lg:pt-7">
					{liberacao && (
						<PainelLiberacao
							pautaId={pauta.id}
							titulo={pauta.titulo}
							cliente={cliente.nome}
							aguardando={pauta.status === "aguardando_direcao"}
							dados={liberacao}
							podeLiberar={podeLiberar}
							podePedir={podeGerir}
							destacar={abrirLiberacao}
						/>
					)}
					{aba === "geral" && (
						<>
							<Briefing pauta={pauta} referencias={referencias} editavel={editavel} />
							<section className="flex flex-col gap-1">
								<div className="mb-2 flex items-center justify-between">
									<h2 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">
										Criativos · {criativos.length}
									</h2>
									{podeGerir && editavel && (
										<Button variant="ghost" size="sm" onClick={() => setNovo(true)} className="text-destaque">
											<Plus className="size-4" /> Novo
										</Button>
									)}
								</div>
								{criativos.length === 0 ? (
									<p className="rounded-xl bg-[#FAFAF9] px-4 py-6 text-center text-sm text-suave">
										Nenhum criativo nesta pauta ainda.
										{podeGerir && editavel && " Use “+ Novo” para criar o primeiro."}
									</p>
								) : (
									<>
										<div className="hidden grid-cols-[minmax(0,1fr)_80px_110px_64px_150px] gap-3 px-3 pb-2 text-suave text-xs md:grid">
											<span>Criativo</span>
											<span>Tipo</span>
											<span>Responsável</span>
											<span>Prazo</span>
											<span>Status</span>
										</div>
										<ul className="flex flex-col gap-1.5">
											{criativos.map((c) => {
												const atrasado = !!c.prazo && c.prazo < hoje && c.status !== "concluido";
												return (
													<li
														key={c.id}
														className="relative flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] border border-[#F0EFEC] p-3 text-sm hover:bg-fundo md:grid md:grid-cols-[minmax(0,1fr)_80px_110px_64px_150px]"
													>
														<Link
															href={`/criativos/${c.id}`}
															className="w-full min-w-0 truncate font-medium after:absolute after:inset-0 md:w-auto"
														>
															{c.nome}
														</Link>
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
														<span className={cn("tabular-nums", atrasado ? "font-semibold text-erro" : "text-texto-3")}>
															{c.prazo ? dataCurta(deIso(c.prazo)) : "—"}
														</span>
														<EtiquetaPasso status={c.status} className="justify-self-start" />
													</li>
												);
											})}
										</ul>
										<LegendaFases className="px-3 pt-2" />
									</>
								)}
							</section>
							<RoteiroLegenda pauta={pauta} editavel={editavel} />
						</>
					)}
					{aba === "comentarios" && (
						<section className="flex flex-col gap-5">
							<ListaDeComentarios
								comentarios={comentarios}
								pessoas={pessoas}
								euId={eu.membroId}
								podeModerar={podeGerir}
								vazio="Nenhum comentário nesta pauta ainda."
							/>
							{caixa}
						</section>
					)}
					{aba === "documentos" && (
						<ListaDeArquivos
							arquivos={documentos}
							dono={{ tipo: "pauta", id: pauta.id, categoria: "documento" }}
							onde={pauta.titulo}
							podeEnviar={editavel}
							modo="documentos"
							vazio="Nenhum documento ainda. PDF, DOCX, XLSX ou PPTX, até 2 GB."
						/>
					)}
					{aba === "links" && (
						<ListaDeArquivos
							arquivos={links}
							dono={{ tipo: "pauta", id: pauta.id, categoria: "documento" }}
							onde={pauta.titulo}
							podeEnviar={editavel}
							modo="links"
							vazio="Nenhum link ainda. Cole o link da pasta do Drive com o material bruto."
						/>
					)}
					{aba === "horas" && (
						<AbaHoras
							registros={horas}
							criativos={editavel ? criativos : []}
							euId={eu.membroId}
							podeModerar={podeGerir}
						/>
					)}
					{aba === "historico" && (
						<Historico
							eventos={historico.map((h) => ({
								id: h.id,
								em: h.em,
								por: h.por,
								texto: textoDaTransicao(h),
								criativo: h.criativo,
							}))}
							vazio="Nenhum passo ainda. O histórico mostra cada mudança dos criativos desta pauta."
						/>
					)}
				</div>
			</main>

			<aside className="flex w-full flex-[1_1_340px] flex-col gap-4">
				{podeGerir && editavel && criativos.length > 0 && (
					<div className="flex flex-col gap-2 rounded-2xl border border-borda bg-cartao p-5">
						<label htmlFor="etapa-pauta" className="flex flex-col gap-1.5 font-medium text-texto-3 text-xs">
							Etapa
							<Select id="etapa-pauta" value={fase} onChange={(e) => moverFase(e.target.value)} disabled={movendo}>
								{FASES.map((f, i) => (
									<option key={f} value={f}>
										{i + 1} · {ROTULO_FASE[f]}
									</option>
								))}
							</Select>
						</label>
						<p className="text-suave text-xs">
							Leva todos os criativos para o começo da fase (fica no histórico como atalho).
						</p>
					</div>
				)}

				<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5 text-sm">
					<h2 className="mb-1 font-semibold text-suave text-xs uppercase tracking-[0.06em]">Prazos</h2>
					<p className="flex justify-between">
						<span className="text-texto-3">Início</span>
						<span>{dataCurta(new Date(pauta.criadaEm))}</span>
					</p>
					<p className="flex justify-between">
						<span className="text-texto-3">Entrega</span>
						<span className="font-semibold">{pauta.prazo ? dataCurta(deIso(pauta.prazo)) : "—"}</span>
					</p>
					<p className="flex justify-between">
						<span className="text-texto-3">Criada por</span>
						<span>{pauta.criadoPor}</span>
					</p>
					{pauta.concluidaEm && (
						<p className="flex justify-between">
							<span className="text-texto-3">Concluída</span>
							<span>{dataCurta(new Date(pauta.concluidaEm))}</span>
						</p>
					)}
				</div>

				<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5">
					<h2 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">Conteúdo · {conteudo.length}</h2>
					<GradeDeConteudo
						arquivos={conteudo}
						dono={{ tipo: "pauta", id: pauta.id, categoria: "conteudo" }}
						onde={pauta.titulo}
						podeEnviar={editavel}
					/>
				</div>

				<div className="flex flex-col gap-3.5 rounded-2xl border border-borda bg-cartao p-5">
					<div className="flex items-center justify-between">
						<h2 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">
							Comentários · {comentarios.length}
						</h2>
						{comentarios.length > 2 && (
							<Link href={`/pautas/${pauta.id}?aba=comentarios`} replace className="text-[13px] text-destaque">
								Ver todos
							</Link>
						)}
					</div>
					<ListaDeComentarios
						comentarios={comentarios}
						pessoas={pessoas}
						euId={eu.membroId}
						podeModerar={podeGerir}
						limite={2}
					/>
					{caixa}
				</div>
			</aside>

			{novo && (
				<NovoCriativoModal
					aberto
					fechar={() => setNovo(false)}
					pautaFixa={pauta.id}
					pessoas={pessoas}
					editorias={editorias}
				/>
			)}
		</div>
	);
}

/** Salva quando o campo perde o foco (sem botão Salvar). */
function useAutoSalvar(pautaId: string) {
	const router = useRouter();
	const [salvoEm, setSalvoEm] = useState<Date | null>(null);
	const [salvando, iniciar] = useTransition();
	return {
		salvoEm,
		salvando,
		salvar: (dados: Parameters<typeof acoes.salvarConteudoPauta>[1]) =>
			iniciar(async () => {
				const r = await acoes.salvarConteudoPauta(pautaId, dados);
				if (!r.ok) return void toast.error(r.erro);
				setSalvoEm(new Date());
				router.refresh();
			}),
	};
}

function Salvo({ quando, salvando }: { quando: Date | null; salvando: boolean }) {
	const [, tique] = useState(0);
	useEffect(() => {
		const t = setInterval(() => tique((x) => x + 1), 30_000);
		return () => clearInterval(t);
	}, []);
	if (salvando) return <span>Salvando…</span>;
	if (!quando) return <span>Salva sozinho ao sair do campo</span>;
	const min = Math.floor((Date.now() - quando.getTime()) / 60_000);
	return <span>{min < 1 ? "Salvo agora" : `Salvo há ${min} min`}</span>;
}

function Briefing({ pauta, referencias, editavel }: { pauta: Pauta; referencias: Arquivo[]; editavel: boolean }) {
	const uid = useId();
	const router = useRouter();
	const [texto, setTexto] = useState(pauta.briefing);
	const auto = useAutoSalvar(pauta.id);
	const env = useEnviarPara({ tipo: "pauta", id: pauta.id, categoria: "referencia" }, `Referências · ${pauta.titulo}`);
	const [novoLink, setNovoLink] = useState<{ titulo: string; url: string } | null>(null);
	const [salvando, iniciar] = useTransition();

	function salvarLinks(lista: { titulo: string; url: string }[]) {
		iniciar(async () => {
			const r = await acoes.salvarConteudoPauta(pauta.id, { referencias: lista });
			if (!r.ok) return void toast.error(r.erro);
			setNovoLink(null);
			router.refresh();
		});
	}

	return (
		<section className="flex flex-col gap-3">
			<h2 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">
				<label htmlFor={`${uid}-b`}>Briefing</label>
			</h2>
			<div className="flex flex-col gap-4 rounded-xl bg-[#FAFAF9] px-4 py-4 lg:px-5">
				{editavel ? (
					<Textarea
						id={`${uid}-b`}
						value={texto}
						onChange={(e) => setTexto(e.target.value)}
						onBlur={() => texto !== pauta.briefing && auto.salvar({ briefing: texto })}
						placeholder="O que o cliente pediu, temas do mês, aprendizados dos meses anteriores…"
						className="field-sizing-content min-h-28 border-transparent bg-transparent px-0 text-[15px] text-texto-2 leading-[1.7] focus-visible:ring-0"
					/>
				) : (
					<p className="whitespace-pre-wrap text-[15px] text-texto-2 leading-[1.7]">{texto || "Sem briefing."}</p>
				)}
				<div className="flex flex-col gap-2.5 border-borda border-t pt-3.5">
					<span className="flex items-center justify-between font-semibold text-[13px] text-texto-2">
						Referências
						{editavel && (
							<span className="font-normal text-suave text-xs">
								<Salvo quando={auto.salvoEm} salvando={auto.salvando} />
							</span>
						)}
					</span>
					<div
						{...(editavel ? env.zona : {})}
						className={cn("flex flex-wrap gap-2.5 rounded-lg", env.sobre && "ring-2 ring-destaque")}
					>
						{editavel && env.input("image/*,video/*,.pdf")}
						{referencias.map((a) => (
							<Miniatura key={a.id} a={a} className="size-[88px]" />
						))}
						{pauta.referencias.map((r, i) => (
							<span key={r.url} className="relative">
								<a
									href={r.url}
									target="_blank"
									rel="noopener noreferrer"
									className="flex h-[88px] min-w-[180px] max-w-[240px] flex-col justify-between rounded-[10px] border border-borda bg-cartao p-3 text-[13px] text-texto"
								>
									<Link2 className="size-4 text-texto-3" aria-hidden />
									<span className="min-w-0">
										<span className="block truncate font-medium">{r.titulo || new URL(r.url).hostname}</span>
										<span className="block truncate text-suave text-xs">
											{new URL(r.url).hostname.replace(/^www\./, "")}
										</span>
									</span>
								</a>
								{editavel && (
									<button
										type="button"
										onClick={() => salvarLinks(pauta.referencias.filter((_, j) => j !== i))}
										aria-label={`Tirar a referência ${r.titulo || r.url}`}
										className="absolute top-1 right-1 rounded-md p-1 text-suave hover:bg-erro-bg hover:text-erro"
									>
										<X className="size-3.5" />
									</button>
								)}
							</span>
						))}
						{editavel && (
							<span className="flex size-[88px] flex-col overflow-hidden rounded-[10px] border border-input border-dashed text-texto-3 text-xs">
								<button type="button" onClick={env.abrir} className="flex-1 hover:bg-cartao">
									+ Arquivo
								</button>
								<button
									type="button"
									onClick={() => setNovoLink({ titulo: "", url: "" })}
									className="flex-1 border-input border-t border-dashed hover:bg-cartao"
								>
									+ Link
								</button>
							</span>
						)}
					</div>
					{novoLink && (
						<form
							onSubmit={(e) => {
								e.preventDefault();
								salvarLinks([...pauta.referencias.filter((r) => r.url !== novoLink.url), novoLink]);
							}}
							className="flex flex-wrap items-end gap-2"
						>
							<Input
								aria-label="Link da referência"
								value={novoLink.url}
								onChange={(e) => setNovoLink((l) => l && { ...l, url: e.target.value })}
								placeholder="https://instagram.com/…"
								className="h-10 min-w-56 flex-[2]"
								required
								autoFocus
							/>
							<Input
								aria-label="Nome da referência"
								value={novoLink.titulo}
								onChange={(e) => setNovoLink((l) => l && { ...l, titulo: e.target.value })}
								placeholder="Ex.: Campanha 2025"
								className="h-10 min-w-40 flex-1"
							/>
							<Button type="submit" disabled={salvando} className="h-10">
								Adicionar
							</Button>
							<Button type="button" variant="ghost" onClick={() => setNovoLink(null)} className="h-10">
								Cancelar
							</Button>
						</form>
					)}
				</div>
			</div>
		</section>
	);
}

function RoteiroLegenda({ pauta, editavel }: { pauta: Pauta; editavel: boolean }) {
	const [aba, setAba] = useState<"roteiro" | "legenda">("roteiro");
	const [roteiro, setRoteiro] = useState(pauta.roteiro);
	const [legenda, setLegenda] = useState(pauta.legenda);
	const auto = useAutoSalvar(pauta.id);
	const valor = aba === "roteiro" ? roteiro : legenda;
	const original = aba === "roteiro" ? pauta.roteiro : pauta.legenda;

	return (
		<section className="flex flex-col gap-3">
			<div className="flex items-center justify-between gap-3">
				<h2 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">Roteiro / Legenda</h2>
				<div role="tablist" className="flex gap-0.5 rounded-[10px] bg-secondary p-[3px]">
					{(["roteiro", "legenda"] as const).map((a) => (
						<button
							key={a}
							type="button"
							role="tab"
							aria-selected={aba === a}
							onClick={() => setAba(a)}
							className={cn(
								"h-[30px] rounded-lg px-3.5 text-[13px]",
								aba === a ? "bg-cartao font-semibold" : "text-texto-2",
							)}
						>
							{a === "roteiro" ? "Roteiro" : "Legenda"}
						</button>
					))}
				</div>
			</div>
			<div className="overflow-hidden rounded-xl border border-borda">
				<div className="flex items-center justify-end gap-1 border-[#F0EFEC] border-b px-2.5 py-1.5 text-texto-3">
					<button
						type="button"
						onClick={() => {
							void navigator.clipboard.writeText(valor);
							toast("Copiado");
						}}
						className="flex h-[30px] items-center gap-1.5 rounded-md px-2.5 text-[13px] hover:bg-secondary"
					>
						<Copy className="size-3.5" /> Copiar
					</button>
				</div>
				<Textarea
					aria-label={aba === "roteiro" ? "Roteiro" : "Legenda"}
					value={valor}
					readOnly={!editavel}
					maxLength={aba === "legenda" ? 2200 : 8000}
					onChange={(e) => (aba === "roteiro" ? setRoteiro(e.target.value) : setLegenda(e.target.value))}
					onBlur={() => valor !== original && auto.salvar(aba === "roteiro" ? { roteiro } : { legenda })}
					placeholder={
						aba === "roteiro"
							? "Cena 1 · 0–3s · Gancho de abertura\nCena 2 · 3–10s · Mensagem principal\nCena 3 · 10–15s · Chamada para ação"
							: "Texto da legenda. A primeira linha é o que aparece antes do “mais”.\n#hashtags"
					}
					className="field-sizing-content min-h-36 rounded-none border-0 px-4 text-sm leading-[1.7] focus-visible:ring-0"
				/>
				<div className="flex justify-between px-4 pt-1 pb-3 text-suave text-xs">
					{editavel ? <Salvo quando={auto.salvoEm} salvando={auto.salvando} /> : <span />}
					<span className="tabular-nums">
						{aba === "legenda" ? `${legenda.length.toLocaleString("pt-BR")} / 2.200 caracteres` : ""}
					</span>
				</div>
			</div>
		</section>
	);
}
