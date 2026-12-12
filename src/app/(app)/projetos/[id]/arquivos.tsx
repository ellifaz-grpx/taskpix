"use client";

import { ExternalLink, Link2, Pencil, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { DialogoArquivo, useExcluirArquivo } from "@/components/arquivos/editar";
import { enviarArquivo, tamanhoLegivel } from "@/components/arquivos/enviar";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { dataCurta } from "@/lib/formato";
import * as acoes from "../acoes";

type Arquivo = {
	id: string;
	nome: string;
	categoria: string;
	origem: "sistema" | "drive" | "link";
	url: string | null;
	tamanhoBytes: number | null;
	criadoEm: string;
	enviadoPor: string | null;
};

const LIMITE = 2 * 1024 ** 3;
const ext = (n: string) => n.split(".").pop()?.toUpperCase().slice(0, 4) ?? "ARQ";

/** Documentos (PDF, DOCX, XLSX, PPTX) e Arquivos (peças, links do Drive). Envio em paralelo: se um falha, os outros seguem. */
export function AbaArquivos({
	projetoId,
	categoria,
	arquivos,
	podeEnviar,
}: {
	projetoId: string;
	categoria: "documento" | "conteudo";
	arquivos: Arquivo[];
	podeEnviar: boolean;
}) {
	const router = useRouter();
	const ref = useRef<HTMLInputElement>(null);
	const [envios, setEnvios] = useState<{ nome: string; pct: number }[]>([]);
	const [link, setLink] = useState(false);
	const docs = categoria === "documento";

	async function enviarUm(f: File) {
		if (f.size > LIMITE) {
			toast.error(`"${f.name}" passa de 2 GB. Coloque na pasta do projeto no Drive e cole o link.`);
			return;
		}
		const p = await acoes.prepararEnvio(projetoId, categoria, { nome: f.name, mime: f.type, tamanho: f.size });
		if (!p.ok) return void toast.error(p.erro);
		const marca = (pct: number) => setEnvios((l) => l.map((x) => (x.nome === f.name ? { ...x, pct } : x)));
		setEnvios((l) => [...l, { nome: f.name, pct: 0 }]);
		try {
			const e = await enviarArquivo(f, p.dados, marca);
			const r = await acoes.confirmarEnvio(projetoId, categoria, { ...e, nome: f.name, mime: f.type });
			if (!r.ok) toast.error(r.erro);
		} catch {
			toast.error(`O envio de "${f.name}" falhou. Os outros continuam.`);
		} finally {
			setEnvios((l) => l.filter((x) => x.nome !== f.name));
		}
	}

	async function enviar(lista: FileList | null) {
		if (!lista?.length) return;
		const todos = [...lista];
		await Promise.allSettled(todos.map(enviarUm));
		router.refresh();
	}

	async function abrir(a: Arquivo) {
		const r = await acoes.linkDoArquivo(a.id);
		if (!r.ok) return void toast.error(r.erro);
		window.open(r.dados, "_blank", "noopener");
	}

	const [editando, setEditando] = useState<Arquivo | null>(null);
	const excluir = useExcluirArquivo();

	return (
		<section className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-4 md:p-5">
			{arquivos.length === 0 && envios.length === 0 && (
				<p className="py-6 text-center text-sm text-suave">
					{docs
						? "Nenhum documento ainda."
						: "Nenhum arquivo ainda. O material bruto fica na pasta do Drive: cole o link aqui."}
				</p>
			)}
			<ul className="grid gap-2 sm:grid-cols-2">
				{arquivos.map((a) => (
					<li key={a.id} className="group flex items-center gap-3 rounded-xl border border-[#F0EFEC] px-3 py-2.5">
						<button type="button" onClick={() => abrir(a)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
							<span className="flex size-10 flex-none items-center justify-center rounded-lg bg-secondary font-bold text-[10px] text-texto-3">
								{a.origem === "sistema" ? ext(a.nome) : a.origem === "drive" ? "DRIVE" : <Link2 className="size-4" />}
							</span>
							<span className="flex min-w-0 flex-col">
								<span className="truncate font-medium text-sm">{a.nome}</span>
								<span className="truncate text-suave text-xs">
									{[
										a.tamanhoBytes ? tamanhoLegivel(a.tamanhoBytes) : null,
										a.enviadoPor,
										dataCurta(new Date(a.criadoEm)),
									]
										.filter(Boolean)
										.join(" · ")}
								</span>
							</span>
							{a.origem !== "sistema" && <ExternalLink className="size-4 flex-none text-suave" />}
						</button>
						{podeEnviar && (
							<span className="flex flex-none items-center gap-0.5">
								<button
									type="button"
									aria-label={`Editar ${a.nome}`}
									title="Editar"
									onClick={() => setEditando(a)}
									className="rounded-lg p-1.5 text-suave hover:bg-destaque-bg hover:text-destaque"
								>
									<Pencil className="size-4" />
								</button>
								<button
									type="button"
									aria-label={`Excluir ${a.nome}`}
									title="Excluir"
									onClick={() => excluir(a)}
									className="rounded-lg p-1.5 text-suave hover:bg-erro-bg hover:text-erro"
								>
									<Trash2 className="size-4" />
								</button>
							</span>
						)}
					</li>
				))}
				{envios.map((e) => (
					<li key={e.nome} className="flex flex-col gap-2 rounded-xl border border-borda border-dashed px-3 py-2.5">
						<span className="truncate text-sm">{e.nome}</span>
						<span className="h-1.5 overflow-hidden rounded-full bg-secondary">
							<span className="block h-full bg-destaque transition-all" style={{ width: `${e.pct}%` }} />
						</span>
					</li>
				))}
			</ul>
			{podeEnviar && (
				<div className="flex flex-wrap gap-2">
					<Button variant={docs ? "outline" : "default"} onClick={() => ref.current?.click()}>
						<Upload className="size-4" />
						{docs ? "Anexar documento · PDF, DOCX, XLSX, PPTX" : "+ Enviar arquivos"}
					</Button>
					{!docs && (
						<Button variant="outline" onClick={() => setLink(true)}>
							<Link2 className="size-4" />
							Colar link do Drive
						</Button>
					)}
					<input
						ref={ref}
						type="file"
						multiple
						accept={docs ? ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" : undefined}
						className="hidden"
						onChange={(e) => {
							void enviar(e.target.files);
							e.target.value = "";
						}}
					/>
				</div>
			)}
			{!docs && (
				<p className="text-suave text-xs">Até 2 GB por arquivo. Acima disso, use a pasta do projeto no Drive.</p>
			)}
			{link && <DialogoLink projetoId={projetoId} fechar={() => setLink(false)} />}
			{editando && <DialogoArquivo arquivo={editando} fechar={() => setEditando(null)} />}
		</section>
	);
}

function DialogoLink({ projetoId, fechar }: { projetoId: string; fechar: () => void }) {
	const uid = useId();
	const router = useRouter();
	const [d, setD] = useState({ nome: "", url: "" });
	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent>
				<form
					className="flex flex-col gap-4"
					onSubmit={async (e) => {
						e.preventDefault();
						const r = await acoes.adicionarLink(projetoId, d);
						if (!r.ok) return void toast.error(r.erro);
						toast("Link adicionado");
						fechar();
						router.refresh();
					}}
				>
					<DialogTitle>Colar link do Drive</DialogTitle>
					<DialogDescription>
						Material bruto e arquivos grandes ficam no Drive. Aqui guardamos só o link.
					</DialogDescription>
					<Campo rotulo="Link" htmlFor={`${uid}u`}>
						<Input
							id={`${uid}u`}
							required
							autoFocus
							placeholder="https://drive.google.com/…"
							value={d.url}
							onChange={(e) => setD({ ...d, url: e.target.value })}
						/>
					</Campo>
					<Campo rotulo="Nome" htmlFor={`${uid}n`}>
						<Input
							id={`${uid}n`}
							placeholder="Ex.: Material bruto da gravação"
							value={d.nome}
							onChange={(e) => setD({ ...d, nome: e.target.value })}
						/>
					</Campo>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						<Button type="submit">Adicionar link</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
