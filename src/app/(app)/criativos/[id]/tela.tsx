"use client";

import { Check, ChevronDown, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/criativos/acoes";
import { salvarCaptacao } from "@/app/(campo)/campo/acoes";
import { Iniciais } from "@/components/clientes/visual";
import { PastaNoDrive } from "@/components/pasta-drive";
import { ListaDeArquivos } from "@/components/producao/arquivos";
import { CaixaDeComentario, ListaDeComentarios } from "@/components/producao/comentarios";
import { CopiarLinkDoCliente } from "@/components/producao/copiar-link";
import { AcoesDoCriativo, type CriativoEditavel, EditarCriativoModal } from "@/components/producao/editar-criativo";
import { Historico, textoDaTransicao } from "@/components/producao/historico";
import { Cronometro, duracao, type RegistroTela } from "@/components/producao/horas";
import { AvisoCliente, BarraDeFases, IconeBandeja } from "@/components/producao/visual";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/campos";
import { Input } from "@/components/ui/input";
import {
	type Acao,
	type Ator,
	type CriativoParaRegra,
	type EtapaTarefa,
	estaNaBandeja,
	FASES,
	faseDo,
	motivoParaNaoPermitir,
	PASSOS,
	PROPORCAO,
	passosDaFase,
	proximoStatus,
	ROTULO_FASE,
	ROTULO_TIPO,
	rotuloDoStatus,
	type StatusCliente,
	type StatusCriativo,
	type TipoCriativo,
} from "@/lib/fluxo";
import { cn } from "@/lib/utils";
import { AbasDoCriativo, useSalvarCriativo } from "./conteudo";
import { CaixaDeEtapa, FaixaDeEtapas } from "./etapas";
import { type Ancora, type Marca, minSeg, type Peca, Previa, type Versao } from "./previa";

type Criativo = {
	id: string;
	driveUrl: string | null;
	nome: string;
	tema: string;
	tipo: TipoCriativo;
	status: StatusCriativo;
	prazo: string | null;
	publicacao: string;
	editoria: string;
	objetivo: string;
	publicoAlvo: string;
	legenda: string;
	blocos: { rotulo: string; texto: string; nota: string; gravado?: boolean }[];
	roteiro: string;
	/** Só tarefa: etapas editáveis e a atual. */
	etapas: EtapaTarefa[] | null;
	etapa: number;
	checklist: { item: string; feito: boolean }[];
	responsavel: { id: string; nome: string } | null;
	captacao: { em: string; local: string; contato: string };
};

type Comentario = {
	id: string;
	texto: string;
	ancora: (Ancora & { legenda?: boolean }) | null;
	versaoId: string | null;
	resolvido: boolean;
	criadoEm: string;
	editadoEm: string | null;
	autorId: string | null;
	autor: string;
};

function rotuloDaAncora(a: Ancora | null, tipo: TipoCriativo, n?: number) {
	if (!a) return null;
	if (a.segundo !== undefined) return minSeg(a.segundo);
	if (tipo === "carrossel" && a.tela !== undefined) return `Tela ${a.tela + 1}`;
	if (a.x !== undefined) return n ? String(n) : "Ponto";
	return null;
}

export function TelaCriativo({
	eu,
	criativo: c,
	regra,
	pauta,
	projeto,
	cliente,
	versoes,
	pecas,
	material,
	comentarios,
	historico,
	horas,
	pessoas,
	editorias,
	objetivos,
	podeGerir,
	podeAtribuir,
	editavel,
	linkDoCliente,
	lixeira,
	criativoExcluido,
}: {
	eu: Ator;
	criativo: Criativo;
	regra: CriativoParaRegra;
	pauta: { id: string; titulo: string; driveUrl: string | null; interna: boolean };
	projeto: { id: string; nome: string; driveUrl: string | null };
	cliente: { id: string; nome: string; status: StatusCliente; driveUrl: string | null };
	versoes: Versao[];
	pecas: Peca[];
	material: Peca[];
	comentarios: Comentario[];
	historico: {
		id: string;
		de: string | null;
		para: string;
		etapaDe: string | null;
		etapaPara: string | null;
		tipo: string;
		em: string;
		por: string;
	}[];
	horas: RegistroTela[];
	pessoas: { id: string; nome: string; pct?: number | null }[];
	editorias: string[];
	objetivos: string[];
	podeGerir: boolean;
	podeAtribuir: boolean;
	editavel: boolean;
	/** Em Aprovação, para quem pode mandar ao cliente. `motivo` = por que ainda não dá para copiar o link. */
	linkDoCliente: { motivo: string | null } | null;
	lixeira: boolean;
	/** O próprio criativo foi excluído (e não a pauta, o projeto ou o cliente): dá para restaurar aqui. */
	criativoExcluido: boolean;
}) {
	const router = useRouter();
	const [movendo, iniciar] = useTransition();
	const [versaoId, setVersaoId] = useState<string | null>(versoes.at(-1)?.id ?? null);
	const [tela, setTela] = useState(0);
	const [ancora, setAncora] = useState<Ancora | null>(null);
	const [todos, setTodos] = useState(false);
	const [editando, setEditando] = useState(false);
	const video = useRef<HTMLVideoElement | null>(null);
	const fase = faseDo(c.status);
	const versao = versoes.find((v) => v.id === versaoId);
	const proximo = proximoStatus(c.status);
	const naBandeja = estaNaBandeja(c.status);

	const motivo = (a: Acao) => (editavel ? motivoParaNaoPermitir(eu, regra, a) : "Criativo só para consulta.");
	const acaoPrincipal: Acao = naBandeja ? { tipo: "puxar" } : { tipo: "avancar" };
	const motivoPrincipal = c.status === "concluido" ? null : motivo(acaoPrincipal);
	const rotuloPrincipal = naBandeja
		? "Puxar para mim"
		: proximo === "aprovacao"
			? `Enviar ${versao ? `v${versao.numero} ` : ""}para aprovação`
			: proximo === "concluido"
				? "Marcar como publicado"
				: `Avançar para ${rotuloDoStatus(proximo)}`;
	const motivoAtalho = motivo({ tipo: "atalho", para: c.status === "todo" ? "redacao" : "todo" });

	function mover(acao: Acao) {
		iniciar(async () => {
			const r = await acoes.moverCriativo(c.id, acao);
			if (!r.ok) return void toast.error(r.erro);
			toast(acao.tipo === "puxar" ? "Agora o criativo é seu" : `Foi para ${rotuloDoStatus(r.dados.para)}`);
			router.refresh();
		});
	}

	// Comentários da versão escolhida (ou todos), numerados para os pinos.
	const daVersao = comentarios.filter((x) => (todos ? true : versaoId ? x.versaoId === versaoId : !x.versaoId));
	const ancorados = daVersao.filter((x) => x.ancora && !x.resolvido);
	const marcas: Marca[] = ancorados.map((x, i) => ({ id: x.id, n: i + 1, ancora: x.ancora as Ancora }));
	const ajustesPorVersao = useMemo(() => {
		const m = new Map<string, number>();
		for (const x of comentarios) if (x.versaoId) m.set(x.versaoId, (m.get(x.versaoId) ?? 0) + 1);
		return m;
	}, [comentarios]);

	function irPara(a: Ancora | null) {
		if (!a) return;
		if (a.segundo !== undefined && video.current) {
			video.current.currentTime = a.segundo;
			void video.current.play().catch(() => {});
		}
		if (a.tela !== undefined) setTela(a.tela);
	}

	async function comentar(texto: string, mencoes: string[]) {
		const a = ancora ?? (c.tipo === "carrossel" && pecas.some((p) => p.versaoId === versaoId) ? { tela } : null);
		const r = await acoes.comentar(c.id, { texto, mencoes, ancora: a, versaoId });
		if (!r.ok) {
			toast.error(r.erro);
			return false;
		}
		setAncora(null);
		router.refresh();
		return true;
	}

	const rotuloAtual = rotuloDaAncora(ancora, c.tipo);
	const paraEditar: CriativoEditavel = {
		id: c.id,
		nome: c.nome,
		tipo: c.tipo,
		status: c.status,
		tema: c.tema,
		responsavelId: c.responsavel?.id ?? null,
		prazo: c.prazo,
		editoria: c.editoria || null,
		objetivo: c.objetivo || null,
		publicoAlvo: c.publicoAlvo || null,
	};

	return (
		<div className="mx-auto flex max-w-[1400px] flex-wrap items-start gap-6">
			<main className="flex min-w-0 flex-[999_1_600px] flex-col rounded-2xl border border-borda bg-cartao">
				<div className="flex flex-col gap-2.5 border-borda border-b px-4 pt-5 pb-5 lg:px-8 lg:pt-7 lg:pb-6">
					<div className="flex items-center justify-between gap-3">
						<nav aria-label="Caminho" className="min-w-0 truncate text-[13px] text-suave">
							<Link href={`/projetos/${projeto.id}`} className="hover:text-destaque">
								{projeto.nome}
							</Link>
							{!pauta.interna && (
								<>
									{" · "}
									<Link href={`/pautas/${pauta.id}`} className="hover:text-destaque">
										{pauta.titulo}
									</Link>
								</>
							)}
						</nav>
						<span className="flex shrink-0 items-center gap-1">
							{podeGerir && editavel && (
								<AcoesDoCriativo
									criativo={paraEditar}
									pessoas={pessoas}
									editorias={editorias}
									depois={pauta.interna ? `/projetos/${projeto.id}` : `/pautas/${pauta.id}`}
								/>
							)}
							{podeGerir && criativoExcluido && (
								<Button
									size="sm"
									variant="outline"
									disabled={movendo}
									onClick={() =>
										iniciar(async () => {
											const r = await acoes.restaurarCriativo(c.id);
											if (!r.ok) return void toast.error(r.erro);
											toast(`${c.nome} restaurado`);
											router.refresh();
										})
									}
								>
									Restaurar
								</Button>
							)}
							<Link
								href={pauta.interna ? `/projetos/${projeto.id}` : `/pautas/${pauta.id}`}
								aria-label="Fechar"
								className="flex size-8 shrink-0 items-center justify-center rounded-lg text-texto-3 hover:bg-secondary"
							>
								<X className="size-[18px]" />
							</Link>
						</span>
					</div>
					<div className="flex flex-wrap items-center justify-between gap-3">
						<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">{c.nome}</h1>
						<span className="flex flex-wrap items-center gap-2">
							<PastaNoDrive
								nivel="criativo"
								id={c.id}
								proprio={c.driveUrl}
								acima={[
									{ nivel: "pauta", url: pauta.driveUrl },
									{ nivel: "projeto", url: projeto.driveUrl },
									{ nivel: "cliente", url: cliente.driveUrl },
								]}
								editavel={editavel}
							/>
							<AvisoCliente status={cliente.status} className="px-2.5 py-[3px] text-xs" />
							{regra.statusPauta === "aguardando_direcao" && (
								<span className="rounded-full bg-erro-bg px-2.5 py-[3px] font-semibold text-erro text-xs">
									Aguardando Direção
								</span>
							)}
							{lixeira && (
								<span className="rounded-full bg-secondary px-2.5 py-[3px] font-semibold text-texto-3 text-xs">
									Na lixeira
								</span>
							)}
							{podeGerir && editavel && c.tipo !== "tarefa" ? (
								<button
									type="button"
									title="Mudar o formato"
									aria-label={`Formato: ${ROTULO_TIPO[c.tipo]}. Mudar o formato`}
									aria-haspopup="dialog"
									onClick={() => setEditando(true)}
									className="inline-flex items-center gap-1.5 rounded-[10px] bg-secondary px-3.5 py-2 font-semibold text-[13px] hover:bg-destaque-bg hover:text-destaque"
								>
									{ROTULO_TIPO[c.tipo]} <span className="font-normal text-suave">{PROPORCAO[c.tipo]}</span>
									<ChevronDown className="size-3.5" aria-hidden />
								</button>
							) : (
								<span className="rounded-[10px] bg-secondary px-3.5 py-2 font-semibold text-[13px]">
									{ROTULO_TIPO[c.tipo]}{" "}
									{c.tipo !== "tarefa" && <span className="font-normal text-suave">{PROPORCAO[c.tipo]}</span>}
								</span>
							)}
							{editando && (
								<EditarCriativoModal
									criativo={paraEditar}
									pessoas={pessoas}
									editorias={editorias}
									fechar={() => setEditando(false)}
								/>
							)}
						</span>
					</div>
					{c.tipo === "tarefa" && c.etapas ? (
						<FaixaDeEtapas
							id={c.id}
							etapas={c.etapas}
							etapa={c.etapa}
							eu={eu}
							regra={regra}
							editavel={editavel}
							versao={versao?.numero}
						/>
					) : (
						<div className="mt-3 flex flex-col gap-3">
							<BarraDeFases atual={fase} concluido={c.status === "concluido"} />
							<div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FAFAF9] py-2 pr-2.5 pl-3.5">
								<span className="font-semibold text-texto-3 text-xs">
									{c.status === "concluido" ? "Publicado" : ROTULO_FASE[fase]}
								</span>
								{c.status !== "concluido" && (
									<>
										<span aria-hidden className="text-suave">
											›
										</span>
										{passosDaFase(fase).map((p) => {
											const i = passosDaFase(fase).indexOf(p);
											const agora = passosDaFase(fase).indexOf(c.status as never);
											const feito = i < agora;
											const atual = p === c.status;
											const m = atual ? null : motivo({ tipo: "atalho", para: p });
											return (
												<button
													key={p}
													type="button"
													aria-current={atual ? "step" : undefined}
													disabled={atual || !!m || movendo}
													title={
														estaNaBandeja(p)
															? "Recebimento: quem é da área puxa o criativo da bandeja"
															: m && !atual
																? m
																: `Atalho para ${PASSOS[p].rotulo}`
													}
													onClick={() => mover({ tipo: "atalho", para: p })}
													className={cn(
														"inline-flex h-[30px] items-center gap-1.5 rounded-full border px-3 text-xs disabled:cursor-default",
														atual ? "border-destaque bg-cartao font-semibold" : "border-transparent",
														i > agora ? "text-suave" : "text-texto",
														!atual && !m && "hover:bg-cartao",
													)}
												>
													{feito && <Check className="size-3" strokeWidth={3} aria-hidden />}
													{estaNaBandeja(p) && <IconeBandeja className="size-[13px]" />}
													{PASSOS[p].rotulo}
												</button>
											);
										})}
									</>
								)}
								<span className="flex-1" />
								{c.status !== "concluido" && !motivoPrincipal && (
									<Button
										size="sm"
										variant={naBandeja ? "default" : "outline"}
										onClick={() => mover(acaoPrincipal)}
										disabled={movendo}
										className="h-8"
									>
										{rotuloPrincipal}
									</Button>
								)}
							</div>
							{c.status !== "concluido" && motivoPrincipal && (
								<p className="text-[13px] text-texto-3">
									<strong className="font-semibold">{rotuloPrincipal}:</strong> {motivoPrincipal}
								</p>
							)}
						</div>
					)}
					{linkDoCliente && (
						<div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2.5">
							{linkDoCliente.motivo ? (
								<p className="text-[13px] text-texto-3">
									<strong className="font-semibold">Link para o cliente:</strong> {linkDoCliente.motivo}
								</p>
							) : (
								<>
									<CopiarLinkDoCliente pautaId={pauta.id} criativoId={c.id} />
									<p className="min-w-0 flex-1 basis-56 text-[13px] text-texto-3">
										O link abre tudo o que está em aprovação {pauta.interna ? "nas tarefas do projeto" : "nesta pauta"}.
									</p>
								</>
							)}
						</div>
					)}
				</div>

				<div className="flex flex-wrap items-start gap-8 px-4 pt-6 pb-8 lg:px-8 lg:pt-7">
					<Previa
						criativoId={c.id}
						tipo={c.tipo}
						versoes={versoes}
						versaoId={versaoId}
						escolherVersao={(id) => {
							setVersaoId(id);
							setTela(0);
							setAncora(null);
						}}
						pecas={pecas}
						marcas={marcas}
						ancora={ancora}
						setAncora={setAncora}
						tela={tela}
						setTela={(n) => {
							setTela(n);
							setAncora(c.tipo === "carrossel" ? { tela: n } : null);
						}}
						video={video}
						editavel={editavel}
					/>
					<AbasDoCriativo
						criativoId={c.id}
						tipo={c.tipo}
						blocos={c.blocos}
						checklist={c.checklist}
						legenda={c.legenda}
						roteiro={c.roteiro}
						versoes={versoes}
						versaoId={versaoId}
						ajustesPorVersao={ajustesPorVersao}
						escolherVersao={setVersaoId}
						editavel={editavel}
					/>
				</div>
			</main>

			<aside className="flex w-full flex-[1_1_340px] flex-col gap-4">
				<div className="flex flex-col gap-2 rounded-2xl border border-borda bg-cartao p-5">
					{c.tipo === "tarefa" && c.etapas ? (
						<>
							<CaixaDeEtapa
								id={c.id}
								etapas={c.etapas}
								etapa={c.etapa}
								eu={eu}
								regra={regra}
								editavel={editavel}
								versao={versao?.numero}
							/>
							<Cronometro criativoId={c.id} desativado={!editavel} />
						</>
					) : (
						<>
							{c.status !== "concluido" && !motivoPrincipal && (
								<Button onClick={() => mover(acaoPrincipal)} disabled={movendo} className="h-12">
									{rotuloPrincipal}
								</Button>
							)}
							<Cronometro criativoId={c.id} desativado={!editavel} />
							<label htmlFor="etapa-criativo" className="mt-1.5 flex flex-col gap-1.5 font-medium text-texto-3 text-xs">
								Etapa
								<Select
									id="etapa-criativo"
									value={c.status}
									disabled={!!motivoAtalho || movendo}
									aria-describedby={motivoAtalho ? "motivo-etapa" : undefined}
									onChange={(e) => mover({ tipo: "atalho", para: e.target.value as StatusCriativo })}
								>
									{FASES.map((f, i) => (
										<optgroup key={f} label={`${i + 1} · ${ROTULO_FASE[f]}`}>
											{passosDaFase(f).map((p) => (
												<option key={p} value={p}>
													{PASSOS[p].rotulo}
												</option>
											))}
										</optgroup>
									))}
									<option value="concluido">Publicado</option>
								</Select>
							</label>
							{motivoAtalho && (
								<p id="motivo-etapa" className="text-suave text-xs">
									{motivoAtalho}
								</p>
							)}
						</>
					)}
					{horas.length > 0 && (
						<p className="text-suave text-xs">
							{duracao(horas.reduce((s, h) => s + h.minutos, 0))} registradas neste criativo
						</p>
					)}
				</div>

				<Responsavel key={c.prazo ?? ""} c={c} pessoas={pessoas} podeAtribuir={podeAtribuir && editavel} />
				{(faseDo(c.status) === "planejamento" || faseDo(c.status) === "captacao" || c.captacao.em) && (
					<Captacao key={`${c.captacao.em}|${c.captacao.local}|${c.captacao.contato}`} c={c} editavel={editavel} />
				)}
				{c.tipo !== "tarefa" && <Publicacao c={c} editavel={editavel} />}
				<Estrategia
					key={`${c.editoria}|${c.objetivo}|${c.publicoAlvo}`}
					c={c}
					editorias={editorias}
					objetivos={objetivos}
					editavel={editavel}
				/>

				<div className="flex flex-col gap-2.5 rounded-2xl border border-borda bg-cartao p-5">
					<h2 className="mb-1 font-semibold text-suave text-xs uppercase tracking-[0.06em]">Material de apoio</h2>
					<ListaDeArquivos
						arquivos={material}
						dono={{ tipo: "criativo", id: c.id, categoria: "conteudo" }}
						onde={c.nome}
						podeEnviar={editavel}
						modo="apoio"
						vazio="Cole o link da pasta do Drive com o material bruto ou envie arquivos de apoio."
					/>
				</div>

				<div className="flex flex-col gap-3.5 rounded-2xl border border-borda bg-cartao p-5">
					<div className="flex items-center justify-between">
						<h2 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">
							{todos ? "Todos os comentários" : versao ? `Ajustes na v${versao.numero}` : "Comentários"} ·{" "}
							{daVersao.length}
						</h2>
						{versoes.length > 0 && (
							<button type="button" onClick={() => setTodos((t) => !t)} className="text-[13px] text-destaque">
								{todos ? "Só desta versão" : "Ver todos"}
							</button>
						)}
					</div>
					<ListaDeComentarios
						comentarios={daVersao.map((x) => {
							const n = marcas.find((m) => m.id === x.id)?.n;
							return {
								...x,
								ancora: rotuloDaAncora(x.ancora, c.tipo, n),
								irPara: () => irPara(x.ancora),
							};
						})}
						pessoas={pessoas}
						euId={eu.membroId}
						podeModerar={podeGerir}
						resolver={
							editavel
								? async (id, resolvido) => {
										const r = await acoes.resolverComentario(id, resolvido);
										if (!r.ok) return void toast.error(r.erro);
										router.refresh();
									}
								: undefined
						}
						mexer={editavel}
						vazio={versao ? "Nenhum ajuste nesta versão." : "Nenhum comentário ainda."}
					/>
					<CaixaDeComentario
						pessoas={pessoas}
						enviar={comentar}
						desativado={editavel ? null : "Criativo só para consulta."}
						placeholder={
							c.tipo === "reels" || c.tipo === "stories"
								? "Comentar neste ponto do vídeo…"
								: c.tipo === "carrossel"
									? "Comentar nesta tela…"
									: "Comentar no ponto marcado…"
						}
						prefixo={
							rotuloAtual && (
								<button
									type="button"
									onClick={() => setAncora(null)}
									title="Tirar o ponto marcado"
									className="flex items-center gap-1 whitespace-nowrap font-semibold text-aviso text-xs tabular-nums"
								>
									{rotuloAtual}
									<X className="size-3" />
								</button>
							)
						}
					/>
				</div>

				<details className="group rounded-2xl border border-borda bg-cartao p-5">
					<summary className="cursor-pointer list-none font-semibold text-suave text-xs uppercase tracking-[0.06em]">
						Histórico · {historico.length}
					</summary>
					<div className="mt-3">
						<Historico
							eventos={historico.map((h) => ({ id: h.id, em: h.em, por: h.por, texto: textoDaTransicao(h) }))}
						/>
					</div>
				</details>
			</aside>
		</div>
	);
}

function Responsavel({
	c,
	pessoas,
	podeAtribuir,
}: {
	c: Criativo;
	pessoas: { id: string; nome: string; pct?: number | null }[];
	podeAtribuir: boolean;
}) {
	const uid = useId();
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	function salvar(dados: Parameters<typeof acoes.salvarGestao>[1]) {
		iniciar(async () => {
			const r = await acoes.salvarGestao(c.id, dados);
			if (!r.ok) return void toast.error(r.erro);
			router.refresh();
		});
	}
	return (
		<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5 text-sm">
			<h2 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">Responsável e prazo</h2>
			{podeAtribuir ? (
				<div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3">
					<label htmlFor={`${uid}-r`} className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
						Responsável
						<Select
							id={`${uid}-r`}
							value={c.responsavel?.id ?? ""}
							disabled={salvando}
							onChange={(e) => salvar({ responsavelId: e.target.value || null })}
							className="h-[42px] text-sm"
						>
							<option value="">{estaNaBandeja(c.status) ? "Na bandeja" : "Ninguém"}</option>
							{pessoas.map((p) => (
								<option key={p.id} value={p.id}>
									{p.nome}
									{p.pct != null ? ` · ${p.pct}% da semana` : ""}
								</option>
							))}
						</Select>
					</label>
					<label htmlFor={`${uid}-p`} className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
						Prazo
						<Input
							id={`${uid}-p`}
							type="date"
							defaultValue={c.prazo ?? ""}
							disabled={salvando}
							onBlur={(e) => e.target.value !== (c.prazo ?? "") && salvar({ prazo: e.target.value })}
							className="h-[42px] text-sm"
						/>
					</label>
				</div>
			) : (
				<p className="flex items-center gap-2">
					{c.responsavel ? (
						<>
							<Iniciais nome={c.responsavel.nome} className="size-6 text-[11px]" /> {c.responsavel.nome}
						</>
					) : estaNaBandeja(c.status) ? (
						<span className="text-texto-3">Na bandeja · aguardando alguém puxar</span>
					) : (
						<span className="text-suave">Sem responsável</span>
					)}
				</p>
			)}
		</div>
	);
}

/** Quando, onde e com quem gravar: aparece no celular de quem capta (/campo). */
function Captacao({ c, editavel }: { c: Criativo; editavel: boolean }) {
	const uid = useId();
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [v, setV] = useState(c.captacao);
	const mudou = v.em !== c.captacao.em || v.local !== c.captacao.local || v.contato !== c.captacao.contato;
	function salvar() {
		iniciar(async () => {
			const r = await salvarCaptacao(c.id, v);
			if (!r.ok) return void toast.error(r.erro);
			toast.success("Captação salva");
			router.refresh();
		});
	}
	const rotulo = "flex flex-col gap-1.5 font-medium text-[13px] text-texto-2";
	return (
		<form
			className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5 text-sm"
			onSubmit={(e) => {
				e.preventDefault();
				salvar();
			}}
		>
			<div className="mb-1 flex items-center justify-between gap-2">
				<h2 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">Captação</h2>
				{c.status === "captacao" && (
					<Link href={`/campo/${c.id}`} className="font-medium text-destaque text-xs">
						Abrir no celular
					</Link>
				)}
			</div>
			<label htmlFor={`${uid}-em`} className={rotulo}>
				Data e horário
				<Input
					id={`${uid}-em`}
					type="datetime-local"
					value={v.em}
					disabled={!editavel}
					onChange={(e) => setV({ ...v, em: e.target.value })}
					className="h-[42px] text-sm"
				/>
			</label>
			<label htmlFor={`${uid}-local`} className={rotulo}>
				Local
				<Input
					id={`${uid}-local`}
					value={v.local}
					maxLength={300}
					disabled={!editavel}
					placeholder="Endereço, para abrir no mapa"
					onChange={(e) => setV({ ...v, local: e.target.value })}
					className="h-[42px] text-sm"
				/>
			</label>
			<label htmlFor={`${uid}-contato`} className={rotulo}>
				Contato no local
				<Input
					id={`${uid}-contato`}
					value={v.contato}
					maxLength={200}
					disabled={!editavel}
					placeholder="Nome e telefone"
					onChange={(e) => setV({ ...v, contato: e.target.value })}
					className="h-[42px] text-sm"
				/>
			</label>
			{editavel && mudou && (
				<Button type="submit" disabled={salvando} className="self-start">
					Salvar captação
				</Button>
			)}
		</form>
	);
}

function Publicacao({ c, editavel }: { c: Criativo; editavel: boolean }) {
	const uid = useId();
	const s = useSalvarCriativo(c.id);
	const [data, setData] = useState(c.publicacao.slice(0, 10));
	const [hora, setHora] = useState(c.publicacao.slice(11, 16) || "");
	function salvar(d: string, h: string) {
		const valor = d ? `${d}T${h || "09:00"}` : "";
		if (valor !== c.publicacao) s.salvar({ publicacao: valor }, d ? "Publicação marcada" : "Data de publicação tirada");
	}
	return (
		<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5 text-sm">
			<h2 className="mb-1 font-semibold text-suave text-xs uppercase tracking-[0.06em]">Publicação</h2>
			<div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3">
				<label htmlFor={`${uid}-d`} className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
					Data
					<Input
						id={`${uid}-d`}
						type="date"
						value={data}
						disabled={!editavel}
						onChange={(e) => setData(e.target.value)}
						onBlur={() => salvar(data, hora)}
						className="h-[42px] text-sm"
					/>
				</label>
				<label htmlFor={`${uid}-h`} className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
					Horário
					<Input
						id={`${uid}-h`}
						type="time"
						value={hora}
						disabled={!editavel}
						onChange={(e) => setHora(e.target.value)}
						onBlur={() => salvar(data, hora)}
						className="h-[42px] text-sm"
					/>
				</label>
			</div>
		</div>
	);
}

function Estrategia({
	c,
	editorias,
	objetivos,
	editavel,
}: {
	c: Criativo;
	editorias: string[];
	objetivos: string[];
	editavel: boolean;
}) {
	const uid = useId();
	const s = useSalvarCriativo(c.id);
	const [editando, setEditando] = useState(false);
	const [d, setD] = useState({ editoria: c.editoria, objetivo: c.objetivo, publicoAlvo: c.publicoAlvo });
	return (
		<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5">
			<div className="flex items-center justify-between">
				<h2 className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">Estratégia da peça</h2>
				{editavel && !editando && (
					<button type="button" onClick={() => setEditando(true)} className="text-[13px] text-destaque">
						Editar
					</button>
				)}
			</div>
			{editando ? (
				<form
					onSubmit={(e) => {
						e.preventDefault();
						s.salvar(d, "Estratégia salva");
						setEditando(false);
					}}
					className="flex flex-col gap-3"
				>
					<label htmlFor={`${uid}-e`} className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
						Editoria
						<Select
							id={`${uid}-e`}
							value={d.editoria}
							onChange={(e) => setD({ ...d, editoria: e.target.value })}
							className="h-10 text-sm"
						>
							<option value="">—</option>
							{[...new Set([...editorias, d.editoria].filter(Boolean))].map((x) => (
								<option key={x}>{x}</option>
							))}
						</Select>
					</label>
					<label htmlFor={`${uid}-o`} className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
						Objetivo da peça
						<Input
							id={`${uid}-o`}
							list={`${uid}-ol`}
							value={d.objetivo}
							onChange={(e) => setD({ ...d, objetivo: e.target.value })}
							placeholder="Ex.: Relacionamento · humanizar a marca"
							className="h-10 text-sm"
						/>
						<datalist id={`${uid}-ol`}>
							{objetivos.map((x) => (
								<option key={x} value={x} />
							))}
						</datalist>
					</label>
					<label htmlFor={`${uid}-p`} className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
						Público-alvo
						<Input
							id={`${uid}-p`}
							value={d.publicoAlvo}
							onChange={(e) => setD({ ...d, publicoAlvo: e.target.value })}
							placeholder="Ex.: famílias que pesquisam escolas"
							className="h-10 text-sm"
						/>
					</label>
					<div className="flex justify-end gap-2">
						<Button type="button" variant="ghost" size="sm" onClick={() => setEditando(false)}>
							Cancelar
						</Button>
						<Button type="submit" size="sm" disabled={s.salvando}>
							Salvar
						</Button>
					</div>
				</form>
			) : (
				<>
					<div className="flex flex-col gap-0.5">
						<span className="text-suave text-xs">Editoria</span>
						{c.editoria ? (
							<span className="mt-0.5 self-start rounded-full bg-secondary px-2.5 py-0.5 font-medium text-[13px] text-texto-2">
								{c.editoria}
							</span>
						) : (
							<span className="text-sm text-suave">—</span>
						)}
					</div>
					<div className="flex flex-col gap-0.5">
						<span className="text-suave text-xs">Objetivo da peça</span>
						<span className="text-sm leading-snug">{c.objetivo || "—"}</span>
					</div>
					<div className="flex flex-col gap-0.5">
						<span className="text-suave text-xs">Público-alvo</span>
						<span className="text-sm leading-snug">{c.publicoAlvo || "—"}</span>
					</div>
				</>
			)}
		</div>
	);
}
