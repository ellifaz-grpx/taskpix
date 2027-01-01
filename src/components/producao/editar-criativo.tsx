"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/criativos/acoes";
import { BotaoLixeira } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { Campo, Select } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
	ehTarefa,
	type FormatoCriativo,
	motivoParaNaoMudarFormato,
	nomeDoCriativo,
	ROTULO_TIPO,
	type StatusCriativo,
	TIPOS_CRIATIVO,
	type TipoCriativo,
} from "@/lib/fluxo";
import { cn } from "@/lib/utils";

export type CriativoEditavel = {
	id: string;
	nome: string;
	tipo: TipoCriativo;
	status: StatusCriativo;
	tema: string;
	responsavelId: string | null;
	prazo: string | null;
	editoria: string | null;
	objetivo: string | null;
	publicoAlvo: string | null;
};

/** Lápis do criativo: formato e tema (o nome muda junto), responsável, prazo e estratégia. */
export function EditarCriativoModal({
	criativo: c,
	pessoas,
	editorias,
	fechar,
}: {
	criativo: CriativoEditavel;
	pessoas: { id: string; nome: string }[];
	editorias: string[];
	fechar: () => void;
}) {
	const uid = useId();
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [erro, setErro] = useState<string | null>(null);
	const [tipo, setTipo] = useState<TipoCriativo>(c.tipo);
	const mudouFormato = tipo !== c.tipo;
	// Mesmo motivo para qualquer outro formato: testa com um diferente do atual.
	const motivoFormato = motivoParaNaoMudarFormato(c, c.tipo === "reels" ? "post" : "reels");
	const [d, setD] = useState({
		tema: c.tema,
		responsavelId: c.responsavelId ?? "",
		prazo: c.prazo ?? "",
		editoria: c.editoria ?? "",
		objetivo: c.objetivo ?? "",
		publicoAlvo: c.publicoAlvo ?? "",
	});
	const muda = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
	const responsavelInativo = !!c.responsavelId && !pessoas.some((p) => p.id === c.responsavelId);

	function salvar(e: React.FormEvent) {
		e.preventDefault();
		setErro(null);
		iniciar(async () => {
			const r = await acoes.editarCriativo(c.id, {
				...d,
				...(mudouFormato ? { tipo: tipo as FormatoCriativo } : {}),
				responsavelId: d.responsavelId || null,
			});
			if (!r.ok) return setErro(r.erro);
			toast(`${nomeDoCriativo(tipo, d.tema)} salvo`);
			fechar();
			router.refresh();
		});
	}

	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent className="max-w-xl">
				<form onSubmit={salvar} className="flex flex-col gap-4">
					<DialogTitle>Editar criativo</DialogTitle>
					<DialogDescription>
						{ROTULO_TIPO[tipo]} · o nome fica <strong>{nomeDoCriativo(tipo, d.tema || "…")}</strong>
					</DialogDescription>
					{erro && (
						<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
							{erro}
						</p>
					)}
					{!ehTarefa(c.tipo) && (
						<fieldset className="flex flex-col gap-1.5" disabled={!!motivoFormato}>
							<legend className="mb-1.5 font-medium text-[13px] text-texto-2">Formato</legend>
							<div className="flex flex-wrap gap-2">
								{TIPOS_CRIATIVO.map((t) => (
									<label
										key={t}
										className={cn(
											"rounded-full border px-3.5 py-1.5 text-sm has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
											tipo === t ? "border-texto bg-texto font-semibold text-white" : "border-input bg-cartao",
											motivoFormato ? "cursor-not-allowed opacity-60" : "cursor-pointer",
										)}
									>
										<input
											type="radio"
											name={`${uid}-tipo`}
											className="sr-only"
											checked={tipo === t}
											onChange={() => setTipo(t)}
										/>
										{ROTULO_TIPO[t]}
									</label>
								))}
							</div>
							{motivoFormato && <p className="text-[13px] text-texto-3">{motivoFormato}</p>}
							{mudouFormato && (
								<p role="status" className="rounded-lg bg-aviso-bg px-3 py-2 text-[13px] text-aviso">
									O checklist de entrega passa a ser o de {ROTULO_TIPO[tipo]} e o roteiro ganha os rótulos do formato
									novo. Textos, legenda, versões, comentários e etapa continuam.
								</p>
							)}
						</fieldset>
					)}
					<Campo rotulo="Tema" htmlFor={`${uid}-t`}>
						<Input id={`${uid}-t`} value={d.tema} onChange={(e) => muda("tema", e.target.value)} required autoFocus />
					</Campo>
					<div className="grid gap-4 sm:grid-cols-2">
						<Campo rotulo="Responsável" htmlFor={`${uid}-r`}>
							<Select id={`${uid}-r`} value={d.responsavelId} onChange={(e) => muda("responsavelId", e.target.value)}>
								<option value="">Ninguém (bandeja)</option>
								{responsavelInativo && <option value={c.responsavelId ?? ""}>Pessoa desativada</option>}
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
								<option value="">—</option>
								{[...new Set([...editorias, d.editoria].filter(Boolean))].map((x) => (
									<option key={x}>{x}</option>
								))}
							</Select>
						</Campo>
						<Campo rotulo="Objetivo da peça" htmlFor={`${uid}-o`}>
							<Input id={`${uid}-o`} value={d.objetivo} onChange={(e) => muda("objetivo", e.target.value)} />
						</Campo>
					</div>
					<Campo rotulo="Público-alvo" htmlFor={`${uid}-p`}>
						<Input id={`${uid}-p`} value={d.publicoAlvo} onChange={(e) => muda("publicoAlvo", e.target.value)} />
					</Campo>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						<Button type="submit" disabled={salvando}>
							{salvando ? "Salvando…" : "Salvar criativo"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * Lápis + lixeira de um criativo (lista, kanban, pauta e topo do criativo).
 * Para o arraste do kanban não começar ao clicar, os eventos param aqui.
 */
export function AcoesDoCriativo({
	criativo: c,
	pessoas,
	editorias,
	depois,
	grande = false,
	className,
}: {
	criativo: CriativoEditavel;
	pessoas: { id: string; nome: string }[];
	editorias: string[];
	/** Para onde ir depois de excluir (no topo da tela do criativo). */
	depois?: string;
	grande?: boolean;
	className?: string;
}) {
	const [editar, setEditar] = useState(false);
	const parar = (e: React.SyntheticEvent) => e.stopPropagation();
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: só impede que o clique vire arraste no kanban
		<span
			className={cn("relative z-10 flex shrink-0 items-center gap-0.5", grande && "gap-1", className)}
			onPointerDown={parar}
			onKeyDown={parar}
			onClick={parar}
		>
			<button
				type="button"
				aria-label={`Editar ${c.nome}`}
				title="Editar criativo"
				onClick={() => setEditar(true)}
				className={cn(
					"inline-flex items-center rounded-lg text-suave hover:bg-destaque-bg hover:text-destaque",
					grande ? "size-10 justify-center border border-input bg-cartao" : "p-1.5",
				)}
			>
				<Pencil className="size-4" />
			</button>
			<BotaoLixeira
				className={grande ? "size-10 justify-center border border-input bg-cartao" : "p-1.5"}
				rotulo={`Excluir ${c.nome}`}
				titulo={`Excluir ${c.nome}?`}
				descricao="O criativo vai para a lixeira da pauta. Dá para restaurar por 30 dias."
				aviso={`${c.nome} foi para a lixeira.`}
				excluir={() => acoes.excluirCriativo(c.id)}
				restaurar={() => acoes.restaurarCriativo(c.id)}
				depois={depois}
			/>
			{editar && (
				<EditarCriativoModal criativo={c} pessoas={pessoas} editorias={editorias} fechar={() => setEditar(false)} />
			)}
		</span>
	);
}

export const paraEdicao = (c: {
	id: string;
	nome: string;
	tipo: TipoCriativo;
	status: StatusCriativo;
	tema: string;
	responsavel: { id: string } | null;
	prazo: string | null;
	editoria: string | null;
	objetivo: string | null;
	publicoAlvo: string | null;
}): CriativoEditavel => ({
	id: c.id,
	nome: c.nome,
	tipo: c.tipo,
	status: c.status,
	tema: c.tema,
	responsavelId: c.responsavel?.id ?? null,
	prazo: c.prazo,
	editoria: c.editoria,
	objetivo: c.objetivo,
	publicoAlvo: c.publicoAlvo,
});
