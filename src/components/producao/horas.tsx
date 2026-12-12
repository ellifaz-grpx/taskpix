"use client";

import { Pause, Play, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/criativos/acoes";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/campos";
import { Input } from "@/components/ui/input";
import { rotuloDoStatus, type StatusCriativo } from "@/lib/fluxo";
import { dataCurta, deIso, isoDoDia } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type RegistroTela = {
	id: string;
	minutos: number;
	passo: string;
	dia: string;
	membroId: string;
	pessoa: string;
	criativo?: string;
};

export const duracao = (min: number) => {
	const h = Math.floor(min / 60);
	const m = min % 60;
	return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
};

const relogio = (s: number) =>
	`${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/**
 * "Iniciar 00:00": conta o tempo no aparelho (sobrevive a recarregar a página) e,
 * ao parar, registra os minutos no passo atual do criativo.
 */
export function Cronometro({
	criativoId,
	className,
	desativado,
}: {
	criativoId: string;
	className?: string;
	desativado?: boolean;
}) {
	const router = useRouter();
	const chave = `cronometro:${criativoId}`;
	const [inicio, setInicio] = useState<number | null>(null);
	const [agora, setAgora] = useState(Date.now());
	const [salvando, iniciar] = useTransition();

	useEffect(() => {
		const v = Number(localStorage.getItem(chave));
		if (v) setInicio(v);
	}, [chave]);
	useEffect(() => {
		if (!inicio) return;
		const t = setInterval(() => setAgora(Date.now()), 1000);
		return () => clearInterval(t);
	}, [inicio]);

	const segundos = inicio ? Math.max(0, Math.floor((agora - inicio) / 1000)) : 0;

	function alternar() {
		if (!inicio) {
			const t = Date.now();
			localStorage.setItem(chave, String(t));
			setInicio(t);
			setAgora(t);
			return;
		}
		const minutos = Math.max(1, Math.round(segundos / 60));
		iniciar(async () => {
			const r = await acoes.registrarHoras(criativoId, { minutos: Math.min(minutos, 16 * 60) });
			if (!r.ok) return void toast.error(r.erro);
			localStorage.removeItem(chave);
			setInicio(null);
			toast(`${duracao(minutos)} registrados`);
			router.refresh();
		});
	}

	return (
		<Button
			variant="outline"
			onClick={alternar}
			disabled={salvando || (desativado && !inicio)}
			className={cn("h-11 gap-2", className)}
		>
			{inicio ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
			<span className="tabular-nums">{inicio ? `Parar ${relogio(segundos)}` : "Iniciar 00:00"}</span>
		</Button>
	);
}

/** Aba Horas: lista e registro manual. */
export function AbaHoras({
	registros,
	criativos,
	euId,
	podeModerar,
}: {
	registros: RegistroTela[];
	criativos: { id: string; nome: string; status: StatusCriativo }[];
	euId: string;
	podeModerar: boolean;
}) {
	const uid = useId();
	const router = useRouter();
	const [criativoId, setCriativoId] = useState(criativos[0]?.id ?? "");
	const [horas, setHoras] = useState("");
	const [dia, setDia] = useState(isoDoDia(new Date()));
	const [salvando, iniciar] = useTransition();
	const total = registros.reduce((s, r) => s + r.minutos, 0);

	function registrar(e: React.FormEvent) {
		e.preventDefault();
		const [h, m] = horas.includes(":") ? horas.split(":") : [horas.replace(",", "."), "0"];
		const minutos = Math.round(Number(h) * 60 + Number(m || 0));
		if (!Number.isFinite(minutos) || minutos < 1) return void toast.error("Escreva as horas, ex.: 1:30 ou 1,5");
		iniciar(async () => {
			const r = await acoes.registrarHoras(criativoId, { minutos, dia });
			if (!r.ok) return void toast.error(r.erro);
			setHoras("");
			toast(`${duracao(minutos)} registrados`);
			router.refresh();
		});
	}

	function apagar(id: string) {
		iniciar(async () => {
			const r = await acoes.excluirHoras(id);
			if (!r.ok) return void toast.error(r.erro);
			router.refresh();
		});
	}

	return (
		<div className="flex flex-col gap-5">
			{criativos.length > 0 && (
				<form onSubmit={registrar} className="flex flex-wrap items-end gap-3 rounded-xl bg-[#FAFAF9] p-4">
					{criativos.length > 1 && (
						<label
							htmlFor={`${uid}-c`}
							className="flex min-w-48 flex-1 flex-col gap-1.5 font-medium text-[13px] text-texto-2"
						>
							Criativo
							<Select
								id={`${uid}-c`}
								value={criativoId}
								onChange={(e) => setCriativoId(e.target.value)}
								className="h-10"
							>
								{criativos.map((c) => (
									<option key={c.id} value={c.id}>
										{c.nome} · {rotuloDoStatus(c.status)}
									</option>
								))}
							</Select>
						</label>
					)}
					<label htmlFor={`${uid}-h`} className="flex w-28 flex-col gap-1.5 font-medium text-[13px] text-texto-2">
						Horas
						<Input
							id={`${uid}-h`}
							value={horas}
							onChange={(e) => setHoras(e.target.value)}
							placeholder="1:30"
							className="h-10"
						/>
					</label>
					<label htmlFor={`${uid}-d`} className="flex w-40 flex-col gap-1.5 font-medium text-[13px] text-texto-2">
						Dia
						<Input id={`${uid}-d`} type="date" value={dia} onChange={(e) => setDia(e.target.value)} className="h-10" />
					</label>
					<Button type="submit" disabled={salvando} className="h-10">
						Registrar
					</Button>
					<p className="w-full text-suave text-xs">As horas entram no passo em que o criativo está agora.</p>
				</form>
			)}
			<div className="flex items-baseline justify-between">
				<h3 className="font-semibold text-sm">Registros</h3>
				<span className="text-sm text-texto-2">
					Total <strong className="tabular-nums">{duracao(total)}</strong>
				</span>
			</div>
			{registros.length === 0 ? (
				<p className="text-sm text-suave">Nenhuma hora registrada ainda. Use “Iniciar” no criativo ou registre aqui.</p>
			) : (
				<ul className="flex flex-col">
					{registros.map((r) => (
						<li key={r.id} className="flex items-center gap-3 border-borda border-b py-2.5 text-sm last:border-0">
							<span className="w-16 shrink-0 text-suave text-xs tabular-nums">{dataCurta(deIso(r.dia))}</span>
							<span className="min-w-0 flex-1 truncate text-texto-2">
								<strong className="font-semibold text-texto">{r.pessoa}</strong> ·{" "}
								{rotuloDoStatus(r.passo as StatusCriativo)}
								{r.criativo && <span className="text-suave"> · {r.criativo}</span>}
							</span>
							<span className="font-semibold tabular-nums">{duracao(r.minutos)}</span>
							{(r.membroId === euId || podeModerar) && (
								<button
									type="button"
									onClick={() => apagar(r.id)}
									aria-label="Apagar registro"
									className="rounded-md p-1 text-suave hover:bg-erro-bg hover:text-erro"
								>
									<Trash2 className="size-3.5" />
								</button>
							)}
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
