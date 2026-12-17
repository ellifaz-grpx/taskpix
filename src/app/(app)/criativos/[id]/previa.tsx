"use client";

import { ChevronLeft, ChevronRight, ImageIcon, Play, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoesArquivo from "@/app/(app)/arquivos/acoes";
import * as acoes from "@/app/(app)/criativos/acoes";
import { type ArquivoTela, ehImagem, ehVideo, useEnviarPara } from "@/components/producao/arquivos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PROPORCAO, type TipoCriativo } from "@/lib/fluxo";
import { cn } from "@/lib/utils";

export type Versao = { id: string; numero: number; oQueMudou: string | null; enviadaEm: string; por: string };
export type Peca = ArquivoTela & { versaoId: string | null };
export type Ancora = { segundo?: number; x?: number; y?: number; tela?: number };
export type Marca = { id: string; n: number; ancora: Ancora };

export const minSeg = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * Prévia adaptada ao formato (docs/01-dominio.md → Pautas e criativos):
 * vídeo 9:16 com marcas no tempo, arte 4:5 com pinos, carrossel com telas.
 * Clicar marca o ponto do próximo comentário.
 */
export function Previa({
	criativoId,
	tipo,
	versoes,
	versaoId,
	escolherVersao,
	pecas,
	marcas,
	ancora,
	setAncora,
	tela,
	setTela,
	video,
	editavel,
}: {
	criativoId: string;
	tipo: TipoCriativo;
	versoes: Versao[];
	versaoId: string | null;
	escolherVersao: (id: string) => void;
	pecas: Peca[];
	marcas: Marca[];
	ancora: Ancora | null;
	setAncora: (a: Ancora | null) => void;
	tela: number;
	setTela: (n: number) => void;
	video: React.RefObject<HTMLVideoElement | null>;
	editavel: boolean;
}) {
	const router = useRouter();
	const vertical = PROPORCAO[tipo] === "9:16";
	// Tarefa mostra as entregas da versão uma a uma, como as telas do carrossel.
	const carrossel = tipo === "carrossel" || tipo === "tarefa";
	const daVersao = pecas.filter((p) => p.versaoId === versaoId);
	const atual = carrossel ? daVersao[tela] : daVersao.at(-1);
	const v = versoes.find((x) => x.id === versaoId);
	const [duracao, setDuracao] = useState(0);
	const [novaVersao, setNovaVersao] = useState<string | null>(null);
	const [salvando, iniciar] = useTransition();
	const env = useEnviarPara(
		{ tipo: "versao", id: versaoId ?? "00000000-0000-0000-0000-000000000000", categoria: "peca_final" },
		v ? `Peça final · v${v.numero}` : "Peça final",
	);

	function criarVersao(e: React.FormEvent) {
		e.preventDefault();
		iniciar(async () => {
			const r = await acoes.novaVersao(criativoId, novaVersao ?? "");
			if (!r.ok) return void toast.error(r.erro);
			setNovaVersao(null);
			toast(`v${r.dados.numero} criada. Envie a peça final dela.`);
			escolherVersao(r.dados.id);
			router.refresh();
		});
	}

	function tirarTela(id: string) {
		iniciar(async () => {
			const r = await acoesArquivo.excluirArquivo(id);
			if (!r.ok) return void toast.error(r.erro);
			setTela(Math.max(0, tela - 1));
			router.refresh();
		});
	}

	const marcasDaTela = marcas.filter((m) => !carrossel || (m.ancora.tela ?? 0) === tela);

	const vazio = (
		<div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-xs">
			{vertical ? (
				<Play className="size-8 opacity-60" aria-hidden />
			) : (
				<ImageIcon className="size-8 opacity-60" aria-hidden />
			)}
			<span>
				{tipo === "tarefa"
					? `Arquivo ${tela + 1} da entrega`
					: vertical
						? "Prévia do vídeo"
						: carrossel
							? `Tela ${tela + 1} do carrossel`
							: "Arte do post"}
			</span>
			{editavel && versaoId && (
				<Button size="sm" variant="outline" onClick={env.abrir} className="bg-cartao text-texto">
					Enviar peça final
				</Button>
			)}
			{editavel && !versaoId && <span className="opacity-80">Crie a v1 para enviar a peça final.</span>}
		</div>
	);

	return (
		<section aria-label="Prévia" className="flex w-full flex-col gap-3 sm:w-[300px] sm:flex-none">
			{editavel && versaoId && env.input(carrossel || !vertical ? "image/*,.pdf" : "video/*,image/*")}
			<div
				{...(editavel && versaoId ? env.zona : {})}
				className={cn(
					"relative mx-auto w-full overflow-hidden",
					vertical
						? "aspect-[9/16] max-w-[300px] rounded-[20px] bg-[#1C1917] text-[#A8A29E]"
						: "aspect-[4/5] rounded-[14px] bg-[#EFEEEA] text-suave",
					env.sobre && "ring-4 ring-destaque",
				)}
			>
				{!atual ? (
					vazio
				) : atual.ver && ehVideo(atual) ? (
					// biome-ignore lint/a11y/useMediaCaption: peça em produção, legenda vem no arquivo final
					<video
						ref={video}
						src={atual.ver}
						controls
						playsInline
						preload="metadata"
						onLoadedMetadata={(e) => setDuracao(e.currentTarget.duration || 0)}
						onPause={(e) => setAncora({ segundo: Math.floor(e.currentTarget.currentTime) })}
						onSeeked={(e) => setAncora({ segundo: Math.floor(e.currentTarget.currentTime) })}
						className="absolute inset-0 size-full bg-black object-contain"
					/>
				) : atual.ver && ehImagem(atual) ? (
					<button
						type="button"
						aria-label="Marcar um ponto na arte para comentar"
						onClick={(e) => {
							const r = e.currentTarget.getBoundingClientRect();
							const x = Math.round(((e.clientX - r.left) / r.width) * 100);
							const y = Math.round(((e.clientY - r.top) / r.height) * 100);
							setAncora({ x, y, ...(carrossel ? { tela } : {}) });
						}}
						className="absolute inset-0 cursor-crosshair"
					>
						{/* biome-ignore lint/performance/noImgElement: URL assinada, sem otimização do Next */}
						<img src={atual.ver} alt={atual.nome} className="size-full object-cover" />
					</button>
				) : (
					<span className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs">
						{atual.nome}
					</span>
				)}
				{!vertical &&
					marcasDaTela
						.filter((m) => m.ancora.x !== undefined)
						.map((m) => (
							<span
								key={m.id}
								title={`Comentário ${m.n}`}
								style={{ left: `${m.ancora.x}%`, top: `${m.ancora.y}%` }}
								className="-translate-x-1/2 -translate-y-1/2 pointer-events-none absolute flex size-[26px] items-center justify-center rounded-full border-2 border-white bg-[#EA580C] font-bold text-white text-xs shadow"
							>
								{m.n}
							</span>
						))}
				{!vertical && ancora?.x !== undefined && (!carrossel || ancora.tela === tela) && (
					<span
						style={{ left: `${ancora.x}%`, top: `${ancora.y}%` }}
						className="-translate-x-1/2 -translate-y-1/2 pointer-events-none absolute size-[26px] rounded-full border-2 border-[#EA580C] border-dashed bg-white/70"
					/>
				)}
				{carrossel && daVersao.length > 1 && (
					<>
						<button
							type="button"
							aria-label="Tela anterior"
							onClick={() => setTela(Math.max(0, tela - 1))}
							className="-translate-y-1/2 absolute top-1/2 left-2 flex size-8 items-center justify-center rounded-full bg-white/90 text-texto"
						>
							<ChevronLeft className="size-4" />
						</button>
						<button
							type="button"
							aria-label="Próxima tela"
							onClick={() => setTela(Math.min(daVersao.length - 1, tela + 1))}
							className="-translate-y-1/2 absolute top-1/2 right-2 flex size-8 items-center justify-center rounded-full bg-white/90 text-texto"
						>
							<ChevronRight className="size-4" />
						</button>
						<span className="absolute top-2.5 right-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white">
							{tela + 1} / {daVersao.length}
						</span>
					</>
				)}
			</div>

			{vertical && atual && duracao > 0 && (
				<div className="flex flex-col gap-1.5">
					<div className="relative h-1.5 rounded-md bg-borda">
						{marcas
							.filter((m) => m.ancora.segundo !== undefined)
							.map((m) => (
								<button
									key={m.id}
									type="button"
									title={`Comentário em ${minSeg(m.ancora.segundo ?? 0)}`}
									aria-label={`Ir para o comentário em ${minSeg(m.ancora.segundo ?? 0)}`}
									onClick={() => {
										if (video.current) video.current.currentTime = m.ancora.segundo ?? 0;
									}}
									style={{ left: `${Math.min(100, ((m.ancora.segundo ?? 0) / duracao) * 100)}%` }}
									className="-top-1 -translate-x-1/2 absolute size-3.5 rounded-full border-2 border-white bg-[#EA580C]"
								/>
							))}
					</div>
					<div className="flex justify-between text-suave text-xs tabular-nums">
						<span>{ancora?.segundo !== undefined ? minSeg(ancora.segundo) : "0:00"}</span>
						<span>{minSeg(duracao)}</span>
					</div>
				</div>
			)}

			{carrossel && (
				<fieldset className="grid grid-cols-6 gap-1.5">
					<legend className="sr-only">Telas do carrossel</legend>
					{daVersao.map((p, i) => (
						<span key={p.id} className="group relative">
							<button
								type="button"
								aria-pressed={i === tela}
								aria-label={`Tela ${i + 1}`}
								onClick={() => setTela(i)}
								className={cn(
									"relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-md border-2 bg-[#EFEEEA] font-semibold text-[11px] text-texto-3",
									i === tela ? "border-texto" : "border-transparent",
								)}
							>
								{p.ver && ehImagem(p) ? (
									// biome-ignore lint/performance/noImgElement: miniatura de URL assinada
									<img src={p.ver} alt="" className="absolute inset-0 size-full object-cover" />
								) : (
									i + 1
								)}
								{marcas.some((m) => (m.ancora.tela ?? -1) === i) && (
									<span className="-top-0.5 -right-0.5 absolute size-2 rounded-full bg-[#EA580C]" />
								)}
							</button>
							{editavel && (
								<button
									type="button"
									onClick={() => tirarTela(p.id)}
									aria-label={`Tirar a tela ${i + 1}`}
									className="-top-1.5 -right-1.5 absolute hidden rounded-full bg-cartao p-0.5 text-suave shadow group-hover:block"
								>
									<Trash2 className="size-3" />
								</button>
							)}
						</span>
					))}
					{editavel && versaoId && (
						<button
							type="button"
							aria-label="Adicionar tela"
							onClick={env.abrir}
							className="aspect-[4/5] rounded-md border border-input border-dashed text-sm text-texto-3"
						>
							+
						</button>
					)}
				</fieldset>
			)}

			{!vertical && atual && <p className="text-suave text-xs">Clique na arte para marcar um ponto e comentar.</p>}
			{vertical && atual && <p className="text-suave text-xs">Pause o vídeo no ponto que quer comentar.</p>}

			<fieldset className="flex flex-wrap items-center gap-1.5">
				<legend className="sr-only">Versões</legend>
				{versoes.map((x) => (
					<button
						key={x.id}
						type="button"
						aria-pressed={x.id === versaoId}
						onClick={() => escolherVersao(x.id)}
						className={cn(
							"h-8 rounded-lg border px-3 text-[13px]",
							x.id === versaoId ? "border-texto bg-texto font-semibold text-white" : "border-input bg-cartao",
						)}
					>
						v{x.numero}
					</button>
				))}
				<span className="flex-1" />
				{editavel && novaVersao === null && (
					<button
						type="button"
						onClick={() => setNovaVersao("")}
						className="flex h-8 items-center gap-1 rounded-lg border border-input border-dashed px-3 text-[13px] text-texto-2"
					>
						<Plus className="size-3.5" /> Versão
					</button>
				)}
				{editavel && versaoId && atual && !carrossel && (
					<button type="button" onClick={env.abrir} className="h-8 rounded-lg px-2 text-[13px] text-destaque">
						Trocar arquivo
					</button>
				)}
			</fieldset>
			{novaVersao !== null && (
				<form onSubmit={criarVersao} className="flex flex-col gap-2 rounded-xl bg-[#FAFAF9] p-3">
					<label htmlFor="o-que-mudou" className="font-medium text-[13px] text-texto-2">
						O que mudou na v{(versoes.at(-1)?.numero ?? 0) + 1}?
					</label>
					<Input
						id="o-que-mudou"
						value={novaVersao}
						onChange={(e) => setNovaVersao(e.target.value)}
						placeholder={versoes.length ? "Ex.: ajustes de texto e transições" : "Ex.: primeiro corte"}
						autoFocus
						required
					/>
					<div className="flex justify-end gap-2">
						<Button type="button" variant="ghost" size="sm" onClick={() => setNovaVersao(null)}>
							Cancelar
						</Button>
						<Button type="submit" size="sm" disabled={salvando}>
							Criar versão
						</Button>
					</div>
				</form>
			)}
		</section>
	);
}
