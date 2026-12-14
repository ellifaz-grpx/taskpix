"use client";

import { FolderOpen, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { salvarPasta } from "@/app/(app)/pasta-drive-acao";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ehDoDrive, type NivelPasta, pastaEfetiva, ROTULO_NIVEL } from "@/lib/pasta-drive-comum";
import { cn } from "@/lib/utils";

/** Logo do Google Drive em traço simples (três faces). */
function IconeDrive({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 24 24" className={className} aria-hidden>
			<path d="M8.2 3h7.6l6.2 10.7-3.8 6.6L12 9.6z" fill="#FBBC04" />
			<path d="M8.2 3 2 13.7l3.8 6.6L12 9.6z" fill="#34A853" />
			<path d="M5.8 20.3h12.4l3.8-6.6H9.6z" fill="#4285F4" />
		</svg>
	);
}

/**
 * Botão "Abrir no Drive" de projeto, pauta ou criativo.
 * Sem link próprio, usa o do nível de cima (criativo → pauta → projeto) e diz de onde veio.
 */
export function PastaNoDrive({
	nivel,
	id,
	proprio,
	acima = [],
	editavel,
	className,
}: {
	nivel: NivelPasta;
	id: string;
	proprio: string | null;
	/** Links dos níveis de cima, do mais próximo ao mais distante. */
	acima?: { nivel: NivelPasta; url: string | null }[];
	editavel: boolean;
	className?: string;
}) {
	const [editando, setEditando] = useState(false);
	const efetiva = pastaEfetiva([{ nivel, url: proprio }, ...acima]);
	if (!efetiva && !editavel) return null;
	const herdada = efetiva && efetiva.de !== nivel;
	return (
		<span className={cn("inline-flex items-center gap-1", className)}>
			{efetiva ? (
				<Button variant="outline" size="sm" asChild className="h-9">
					<a href={efetiva.url} target="_blank" rel="noopener noreferrer" title={efetiva.url}>
						{ehDoDrive(efetiva.url) ? <IconeDrive className="size-4" /> : <FolderOpen className="size-4" />}
						Abrir no Drive
						{herdada && <span className="font-normal text-suave">· {ROTULO_NIVEL[efetiva.de]}</span>}
					</a>
				</Button>
			) : (
				<Button type="button" variant="ghost" size="sm" className="h-9 text-texto-3" onClick={() => setEditando(true)}>
					<Plus className="size-4" /> Pasta no Drive
				</Button>
			)}
			{editavel && efetiva && (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-9 text-texto-3"
					aria-label={
						proprio ? `Mudar a pasta ${ROTULO_NIVEL[nivel]}` : `Colocar uma pasta própria ${ROTULO_NIVEL[nivel]}`
					}
					title={proprio ? "Mudar a pasta" : "Colocar uma pasta própria"}
					onClick={() => setEditando(true)}
				>
					<Pencil className="size-3.5" />
				</Button>
			)}
			{editando && (
				<DialogoPasta
					nivel={nivel}
					id={id}
					proprio={proprio}
					herdada={herdada ? efetiva : null}
					fechar={() => setEditando(false)}
				/>
			)}
		</span>
	);
}

function DialogoPasta({
	nivel,
	id,
	proprio,
	herdada,
	fechar,
}: {
	nivel: NivelPasta;
	id: string;
	proprio: string | null;
	herdada: { url: string; de: NivelPasta } | null;
	fechar: () => void;
}) {
	const uid = useId();
	const router = useRouter();
	const [url, setUrl] = useState(proprio ?? "");
	const [pend, iniciar] = useTransition();
	const salvar = (valor: string) =>
		iniciar(async () => {
			const r = await salvarPasta(nivel, id, valor);
			if (!r.ok) return void toast.error(r.erro);
			toast.success(valor ? "Pasta salva" : "Pasta tirada");
			fechar();
			router.refresh();
		});
	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent>
				<DialogTitle>Pasta no Drive {ROTULO_NIVEL[nivel]}</DialogTitle>
				<DialogDescription>
					Cole o link da pasta (no Drive, use Compartilhar › Copiar link).
					{nivel !== "projeto" && " Sem link próprio, o botão abre a pasta do nível de cima."}
				</DialogDescription>
				<form
					id={`${uid}-f`}
					onSubmit={(e) => {
						e.preventDefault();
						// O diálogo fica num portal, mas o evento sobe pela árvore do React: sem isso, enviaria o formulário do cliente.
						e.stopPropagation();
						salvar(url);
					}}
				>
					<Campo
						rotulo="Link da pasta"
						htmlFor={`${uid}-u`}
						dica={herdada && !proprio ? `Hoje abre a pasta ${ROTULO_NIVEL[herdada.de]}.` : undefined}
					>
						<Input
							id={`${uid}-u`}
							value={url}
							onChange={(e) => setUrl(e.target.value)}
							placeholder="https://drive.google.com/drive/folders/…"
							className="h-11"
						/>
					</Campo>
				</form>
				<DialogFooter className="sm:justify-between">
					{proprio ? (
						<Button
							variant="ghost"
							className="text-erro hover:bg-erro-bg hover:text-erro"
							disabled={pend}
							onClick={() => salvar("")}
						>
							Tirar o link
						</Button>
					) : (
						<span />
					)}
					<div className="flex gap-2">
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						<Button type="submit" form={`${uid}-f`} disabled={pend || !url.trim()}>
							Salvar
						</Button>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
