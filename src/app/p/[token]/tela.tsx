"use client";

import { Check, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { PROPORCAO, ROTULO_TIPO, type TipoCriativo } from "@/lib/fluxo";
import type { ItemPortal } from "@/lib/portal";
import { cn } from "@/lib/utils";
import * as acoes from "./acoes";

type Ancora = { segundo?: number; x?: number; y?: number; tela?: number; legenda?: boolean };
type Estado = "aprovado" | "ajuste" | null;

const CHAVE_NOME = "girapix-portal-nome";
const ehVideo = (a: { mime: string | null; nome: string }) =>
	a.mime?.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(a.nome);
const minSeg = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const dia = (iso: string | null) =>
	iso
		? new Date(`${iso.slice(0, 10)}T12:00:00Z`)
				.toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" })
				.replace(".", "")
				.replace(" de ", " ")
		: null;
const publicacao = (iso: string | null) => {
	if (!iso) return null;
	const d = new Date(iso);
	const data = d
		.toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" })
		.replace(".", "")
		.replace(" de ", " ");
	const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
	return `${data} · ${hora.replace(":00", "h").replace(":", "h")}`;
};
const arroba = (instagram: string | null, nome: string) =>
	(instagram
		?.replace(/^@/, "")
		.replace(/^https?:\/\/(www\.)?instagram\.com\//, "")
		.replace(/\/$/, "") ||
		nome
			.toLowerCase()
			.normalize("NFD")
			.replace(/[^a-z0-9]/g, "")) ??
	"";

const VISUAL: Record<"aprovado" | "ajuste" | "pendente", { rotulo: string; classe: string; ponto: string }> = {
	aprovado: { rotulo: "Aprovado", classe: "bg-[#F0FDFA] text-[#115E59]", ponto: "bg-[#115E59]" },
	ajuste: { rotulo: "Ajuste pedido", classe: "bg-[#FFF7ED] text-[#9A3412]", ponto: "bg-[#9A3412]" },
	pendente: { rotulo: "Aguardando você", classe: "bg-[#F5F5F4] text-[#44403C]", ponto: "bg-[#44403C]" },
};

function Selo({ estado, className }: { estado: Estado; className?: string }) {
	const v = VISUAL[estado ?? "pendente"];
	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-medium text-xs",
				v.classe,
				className,
			)}
		>
			<span aria-hidden className={cn("size-1.5 rounded-full", v.ponto)} />
			{v.rotulo}
		</span>
	);
}

function Logo({ url, nome, className }: { url: string | null; nome: string; className?: string }) {
	return url ? (
		// biome-ignore lint/performance/noImgElement: logo em data URL do cadastro
		<img src={url} alt="" className={cn("size-9 rounded-[10px] bg-[#F5F5F4] object-contain", className)} />
	) : (
		<span
			aria-hidden
			className={cn(
				"flex size-9 items-center justify-center rounded-[10px] bg-[#F5F5F4] font-semibold text-[#57534E] text-sm",
				className,
			)}
		>
			{nome.charAt(0)}
		</span>
	);
}

// ── Link fechado / expirado ─────────────────────────────────────────

export function LinkFechado({ titulo, texto, token }: { titulo: string; texto: string; token?: string }) {
	const [pedido, setPedido] = useState(false);
	const [enviando, iniciar] = useTransition();
	function pedir() {
		iniciar(async () => {
			const nome = localStorage.getItem(CHAVE_NOME) ?? "";
			const r = await acoes.pedirNovoLink(token as string, nome);
			if (!r.ok) return void toast.error(r.erro);
			setPedido(true);
		});
	}
	return (
		<main className="flex min-h-dvh items-center justify-center bg-fundo px-4 py-10">
			<div className="flex w-full max-w-md flex-col items-start gap-3 rounded-2xl border border-borda bg-cartao p-7">
				<span className="flex size-11 items-center justify-center rounded-full bg-secondary text-texto-2">
					<Clock className="size-5" aria-hidden />
				</span>
				<h1 className="font-bold text-xl">{titulo}</h1>
				<p className="text-[15px] text-texto-2 leading-relaxed">{texto}</p>
				{token &&
					(pedido ? (
						<p role="status" className="rounded-lg bg-destaque-bg px-3 py-2 text-destaque text-sm">
							Pedido enviado. A equipe da Girapix vai mandar um novo link.
						</p>
					) : (
						<button
							type="button"
							onClick={pedir}
							disabled={enviando}
							className="mt-1 h-11 rounded-xl bg-destaque px-5 font-semibold text-[15px] text-white disabled:opacity-60"
						>
							{enviando ? "Enviando…" : "Pedir novo link"}
						</button>
					))}
				<p className="pt-2 text-suave text-xs">Aprovação de conteúdo · por Girapix</p>
			</div>
		</main>
	);
}

// ── Portal ───────────────────────────────────────────────────────────

export function PortalCliente({
	token,
	cliente,
	pauta,
	itens,
	motivos,
	opcoes,
}: {
	token: string;
	cliente: { nome: string; logoUrl: string | null; instagram: string | null };
	pauta: { titulo: string; prazo: string | null };
	itens: ItemPortal[];
	motivos: { id: string; nome: string }[];
	opcoes: { exigirMotivo: boolean; aprovarTodos: boolean };
}) {
	const router = useRouter();
	const [nome, setNome] = useState<string | null>(null);
	const [carregou, setCarregou] = useState(false);
	// Decisões feitas nesta visita (a página também recarrega do servidor).
	const [local, setLocal] = useState<Record<string, Estado>>({});
	const estado = (i: ItemPortal): Estado => local[i.versaoId] ?? i.decisao;
	const primeiroPendente = Math.max(
		0,
		itens.findIndex((i) => !i.decisao),
	);
	const [atual, setAtual] = useState(primeiroPendente);
	const [ajuste, setAjuste] = useState(false);
	const [enviando, iniciar] = useTransition();

	useEffect(() => {
		setNome(localStorage.getItem(CHAVE_NOME));
		setCarregou(true);
	}, []);

	const pendentes = itens.filter((i) => !estado(i));
	const feitos = itens.length - pendentes.length;
	const aprovados = itens.filter((i) => estado(i) === "aprovado").length;
	const ajustes = itens.filter((i) => estado(i) === "ajuste").length;
	const concluido = itens.length > 0 && pendentes.length === 0;
	const item = itens[Math.min(atual, itens.length - 1)];
	const handle = arroba(cliente.instagram, cliente.nome);

	function proximo(de: number, marcados: Record<string, Estado>) {
		for (let k = 1; k <= itens.length; k++) {
			const i = (de + k) % itens.length;
			const it = itens[i];
			if (it && !(marcados[it.versaoId] ?? it.decisao)) return i;
		}
		return de;
	}

	function marcar(versaoIds: string[], valor: "aprovado" | "ajuste") {
		const novo = { ...local };
		for (const id of versaoIds) novo[id] = valor;
		setLocal(novo);
		setAjuste(false);
		setAtual((a) => proximo(a, novo));
		router.refresh();
	}

	function aprovar() {
		if (!item || !nome) return;
		iniciar(async () => {
			const r = await acoes.decidir(token, nome, { decisao: "aprovado", versaoId: item.versaoId });
			if (!r.ok) return void toast.error(r.erro);
			marcar([item.versaoId], "aprovado");
			toast(`${item.nome} aprovado`);
		});
	}

	function enviarAjuste(d: { motivoId: string; texto: string; ancora: Ancora | null }) {
		if (!item || !nome) return;
		iniciar(async () => {
			const r = await acoes.decidir(token, nome, {
				decisao: "ajuste",
				versaoId: item.versaoId,
				...d,
				motivoId: d.motivoId || null,
			});
			if (!r.ok) return void toast.error(r.erro);
			marcar([item.versaoId], "ajuste");
			toast("Ajuste enviado para a equipe");
		});
	}

	function aprovarRestantes() {
		if (!nome) return;
		const ids = pendentes.map((i) => i.versaoId);
		iniciar(async () => {
			const r = await acoes.aprovarRestantes(token, nome, ids);
			if (!r.ok) return void toast.error(r.erro);
			marcar(ids, "aprovado");
			toast(`${r.dados.decididos} aprovado${r.dados.decididos === 1 ? "" : "s"}`);
		});
	}

	const resumo = `${aprovados} aprovado${aprovados === 1 ? "" : "s"}${
		ajustes ? ` e ${ajustes} com ajuste pedido.` : "."
	}`;

	return (
		<div className="flex min-h-dvh flex-col bg-cartao text-texto lg:bg-fundo">
			{/* Topo (computador) */}
			<header className="hidden flex-wrap items-center justify-between gap-4 border-borda border-b bg-cartao px-8 py-3.5 lg:flex">
				<div className="flex items-center gap-3">
					<Logo url={cliente.logoUrl} nome={cliente.nome} />
					<div className="flex flex-col">
						<span className="font-semibold text-sm">{cliente.nome}</span>
						<span className="text-texto-3 text-xs">Aprovação de conteúdo · por Girapix</span>
					</div>
				</div>
				{nome && (
					<span className="text-[13px] text-texto-2">
						Olá, {nome.split(" ")[0]}{" "}
						<button type="button" onClick={() => setNome(null)} className="ml-1 text-suave underline">
							não é você?
						</button>
					</span>
				)}
			</header>

			{/* Topo (celular) */}
			<header className="flex flex-col gap-3 px-4 pt-4 pb-3 lg:hidden">
				<div className="flex items-center gap-2.5">
					<Logo url={cliente.logoUrl} nome={cliente.nome} className="size-8 rounded-[9px]" />
					<div className="flex min-w-0 flex-1 flex-col">
						<span className="truncate font-semibold text-sm">{pauta.titulo}</span>
						<span className="truncate text-texto-3 text-xs">
							{cliente.nome}
							{pauta.prazo && ` · até ${dia(pauta.prazo)}`}
						</span>
					</div>
					{itens.length > 0 && (
						<span className="font-semibold text-[13px] text-texto-2 tabular-nums">
							{Math.min(atual, itens.length - 1) + 1}/{itens.length}
						</span>
					)}
				</div>
				{itens.length > 1 && (
					<div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}>
						{itens.map((it, i) => {
							const e = estado(it);
							return (
								<button
									key={it.versaoId}
									type="button"
									aria-label={`${it.nome}: ${VISUAL[e ?? "pendente"].rotulo}`}
									aria-current={i === atual}
									onClick={() => {
										setAtual(i);
										setAjuste(false);
									}}
									className={cn(
										"h-1 rounded-full outline-offset-2",
										e === "aprovado" ? "bg-destaque" : e === "ajuste" ? "bg-[#EA580C]" : "bg-[#E7E5E4]",
										i === atual && "outline-2 outline-texto",
									)}
								/>
							);
						})}
					</div>
				)}
			</header>

			<main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-6 pb-28 lg:px-8 lg:pt-7 lg:pb-10">
				<div className="hidden flex-wrap items-end justify-between gap-4 lg:flex">
					<div className="flex flex-col gap-1.5">
						<p className="text-[13px] text-texto-3">Pauta{pauta.prazo && ` · aprovar até ${dia(pauta.prazo)}`}</p>
						<h1 className="font-bold text-[30px] leading-tight tracking-tight">{pauta.titulo}</h1>
					</div>
					{itens.length > 0 && (
						<div className="flex min-w-[260px] flex-col gap-2">
							<span className="text-right text-[#44403C] text-[13px]">
								<strong>
									{feitos} de {itens.length}
								</strong>{" "}
								revisados
							</span>
							<div className="h-1.5 overflow-hidden rounded-full bg-[#ECEBE8]">
								<div
									className="h-full bg-destaque transition-[width]"
									style={{ width: `${Math.round((feitos / itens.length) * 100)}%` }}
								/>
							</div>
						</div>
					)}
				</div>

				{!item ? (
					<section className="mx-4 rounded-2xl border border-borda bg-cartao p-7 lg:mx-0">
						<h2 className="font-semibold text-lg">Nada para revisar agora</h2>
						<p className="mt-1 text-sm text-texto-2">
							A equipe da Girapix avisa quando houver conteúdo novo nesta pauta.
						</p>
					</section>
				) : (
					<div className="flex flex-col gap-6 lg:flex-row lg:flex-wrap lg:items-start">
						<nav aria-label="Criativos" className="hidden max-w-[300px] flex-[1_1_260px] flex-col gap-2 lg:flex">
							{itens.map((it, i) => (
								<button
									key={it.versaoId}
									type="button"
									aria-current={i === atual}
									onClick={() => {
										setAtual(i);
										setAjuste(false);
									}}
									className={cn(
										"flex items-center gap-3 rounded-xl border bg-cartao p-2.5 text-left",
										i === atual ? "border-texto" : "border-borda hover:border-borda-forte",
									)}
								>
									<Miniatura item={it} />
									<span className="flex min-w-0 flex-col gap-1.5">
										<span className="font-medium text-sm leading-snug">{it.nome}</span>
										<Selo estado={estado(it)} className="self-start" />
									</span>
								</button>
							))}
						</nav>

						{/* Celular: nome, selo e estratégia em cima da prévia */}
						<div className="flex flex-col gap-2 px-4 lg:hidden">
							<div className="flex items-center justify-between gap-2">
								<h1 className="font-semibold text-[17px] leading-snug">{item.nome}</h1>
								<Selo estado={estado(item)} />
							</div>
							<div className="flex flex-wrap gap-1.5 text-texto-2 text-xs">
								{item.editoria && (
									<span className="rounded-full bg-secondary px-2 py-0.5 font-medium">{item.editoria}</span>
								)}
								{item.objetivo && (
									<span className="rounded-full bg-secondary px-2 py-0.5">Objetivo: {item.objetivo}</span>
								)}
							</div>
							{item.publicoAlvo && <span className="text-texto-2 text-xs">Para: {item.publicoAlvo}</span>}
						</div>

						<PreviaInstagram
							key={item.versaoId}
							item={item}
							handle={handle}
							logoUrl={cliente.logoUrl}
							nomeCliente={cliente.nome}
							modoAjuste={ajuste}
							onAjuste={enviarAjuste}
							cancelarAjuste={() => setAjuste(false)}
							motivos={motivos}
							exigirMotivo={opcoes.exigirMotivo}
							enviando={enviando}
						/>

						<aside className="hidden flex-[1_1_320px] flex-col gap-4 lg:flex">
							{concluido ? (
								<Concluido resumo={resumo} />
							) : (
								<>
									<div className="flex flex-col gap-4 rounded-2xl border border-borda bg-cartao p-6">
										<div className="flex flex-col gap-1">
											<span className="text-texto-3 text-xs">
												Criativo {atual + 1} de {itens.length}
												{item.publicacao && ` · publicação em ${publicacao(item.publicacao)}`}
											</span>
											<div className="flex items-start justify-between gap-3">
												<h2 className="font-semibold text-xl leading-snug">{item.nome}</h2>
												<span className="mt-1 text-suave text-xs">v{item.numero}</span>
											</div>
										</div>
										<Estrategia item={item} />
										{estado(item) ? (
											<p className="rounded-xl bg-secondary px-4 py-3 text-sm text-texto-2">
												{estado(item) === "aprovado"
													? "Você já aprovou este criativo."
													: "Você pediu ajuste neste criativo. A equipe vai mandar uma nova versão."}
											</p>
										) : ajuste ? (
											<p className="text-sm text-texto-2">
												Marque o ponto na prévia, escolha o motivo e diga o que mudar.
											</p>
										) : (
											<>
												<p className="text-sm text-texto-2 leading-relaxed">
													Veja {item.tipo === "reels" || item.tipo === "stories" ? "o vídeo" : "a arte"} e a legenda. Se
													estiver tudo certo, aprove. Se quiser mudar algo, peça um ajuste e diga o que mudar.
												</p>
												<BotoesDecisao
													aprovar={aprovar}
													pedirAjuste={() => setAjuste(true)}
													enviando={enviando}
													vertical
												/>
											</>
										)}
									</div>
									{opcoes.aprovarTodos && pendentes.length > 1 && (
										<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5">
											<span className="text-[13px] text-texto-2">Gostou de todos?</span>
											<button
												type="button"
												onClick={aprovarRestantes}
												disabled={enviando}
												className="h-11 rounded-[10px] border border-input bg-cartao font-medium text-sm hover:bg-fundo disabled:opacity-60"
											>
												Aprovar os {pendentes.length} restantes
											</button>
										</div>
									)}
								</>
							)}
							<p className="text-suave text-xs leading-relaxed">
								Este link é só seu. Cada aprovação fica registrada com nome, data e horário.
							</p>
						</aside>

						{/* Celular: concluído e "aprovar restantes" abaixo da legenda */}
						<div className="flex flex-col gap-3 px-4 lg:hidden">
							{concluido && <Concluido resumo={resumo} />}
							{!concluido && !ajuste && opcoes.aprovarTodos && pendentes.length > 1 && (
								<button
									type="button"
									onClick={aprovarRestantes}
									disabled={enviando}
									className="h-11 rounded-xl border border-input font-medium text-sm disabled:opacity-60"
								>
									Aprovar os {pendentes.length} restantes
								</button>
							)}
							<p className="text-suave text-xs leading-relaxed">
								Este link é só seu. Cada aprovação fica registrada com nome, data e horário.
							</p>
						</div>
					</div>
				)}
			</main>

			{/* Celular: barra fixa de decisão */}
			{item && !estado(item) && !ajuste && !concluido && (
				<div className="fixed inset-x-0 bottom-0 z-20 border-[#F0EFEC] border-t bg-cartao px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:hidden">
					<BotoesDecisao aprovar={aprovar} pedirAjuste={() => setAjuste(true)} enviando={enviando} />
				</div>
			)}

			{carregou && !nome && <PedirNome cliente={cliente.nome} salvar={setNome} />}
		</div>
	);
}

function BotoesDecisao({
	aprovar,
	pedirAjuste,
	enviando,
	vertical,
}: {
	aprovar: () => void;
	pedirAjuste: () => void;
	enviando: boolean;
	vertical?: boolean;
}) {
	const btAprovar = (
		<button
			type="button"
			onClick={aprovar}
			disabled={enviando}
			className={cn(
				"flex h-[52px] items-center justify-center gap-2 rounded-xl bg-destaque font-semibold text-[15px] text-white disabled:opacity-60",
				!vertical && "flex-[1.4] rounded-[14px]",
			)}
		>
			<Check className="size-[18px]" strokeWidth={2.4} aria-hidden />
			Aprovar
		</button>
	);
	const btAjuste = (
		<button
			type="button"
			onClick={pedirAjuste}
			disabled={enviando}
			className={cn(
				"rounded-xl border border-[#FDBA74] bg-cartao font-medium text-[#9A3412] text-[15px] disabled:opacity-60",
				vertical ? "h-12" : "h-[52px] flex-1 rounded-[14px]",
			)}
		>
			Pedir ajuste
		</button>
	);
	return vertical ? (
		<div className="flex flex-col gap-2">
			{btAprovar}
			{btAjuste}
		</div>
	) : (
		<div className="flex gap-2">
			{btAjuste}
			{btAprovar}
		</div>
	);
}

function Concluido({ resumo }: { resumo: string }) {
	return (
		<div
			role="status"
			className="flex flex-col items-start gap-2.5 rounded-2xl border border-borda bg-cartao px-6 py-7"
		>
			<span className="flex size-11 items-center justify-center rounded-full bg-destaque-bg text-destaque">
				<Check className="size-[22px]" strokeWidth={2.4} aria-hidden />
			</span>
			<h2 className="font-semibold text-xl">Tudo revisado, obrigado!</h2>
			<p className="text-sm text-texto-2 leading-relaxed">{resumo} A equipe da Girapix já foi avisada.</p>
		</div>
	);
}

function Estrategia({ item }: { item: ItemPortal }) {
	if (!item.editoria && !item.objetivo && !item.publicoAlvo) return null;
	return (
		<dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-xl bg-[#FAFAF9] px-4 py-3.5 text-[13px] leading-snug">
			{item.editoria && (
				<>
					<dt className="text-suave">Editoria</dt>
					<dd className="font-medium">{item.editoria}</dd>
				</>
			)}
			{item.objetivo && (
				<>
					<dt className="text-suave">Objetivo</dt>
					<dd>{item.objetivo}</dd>
				</>
			)}
			{item.publicoAlvo && (
				<>
					<dt className="text-suave">Público-alvo</dt>
					<dd>{item.publicoAlvo}</dd>
				</>
			)}
		</dl>
	);
}

function Miniatura({ item }: { item: ItemPortal }) {
	const a = item.arquivos[0];
	const vertical = PROPORCAO[item.tipo] === "9:16";
	return (
		<span
			className={cn(
				"relative flex-none overflow-hidden rounded-lg bg-[#292524]",
				vertical ? "h-[78px] w-11" : "h-[55px] w-11",
			)}
		>
			{a &&
				(ehVideo(a) ? (
					<video src={`${a.url}#t=0.5`} muted preload="metadata" className="size-full object-cover" />
				) : (
					// biome-ignore lint/performance/noImgElement: URL assinada do storage
					<img src={a.url} alt="" className="size-full object-cover" />
				))}
		</span>
	);
}

// ── Prévia no estilo Instagram + pedido de ajuste ───────────────────

function PreviaInstagram({
	item,
	handle,
	logoUrl,
	nomeCliente,
	modoAjuste,
	onAjuste,
	cancelarAjuste,
	motivos,
	exigirMotivo,
	enviando,
}: {
	item: ItemPortal;
	handle: string;
	logoUrl: string | null;
	nomeCliente: string;
	modoAjuste: boolean;
	onAjuste: (d: { motivoId: string; texto: string; ancora: Ancora | null }) => void;
	cancelarAjuste: () => void;
	motivos: { id: string; nome: string }[];
	exigirMotivo: boolean;
	enviando: boolean;
}) {
	const vertical = PROPORCAO[item.tipo as TipoCriativo] === "9:16";
	const carrossel = item.tipo === "carrossel";
	const [tela, setTela] = useState(0);
	const arquivo = carrossel ? item.arquivos[tela] : item.arquivos.at(-1);
	const video = useRef<HTMLVideoElement | null>(null);
	const [ancora, setAncora] = useState<Ancora | null>(null);
	const [motivoId, setMotivoId] = useState("");
	const [texto, setTexto] = useState("");
	const form = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		if (!modoAjuste) {
			setAncora(null);
			return;
		}
		video.current?.pause();
		form.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
		if (carrossel) setAncora({ tela });
	}, [modoAjuste, carrossel, tela]);

	const hashtags = useMemo(() => {
		const l = item.legenda ?? "";
		return { corpo: l.replace(/(\s*#[\p{L}\p{N}_]+)+\s*$/u, "").trim(), tags: l.match(/#[\p{L}\p{N}_]+/gu) ?? [] };
	}, [item.legenda]);

	function marcarNaArte(e: React.MouseEvent<HTMLButtonElement>) {
		const r = e.currentTarget.getBoundingClientRect();
		const x = Math.round(((e.clientX - r.left) / r.width) * 1000) / 10;
		const y = Math.round(((e.clientY - r.top) / r.height) * 1000) / 10;
		setAncora({ x, y, ...(carrossel ? { tela } : {}) });
	}

	const rotuloAncora = !ancora
		? null
		: ancora.legenda
			? "Na legenda"
			: ancora.segundo !== undefined
				? `No vídeo · ${minSeg(ancora.segundo)}`
				: ancora.x !== undefined
					? carrossel
						? `Tela ${(ancora.tela ?? 0) + 1} · ponto marcado`
						: "Ponto marcado na arte"
					: ancora.tela !== undefined
						? `Tela ${ancora.tela + 1}`
						: null;

	return (
		<div className="flex flex-col gap-4 lg:flex-[0_0_340px]">
			<section
				aria-label="Prévia"
				className="mx-4 overflow-hidden rounded-2xl border-borda bg-cartao lg:mx-0 lg:rounded-[20px] lg:border"
			>
				<div className="hidden items-center gap-2.5 px-3.5 py-3 lg:flex">
					<Logo url={logoUrl} nome={nomeCliente} className="size-[30px] rounded-full" />
					<span className="font-semibold text-[13px]">{handle}</span>
					<span className="flex-1" />
					<span className="text-suave text-xs">{ROTULO_TIPO[item.tipo]}</span>
				</div>
				<div
					className={cn(
						"relative w-full overflow-hidden bg-[#292524]",
						vertical ? "aspect-[9/16] max-lg:max-h-[62dvh]" : "aspect-[4/5]",
						"max-lg:rounded-2xl",
					)}
				>
					{!arquivo ? (
						<span className="absolute inset-0 flex items-center justify-center text-[#A8A29E] text-xs">
							{ROTULO_TIPO[item.tipo]} · {PROPORCAO[item.tipo]}
						</span>
					) : ehVideo(arquivo) ? (
						// biome-ignore lint/a11y/useMediaCaption: a legenda do vídeo vem gravada na peça final
						<video
							ref={video}
							src={arquivo.url}
							controls
							playsInline
							preload="metadata"
							onPause={(e) => modoAjuste && setAncora({ segundo: Math.floor(e.currentTarget.currentTime) })}
							className="absolute inset-0 size-full bg-black object-contain"
						/>
					) : modoAjuste ? (
						<button
							type="button"
							onClick={marcarNaArte}
							aria-label="Marcar o ponto do ajuste na arte"
							className="absolute inset-0 cursor-crosshair"
						>
							{/* biome-ignore lint/performance/noImgElement: URL assinada do storage */}
							<img src={arquivo.url} alt={item.nome} className="size-full object-contain" />
						</button>
					) : (
						// biome-ignore lint/performance/noImgElement: URL assinada do storage
						<img src={arquivo.url} alt={item.nome} className="absolute inset-0 size-full object-contain" />
					)}
					{ancora?.x !== undefined && (ancora.tela === undefined || ancora.tela === tela) && (
						<span
							aria-hidden
							className="-translate-x-1/2 -translate-y-1/2 pointer-events-none absolute size-6 rounded-full border-2 border-white bg-[#EA580C] shadow"
							style={{ left: `${ancora.x}%`, top: `${ancora.y}%` }}
						/>
					)}
					{carrossel && item.arquivos.length > 1 && (
						<>
							<button
								type="button"
								aria-label="Tela anterior"
								disabled={tela === 0}
								onClick={() => setTela((t) => t - 1)}
								className="-translate-y-1/2 absolute top-1/2 left-2 flex size-8 items-center justify-center rounded-full bg-white/90 disabled:hidden"
							>
								<ChevronLeft className="size-4" />
							</button>
							<button
								type="button"
								aria-label="Próxima tela"
								disabled={tela === item.arquivos.length - 1}
								onClick={() => setTela((t) => t + 1)}
								className="-translate-y-1/2 absolute top-1/2 right-2 flex size-8 items-center justify-center rounded-full bg-white/90 disabled:hidden"
							>
								<ChevronRight className="size-4" />
							</button>
							<span className="absolute top-2.5 right-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white">
								{tela + 1}/{item.arquivos.length}
							</span>
						</>
					)}
					{modoAjuste && arquivo && (
						<span className="pointer-events-none absolute inset-x-3 bottom-14 rounded-lg bg-black/60 px-2.5 py-2 text-center text-white text-xs">
							{ehVideo(arquivo) ? "Pause no ponto que quer mudar" : "Toque na arte para marcar o ponto"}
						</span>
					)}
					{item.publicacao && !modoAjuste && (
						<span className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white lg:hidden">
							Publicação {publicacao(item.publicacao)}
						</span>
					)}
				</div>
				<div className="px-0.5 pt-3 pb-4 text-[13px] text-[#292524] leading-relaxed lg:px-3.5">
					{item.legenda ? (
						<>
							<p className="whitespace-pre-line">
								<strong className="font-semibold">{handle}</strong> {hashtags.corpo}
							</p>
							{hashtags.tags.length > 0 && <p className="mt-1.5 text-destaque">{hashtags.tags.join(" ")}</p>}
						</>
					) : (
						<p className="text-suave">Sem legenda.</p>
					)}
				</div>
			</section>

			{modoAjuste && (
				<div ref={form} className="mx-4 flex flex-col gap-3 rounded-2xl border border-[#FED7AA] bg-cartao p-4 lg:mx-0">
					<span className="font-medium text-[#44403C] text-[13px]">Onde?</span>
					<div className="flex flex-wrap gap-1.5">
						{rotuloAncora && !ancora?.legenda && (
							<span className="rounded-full bg-[#FFF7ED] px-2.5 py-1 font-semibold text-[#9A3412] text-xs">
								{rotuloAncora}
							</span>
						)}
						<button
							type="button"
							aria-pressed={!!ancora?.legenda}
							onClick={() => setAncora(ancora?.legenda ? null : { legenda: true })}
							className={cn(
								"rounded-full border px-2.5 py-1 text-xs",
								ancora?.legenda
									? "border-[#FDBA74] bg-[#FFF7ED] font-semibold text-[#9A3412]"
									: "border-input text-[#44403C]",
							)}
						>
							Na legenda
						</button>
						<button
							type="button"
							aria-pressed={!ancora}
							onClick={() => setAncora(null)}
							className={cn(
								"rounded-full border px-2.5 py-1 text-xs",
								!ancora ? "border-[#FDBA74] bg-[#FFF7ED] font-semibold text-[#9A3412]" : "border-input text-[#44403C]",
							)}
						>
							No criativo todo
						</button>
					</div>
					<fieldset className="flex flex-col gap-1.5">
						<legend className="mb-1.5 font-medium text-[#44403C] text-[13px]">
							Motivo{exigirMotivo ? "" : " (opcional)"}
						</legend>
						<div className="flex flex-wrap gap-1.5">
							{motivos.map((m) => (
								<label
									key={m.id}
									className={cn(
										"cursor-pointer rounded-full border px-2.5 py-1 text-xs has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
										motivoId === m.id
											? "border-[#C2410C] bg-[#C2410C] font-semibold text-white"
											: "border-input text-[#44403C]",
									)}
								>
									<input
										type="radio"
										name="motivo"
										value={m.id}
										checked={motivoId === m.id}
										onChange={() => setMotivoId(m.id)}
										onClick={() => !exigirMotivo && motivoId === m.id && setMotivoId("")}
										className="sr-only"
									/>
									{m.nome}
								</label>
							))}
						</div>
					</fieldset>
					<label htmlFor="ajuste-texto" className="font-medium text-[#44403C] text-[13px]">
						O que você quer mudar?
					</label>
					<textarea
						id="ajuste-texto"
						rows={4}
						value={texto}
						onChange={(e) => setTexto(e.target.value)}
						placeholder="Ex.: trocar a música, deixar o logo maior no final…"
						className="w-full resize-y rounded-xl border border-input p-3 text-sm leading-normal outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
					/>
					<div className="flex gap-2">
						<button
							type="button"
							onClick={cancelarAjuste}
							className="h-11 flex-1 rounded-[10px] border border-input text-sm"
						>
							Voltar
						</button>
						<button
							type="button"
							disabled={enviando}
							onClick={() => {
								if (exigirMotivo && !motivoId) return void toast.error("Escolha o motivo do ajuste.");
								if (texto.trim().length < 3) return void toast.error("Diga o que você quer mudar.");
								onAjuste({ motivoId, texto, ancora });
							}}
							className="h-11 flex-[2] rounded-[10px] bg-[#C2410C] font-semibold text-sm text-white disabled:opacity-60"
						>
							{enviando ? "Enviando…" : "Enviar ajuste"}
						</button>
					</div>
				</div>
			)}
		</div>
	);
}

// ── Nome do cliente (uma vez por aparelho) ──────────────────────────

function PedirNome({ cliente, salvar }: { cliente: string; salvar: (nome: string) => void }) {
	const [nome, setNome] = useState("");
	return (
		<div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
			<form
				aria-labelledby="pedir-nome"
				onSubmit={(e) => {
					e.preventDefault();
					const n = nome.trim();
					if (n.length < 2) return void toast.error("Diga seu nome para continuar.");
					localStorage.setItem(CHAVE_NOME, n);
					salvar(n);
				}}
				className="flex w-full max-w-sm flex-col gap-4 rounded-2xl bg-cartao p-6 shadow-xl"
			>
				<div className="flex flex-col gap-1">
					<h2 id="pedir-nome" className="font-bold text-lg">
						Antes de começar
					</h2>
					<p className="text-sm text-texto-2">
						Como você se chama? Seu nome fica registrado em cada aprovação de {cliente}.
					</p>
				</div>
				<label htmlFor="portal-nome" className="sr-only">
					Seu nome
				</label>
				<input
					id="portal-nome"
					autoComplete="name"
					value={nome}
					onChange={(e) => setNome(e.target.value)}
					placeholder="Seu nome"
					className="h-12 rounded-xl border border-input px-3.5 text-[15px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
				/>
				<button type="submit" className="h-12 rounded-xl bg-destaque font-semibold text-[15px] text-white">
					Continuar
				</button>
			</form>
		</div>
	);
}
