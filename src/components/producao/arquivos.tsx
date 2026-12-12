"use client";

import { ExternalLink, FileText, Link2, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import type { DonoProducao } from "@/app/(app)/arquivos/acoes";
import * as acoes from "@/app/(app)/arquivos/acoes";
import { DialogoArquivo, useExcluirArquivo } from "@/components/arquivos/editar";
import { tamanhoLegivel } from "@/components/arquivos/enviar";
import { useEnvios } from "@/components/arquivos/envios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dataCurta } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type ArquivoTela = {
	id: string;
	nome: string;
	mime: string | null;
	origem: "sistema" | "drive" | "link";
	url: string | null;
	tamanhoBytes: number | null;
	criadoEm: string;
	enviadoPor?: string;
	/** URL assinada para mostrar na tela (imagem ou vídeo). */
	ver?: string | null;
};

export const ehVideo = (a: { mime: string | null; nome: string }) =>
	a.mime?.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(a.nome);
export const ehImagem = (a: { mime: string | null; nome: string }) =>
	a.mime?.startsWith("image/") || /\.(jpe?g|png|gif|webp)$/i.test(a.nome);

export async function abrirArquivo(id: string) {
	const r = await acoes.linkDoArquivo(id);
	if (!r.ok) return void toast.error(r.erro);
	window.open(r.dados, "_blank", "noopener");
}

/** Zona de envio: clicar ou arrastar arquivos. O envio continua em segundo plano. */
export function useEnviarPara(dono: DonoProducao, onde: string) {
	const { enviar } = useEnvios();
	const ref = useRef<HTMLInputElement>(null);
	const [sobre, setSobre] = useState(false);
	return {
		ref,
		sobre,
		abrir: () => ref.current?.click(),
		input: (aceita?: string) => (
			<input
				ref={ref}
				type="file"
				multiple
				accept={aceita}
				className="hidden"
				onChange={(e) => {
					if (e.target.files?.length) enviar([...e.target.files], dono, onde);
					e.target.value = "";
				}}
			/>
		),
		zona: {
			onDragOver: (e: React.DragEvent) => {
				if (!e.dataTransfer.types.includes("Files")) return;
				e.preventDefault();
				setSobre(true);
			},
			onDragLeave: () => setSobre(false),
			onDrop: (e: React.DragEvent) => {
				if (!e.dataTransfer.files.length) return;
				e.preventDefault();
				setSobre(false);
				enviar([...e.dataTransfer.files], dono, onde);
			},
		},
	};
}

/** Grade de mídias (Conteúdo da pauta, design/Painel). */
export function GradeDeConteudo({
	arquivos,
	dono,
	onde,
	podeEnviar,
	proporcao = "aspect-[4/5]",
	colunas = "grid-cols-3",
}: {
	arquivos: ArquivoTela[];
	dono: DonoProducao;
	onde: string;
	podeEnviar: boolean;
	proporcao?: string;
	colunas?: string;
}) {
	const env = useEnviarPara(dono, onde);
	const excluir = useExcluirArquivo();
	return (
		<div
			{...(podeEnviar ? env.zona : {})}
			className={cn("flex flex-col gap-3 rounded-xl", env.sobre && "ring-2 ring-destaque")}
		>
			{podeEnviar && env.input("image/*,video/*")}
			{arquivos.length > 0 && (
				<ul className={cn("grid gap-2", colunas)}>
					{arquivos.map((a) => (
						<li key={a.id} className="group relative">
							<Miniatura a={a} className={proporcao} />
							{podeEnviar && (
								<button
									type="button"
									onClick={() => excluir(a)}
									aria-label={`Excluir ${a.nome}`}
									title="Excluir"
									className="absolute top-1 right-1 rounded-md bg-white/90 p-1 text-texto-3 opacity-100 hover:text-erro sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
								>
									<Trash2 className="size-3.5" />
								</button>
							)}
						</li>
					))}
				</ul>
			)}
			{podeEnviar ? (
				<button
					type="button"
					onClick={env.abrir}
					className="flex items-center justify-center gap-2 rounded-[10px] border border-input border-dashed py-3 text-[13px] text-texto-3 hover:bg-fundo"
				>
					<Plus className="size-4" aria-hidden /> Imagem ou vídeo · ou arraste para cá
				</button>
			) : (
				arquivos.length === 0 && <p className="text-[13px] text-suave">Nenhuma mídia ainda.</p>
			)}
		</div>
	);
}

export function Miniatura({ a, className }: { a: ArquivoTela; className?: string }) {
	const video = ehVideo(a);
	return (
		<button
			type="button"
			onClick={() => abrirArquivo(a.id)}
			title={a.nome}
			className={cn(
				"relative flex w-full items-center justify-center overflow-hidden rounded-[10px] bg-[#EFEEEA] text-[11px] text-suave",
				video && "bg-[#292524]",
				className,
			)}
		>
			{a.ver && ehImagem(a) ? (
				// biome-ignore lint/performance/noImgElement: URL assinada de curta duração, sem otimização do Next
				<img src={a.ver} alt={a.nome} className="absolute inset-0 size-full object-cover" loading="lazy" />
			) : a.ver && video ? (
				<video src={`${a.ver}#t=0.5`} muted preload="metadata" className="absolute inset-0 size-full object-cover" />
			) : (
				<span className="line-clamp-2 px-2">{a.nome}</span>
			)}
			{video && (
				<span className="relative flex size-7 items-center justify-center rounded-full bg-white/90">
					<Play className="size-3 fill-texto text-texto" aria-hidden />
				</span>
			)}
		</button>
	);
}

/** Documentos (envio) ou links (Drive e outros) de uma pauta ou criativo. */
export function ListaDeArquivos({
	arquivos,
	dono,
	onde,
	podeEnviar,
	modo,
	vazio,
}: {
	arquivos: ArquivoTela[];
	dono: DonoProducao;
	onde: string;
	podeEnviar: boolean;
	modo: "documentos" | "links" | "apoio";
	vazio: string;
}) {
	const router = useRouter();
	const uid = useId();
	const env = useEnviarPara(dono, onde);
	const [novo, setNovo] = useState(false);
	const [link, setLink] = useState({ nome: "", url: "" });
	const [salvando, iniciar] = useTransition();

	function salvarLink(e: React.FormEvent) {
		e.preventDefault();
		iniciar(async () => {
			const r = await acoes.adicionarLink(dono, link);
			if (!r.ok) return void toast.error(r.erro);
			setLink({ nome: "", url: "" });
			setNovo(false);
			router.refresh();
		});
	}

	const [editando, setEditando] = useState<ArquivoTela | null>(null);
	const excluir = useExcluirArquivo();

	return (
		<div
			{...(podeEnviar && modo !== "links" ? env.zona : {})}
			className={cn("flex flex-col gap-3 rounded-xl", env.sobre && "ring-2 ring-destaque")}
		>
			{podeEnviar &&
				modo !== "links" &&
				env.input(modo === "documentos" ? ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" : undefined)}
			{arquivos.length === 0 ? (
				<p className="text-[13px] text-suave">{vazio}</p>
			) : (
				<ul className="flex flex-col gap-1.5">
					{arquivos.map((a) => (
						<li
							key={a.id}
							className="group flex items-center gap-2.5 rounded-[10px] border border-[#F0EFEC] px-3 py-2.5 text-sm"
						>
							{a.origem === "sistema" ? (
								<FileText className="size-4 shrink-0 text-texto-3" aria-hidden />
							) : (
								<Link2 className="size-4 shrink-0 text-texto-3" aria-hidden />
							)}
							<button
								type="button"
								onClick={() => abrirArquivo(a.id)}
								className="min-w-0 flex-1 truncate text-left hover:text-destaque"
							>
								{a.nome}
							</button>
							<span className="shrink-0 text-suave text-xs">
								{a.origem === "drive" ? "Drive" : a.origem === "link" ? "Link" : tamanhoLegivel(a.tamanhoBytes)}
								{a.enviadoPor ? ` · ${a.enviadoPor}` : ""} · {dataCurta(new Date(a.criadoEm))}
							</span>
							<ExternalLink className="size-3.5 shrink-0 text-suave" aria-hidden />
							{podeEnviar && (
								<span className="flex shrink-0 items-center gap-0.5">
									<button
										type="button"
										onClick={() => setEditando(a)}
										aria-label={`Editar ${a.nome}`}
										title="Editar"
										className="rounded-md p-1 text-suave hover:bg-destaque-bg hover:text-destaque"
									>
										<Pencil className="size-3.5" />
									</button>
									<button
										type="button"
										onClick={() => excluir(a)}
										aria-label={`Excluir ${a.nome}`}
										title="Excluir"
										className="rounded-md p-1 text-suave hover:bg-erro-bg hover:text-erro"
									>
										<Trash2 className="size-3.5" />
									</button>
								</span>
							)}
						</li>
					))}
				</ul>
			)}
			{podeEnviar &&
				(novo ? (
					<form onSubmit={salvarLink} className="flex flex-wrap items-end gap-2 rounded-xl bg-[#FAFAF9] p-3">
						<label
							htmlFor={`${uid}-u`}
							className="flex min-w-56 flex-[2] flex-col gap-1 font-medium text-texto-2 text-xs"
						>
							Link
							<Input
								id={`${uid}-u`}
								value={link.url}
								onChange={(e) => setLink((l) => ({ ...l, url: e.target.value }))}
								placeholder="https://drive.google.com/…"
								className="h-10"
								required
								autoFocus
							/>
						</label>
						<label
							htmlFor={`${uid}-n`}
							className="flex min-w-40 flex-1 flex-col gap-1 font-medium text-texto-2 text-xs"
						>
							Nome
							<Input
								id={`${uid}-n`}
								value={link.nome}
								onChange={(e) => setLink((l) => ({ ...l, nome: e.target.value }))}
								placeholder="Ex.: Captação · 23 arquivos"
								className="h-10"
							/>
						</label>
						<Button type="submit" disabled={salvando} className="h-10">
							Adicionar
						</Button>
						<Button type="button" variant="ghost" onClick={() => setNovo(false)} className="h-10">
							Cancelar
						</Button>
					</form>
				) : (
					<div className="flex flex-wrap gap-2">
						{modo !== "links" && (
							<Button variant="outline" size="sm" onClick={env.abrir}>
								<Plus className="size-4" /> {modo === "documentos" ? "Enviar documento" : "Enviar arquivo"}
							</Button>
						)}
						{modo !== "documentos" && (
							<Button variant="outline" size="sm" onClick={() => setNovo(true)}>
								<Link2 className="size-4" /> {modo === "apoio" ? "Link do Drive" : "Adicionar link"}
							</Button>
						)}
					</div>
				))}
			{editando && <DialogoArquivo arquivo={editando} fechar={() => setEditando(null)} />}
		</div>
	);
}
