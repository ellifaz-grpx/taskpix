"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/campos";
import * as acoes from "../acoes";

type Briefing = { objetivo?: string; publico?: string; entregaveis?: string; aprendizados?: string };

const CAMPOS: { id: keyof Briefing; nome: string; vazio: string }[] = [
	{
		id: "objetivo",
		nome: "Objetivo",
		vazio: "Objetivo principal do projeto, ex.: captar matrículas para o 1º semestre",
	},
	{ id: "publico", nome: "Público", vazio: "Quem queremos alcançar" },
	{ id: "entregaveis", nome: "Entregáveis", vazio: "Reels, posts, campanhas de mídia, landing page…" },
	{ id: "aprendizados", nome: "Aprendizados anteriores", vazio: "O que funcionou nas campanhas passadas" },
];

export function AbaBriefing({
	projetoId,
	briefing,
	podeEditar,
}: {
	projetoId: string;
	briefing: Briefing;
	podeEditar: boolean;
}) {
	const uid = useId();
	const router = useRouter();
	const [editando, setEditando] = useState(false);
	const [d, setD] = useState<Briefing>(briefing);
	const [salvando, iniciar] = useTransition();

	if (editando) {
		return (
			<form
				className="flex flex-col gap-4 rounded-2xl border border-borda bg-cartao p-5"
				onSubmit={(e) => {
					e.preventDefault();
					iniciar(async () => {
						const r = await acoes.salvarBriefing(projetoId, d as Record<string, string>);
						if (!r.ok) return void toast.error(r.erro);
						toast("Briefing salvo");
						setEditando(false);
						router.refresh();
					});
				}}
			>
				{CAMPOS.map((c) => (
					<div key={c.id} className="flex flex-col gap-1.5">
						<label htmlFor={`${uid}${c.id}`} className="font-semibold text-sm">
							{c.nome}
						</label>
						<Textarea
							id={`${uid}${c.id}`}
							placeholder={c.vazio}
							value={d[c.id] ?? ""}
							onChange={(e) => setD((x) => ({ ...x, [c.id]: e.target.value }))}
						/>
					</div>
				))}
				<div className="flex gap-2">
					<Button type="submit" disabled={salvando}>
						{salvando ? "Salvando…" : "Salvar briefing"}
					</Button>
					<Button
						type="button"
						variant="outline"
						onClick={() => {
							setD(briefing);
							setEditando(false);
						}}
					>
						Cancelar
					</Button>
				</div>
			</form>
		);
	}

	return (
		<section className="flex flex-col gap-5 rounded-2xl border border-borda bg-cartao p-5">
			{CAMPOS.map((c) => (
				<div key={c.id} className="flex flex-col gap-1">
					<h2 className="font-semibold text-sm">{c.nome}</h2>
					<p
						className={
							briefing[c.id] ? "whitespace-pre-line text-sm text-texto-2 leading-relaxed" : "text-sm text-suave"
						}
					>
						{briefing[c.id] || `[${c.vazio}]`}
					</p>
				</div>
			))}
			{podeEditar && (
				<Button variant="outline" className="self-start" onClick={() => setEditando(true)}>
					Editar briefing
				</Button>
			)}
		</section>
	);
}
