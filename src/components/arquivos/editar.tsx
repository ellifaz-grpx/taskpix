"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/arquivos/acoes";
import { avisarComDesfazer } from "@/components/estados/confirmar-exclusao";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export type ArquivoEditavel = { id: string; nome: string; origem: "sistema" | "drive" | "link"; url: string | null };

/** Lápis de um arquivo ou link: troca o nome (e o endereço, se for link). */
export function DialogoArquivo({ arquivo, fechar }: { arquivo: ArquivoEditavel; fechar: () => void }) {
	const uid = useId();
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [erro, setErro] = useState<string | null>(null);
	const ehLink = arquivo.origem !== "sistema";
	const [d, setD] = useState({ nome: arquivo.nome, url: arquivo.url ?? "" });

	function salvar(e: React.FormEvent) {
		e.preventDefault();
		setErro(null);
		iniciar(async () => {
			const r = await acoes.editarArquivo(arquivo.id, ehLink ? d : { nome: d.nome });
			if (!r.ok) return setErro(r.erro);
			toast(ehLink ? "Link salvo" : "Arquivo renomeado");
			fechar();
			router.refresh();
		});
	}

	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent>
				<form onSubmit={salvar} className="flex flex-col gap-4">
					<DialogTitle>{ehLink ? "Editar link" : "Renomear arquivo"}</DialogTitle>
					<DialogDescription>
						{ehLink ? "Nome e endereço do link." : "O arquivo continua o mesmo; muda só o nome na lista."}
					</DialogDescription>
					{erro && (
						<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
							{erro}
						</p>
					)}
					<Campo rotulo="Nome" htmlFor={`${uid}n`}>
						<Input
							id={`${uid}n`}
							required
							autoFocus
							value={d.nome}
							onChange={(e) => setD((x) => ({ ...x, nome: e.target.value }))}
						/>
					</Campo>
					{ehLink && (
						<Campo rotulo="Link" htmlFor={`${uid}u`}>
							<Input
								id={`${uid}u`}
								required
								value={d.url}
								onChange={(e) => setD((x) => ({ ...x, url: e.target.value }))}
								placeholder="https://"
							/>
						</Campo>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						<Button type="submit" disabled={salvando}>
							{salvando ? "Salvando…" : "Salvar"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** Exclui um arquivo ou link (sai da lista) com "Desfazer". */
export function useExcluirArquivo() {
	const router = useRouter();
	return async (a: { id: string; nome: string }) => {
		const r = await acoes.excluirArquivo(a.id);
		if (!r.ok) return void toast.error(r.erro);
		router.refresh();
		avisarComDesfazer(`"${a.nome}" excluído`, async () => {
			const d = await acoes.restaurarArquivo(a.id);
			if (!d.ok) return void toast.error(d.erro);
			router.refresh();
		});
	};
}
