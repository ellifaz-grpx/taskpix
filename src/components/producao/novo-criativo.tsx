"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/pautas/acoes";
import { Button } from "@/components/ui/button";
import { Campo, Select } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { type FormatoCriativo, nomeDoCriativo, ROTULO_TIPO, TIPOS_CRIATIVO } from "@/lib/fluxo";
import { cn } from "@/lib/utils";

export type PautaOpcao = { id: string; titulo: string; projeto: string; cliente: string };

/** "+ Novo criativo": nome montado com Tipo + Tema (docs/01-dominio.md). */
export function NovoCriativoModal({
	aberto,
	fechar,
	pautaFixa,
	pautas = [],
	pessoas,
	editorias,
}: {
	aberto: boolean;
	fechar: () => void;
	pautaFixa?: string;
	pautas?: PautaOpcao[];
	pessoas: { id: string; nome: string }[];
	editorias: string[];
}) {
	const uid = useId();
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [erro, setErro] = useState<string | null>(null);
	const [d, setD] = useState({
		pautaId: pautaFixa ?? "",
		tipo: "reels" as FormatoCriativo,
		tema: "",
		responsavelId: "",
		prazo: "",
		editoria: "",
		objetivo: "",
	});
	const muda = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));

	/**
	 * Na tela da pauta, criar não abre o criativo: a lista já mostra o novo e dá para seguir adicionando.
	 * "Criar e adicionar outro" mantém a janela aberta com os mesmos campos, só limpando o tema.
	 */
	function salvar(e: React.FormEvent, outro = false) {
		e.preventDefault();
		setErro(null);
		if (!d.pautaId) return setErro("Escolha a pauta.");
		iniciar(async () => {
			const { pautaId, ...dados } = d;
			const r = await acoes.criarCriativo(pautaId, { ...dados, responsavelId: dados.responsavelId || null });
			if (!r.ok) return setErro(r.erro);
			const abrir = `/criativos/${r.dados.id}`;
			if (!pautaFixa) {
				toast(`${r.dados.nome} criado`);
				fechar();
				return router.push(abrir);
			}
			toast(`${r.dados.nome} criado`, { action: { label: "Abrir", onClick: () => router.push(abrir) } });
			router.refresh();
			if (outro) {
				muda("tema", "");
				document.getElementById(`${uid}-t`)?.focus();
			} else fechar();
		});
	}

	return (
		<Dialog open={aberto} onOpenChange={(o) => !o && fechar()}>
			<DialogContent className="max-w-xl">
				<form onSubmit={salvar} className="flex flex-col gap-4">
					<DialogTitle>Novo criativo</DialogTitle>
					<DialogDescription>
						O nome é o formato mais o tema: <strong>{nomeDoCriativo(d.tipo, d.tema || "…")}</strong>
					</DialogDescription>
					{erro && (
						<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
							{erro}
						</p>
					)}
					{!pautaFixa && (
						<Campo rotulo="Pauta" htmlFor={`${uid}-p`}>
							<Select id={`${uid}-p`} value={d.pautaId} onChange={(e) => muda("pautaId", e.target.value)} required>
								<option value="">Escolha a pauta</option>
								{pautas.map((p) => (
									<option key={p.id} value={p.id}>
										{p.titulo} · {p.cliente}
									</option>
								))}
							</Select>
						</Campo>
					)}
					<fieldset className="flex flex-col gap-1.5">
						<legend className="mb-1.5 font-medium text-[13px] text-texto-2">Formato</legend>
						<div className="flex flex-wrap gap-2">
							{TIPOS_CRIATIVO.map((t) => (
								<label
									key={t}
									className={cn(
										"cursor-pointer rounded-full border px-3.5 py-1.5 text-sm has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
										d.tipo === t ? "border-texto bg-texto font-semibold text-white" : "border-input bg-cartao",
									)}
								>
									<input
										type="radio"
										name={`${uid}-tipo`}
										className="sr-only"
										checked={d.tipo === t}
										onChange={() => muda("tipo", t)}
									/>
									{ROTULO_TIPO[t]}
								</label>
							))}
						</div>
					</fieldset>
					<Campo rotulo="Tema" htmlFor={`${uid}-t`} dica="Ex.: Natal, Venda · Fim de ano, Retrospectiva 2026">
						<Input id={`${uid}-t`} value={d.tema} onChange={(e) => muda("tema", e.target.value)} required autoFocus />
					</Campo>
					<div className="grid gap-4 sm:grid-cols-2">
						<Campo rotulo="Responsável" htmlFor={`${uid}-r`} dica="Vazio: quem puxar da bandeja assume.">
							<Select id={`${uid}-r`} value={d.responsavelId} onChange={(e) => muda("responsavelId", e.target.value)}>
								<option value="">Ninguém ainda</option>
								{pessoas.map((p) => (
									<option key={p.id} value={p.id}>
										{p.nome}
									</option>
								))}
							</Select>
						</Campo>
						<Campo rotulo="Prazo" htmlFor={`${uid}-d`}>
							<Input id={`${uid}-d`} type="date" value={d.prazo} onChange={(e) => muda("prazo", e.target.value)} />
						</Campo>
						<Campo rotulo="Editoria" htmlFor={`${uid}-e`}>
							<Select id={`${uid}-e`} value={d.editoria} onChange={(e) => muda("editoria", e.target.value)}>
								<option value="">Escolha depois</option>
								{editorias.map((x) => (
									<option key={x}>{x}</option>
								))}
							</Select>
						</Campo>
						<Campo rotulo="Objetivo da peça" htmlFor={`${uid}-o`}>
							<Input
								id={`${uid}-o`}
								value={d.objetivo}
								onChange={(e) => muda("objetivo", e.target.value)}
								placeholder="Ex.: Relacionamento"
							/>
						</Campo>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						{pautaFixa && (
							<Button
								type="button"
								variant="outline"
								disabled={salvando}
								onClick={(e) => e.currentTarget.form?.reportValidity() && salvar(e, true)}
							>
								Criar e adicionar outro
							</Button>
						)}
						<Button type="submit" disabled={salvando}>
							{salvando ? "Criando…" : "Criar criativo"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
