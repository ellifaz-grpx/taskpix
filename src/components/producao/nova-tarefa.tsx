"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoesPauta from "@/app/(app)/pautas/acoes";
import * as acoesProjeto from "@/app/(app)/projetos/acoes";
import { Button } from "@/components/ui/button";
import { Campo, Select } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * "+ Nova tarefa" no projeto ou na pauta. A tarefa tem a mesma tela do criativo (briefing, textos, imagens,
 * comentários, horas, portal); muda só o fluxo. No projeto, ela entra em "Tarefas do projeto".
 */
export function NovaTarefaModal({
	fechar,
	destino,
	pessoas,
}: {
	fechar: () => void;
	destino: { pautaId: string } | { projetoId: string };
	pessoas: { id: string; nome: string }[];
}) {
	const uid = useId();
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [erro, setErro] = useState<string | null>(null);
	const [d, setD] = useState({ tema: "", responsavelId: "", prazo: "" });

	function salvar(e: React.FormEvent, outra = false) {
		e.preventDefault();
		setErro(null);
		iniciar(async () => {
			const dados = { tema: d.tema, responsavelId: d.responsavelId || null, prazo: d.prazo };
			const r =
				"pautaId" in destino
					? await acoesPauta.criarCriativo(destino.pautaId, { ...dados, tipo: "tarefa" })
					: await acoesProjeto.criarTarefa(destino.projetoId, dados);
			if (!r.ok) return setErro(r.erro);
			const abrir = `/criativos/${r.dados.id}`;
			toast(`Tarefa "${r.dados.nome}" criada`, { action: { label: "Abrir", onClick: () => router.push(abrir) } });
			router.refresh();
			if (outra) {
				setD((x) => ({ ...x, tema: "" }));
				document.getElementById(`${uid}-t`)?.focus();
			} else fechar();
		});
	}

	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent className="max-w-lg">
				<form onSubmit={salvar} className="flex flex-col gap-4">
					<DialogTitle>Nova tarefa</DialogTitle>
					<DialogDescription>
						Tem a mesma tela do criativo: briefing, textos, imagens, comentários, horas e envio ao cliente.
					</DialogDescription>
					{erro && (
						<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
							{erro}
						</p>
					)}
					<Campo rotulo="Título" htmlFor={`${uid}-t`} dica="Ex.: Manual da marca, Página Sobre, Logo">
						<Input
							id={`${uid}-t`}
							value={d.tema}
							onChange={(e) => setD((x) => ({ ...x, tema: e.target.value }))}
							required
							autoFocus
						/>
					</Campo>
					<div className="grid gap-4 sm:grid-cols-2">
						<Campo rotulo="Responsável" htmlFor={`${uid}-r`}>
							<Select
								id={`${uid}-r`}
								value={d.responsavelId}
								onChange={(e) => setD((x) => ({ ...x, responsavelId: e.target.value }))}
							>
								<option value="">Ninguém ainda</option>
								{pessoas.map((p) => (
									<option key={p.id} value={p.id}>
										{p.nome}
									</option>
								))}
							</Select>
						</Campo>
						<Campo rotulo="Prazo" htmlFor={`${uid}-d`}>
							<Input
								id={`${uid}-d`}
								type="date"
								value={d.prazo}
								onChange={(e) => setD((x) => ({ ...x, prazo: e.target.value }))}
							/>
						</Campo>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						<Button
							type="button"
							variant="outline"
							disabled={salvando}
							onClick={(e) => e.currentTarget.form?.reportValidity() && salvar(e, true)}
						>
							Criar e adicionar outra
						</Button>
						<Button type="submit" disabled={salvando}>
							{salvando ? "Criando…" : "Criar tarefa"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
