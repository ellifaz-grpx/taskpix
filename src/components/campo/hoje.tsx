"use client";

import { CalendarX2, ListChecks, MapPin, User } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { guardarParaSemInternet, lerMarcas, useFila } from "./fila";

type Item = {
	id: string;
	nome: string;
	cliente: string;
	formato: string;
	quando: string;
	ehHoje: boolean;
	local: string | null;
	contato: string | null;
	cenas: number;
	gravadas: number;
	marcadas: boolean[];
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function TelaHoje({
	nome,
	data,
	hoje,
	amanha,
	itens,
	geradoEm,
}: {
	nome: string;
	data: string;
	hoje: number;
	amanha: number;
	itens: Item[];
	geradoEm: number;
}) {
	const { ops } = useFila();
	const [gravadasLocais, setGravadasLocais] = useState<Record<string, number>>({});
	const [concluidasLocais, setConcluidasLocais] = useState<Set<string>>(new Set());

	useEffect(() => {
		guardarParaSemInternet([
			"/campo",
			"/campo/envios",
			...itens.flatMap((i) => [`/campo/${i.id}`, `/campo/${i.id}/enviar`]),
		]);
		const g: Record<string, number> = {};
		const c = new Set<string>();
		for (const i of itens) {
			const m = lerMarcas(i.id);
			g[i.id] = i.marcadas.filter((v, k) => {
				const local = m.cenas?.[k];
				return local && local.em > geradoEm ? local.gravado : v;
			}).length;
			if (m.concluidoEm && m.concluidoEm > geradoEm) c.add(i.id);
		}
		setGravadasLocais(g);
		setConcluidasLocais(c);
	}, [itens, geradoEm]);

	const resumo = [
		hoje ? plural(hoje, "captação hoje", "captações hoje") : "Nenhuma captação hoje",
		amanha ? `${amanha} amanhã` : null,
	]
		.filter(Boolean)
		.join(" · ");

	return (
		<>
			<header className="border-borda border-b bg-cartao px-5 pt-5 pb-4">
				<p className="text-[13px] text-texto-3">{data}</p>
				<h1 className="mt-0.5 font-bold text-2xl tracking-tight">Olá, {nome}</h1>
				<p className="mt-1 text-sm text-texto-2">{resumo}</p>
			</header>
			<main className="flex flex-col gap-3 p-4">
				{itens.length === 0 && (
					<div className="mt-6 flex flex-col items-center gap-2 rounded-2xl border border-borda bg-cartao px-6 py-10 text-center">
						<CalendarX2 className="size-8 text-texto-3" strokeWidth={1.6} aria-hidden />
						<p className="font-semibold">Nenhuma captação com você</p>
						<p className="text-sm text-texto-3">
							Quando um criativo chegar em Captação com você como responsável, ele aparece aqui com horário, local e
							roteiro.
						</p>
					</div>
				)}
				{itens.map((c) => {
					const gravadas = gravadasLocais[c.id] ?? c.gravadas;
					const concluida =
						concluidasLocais.has(c.id) || ops.some((o) => o.criativoId === c.id && o.tipo === "concluir");
					const mapa = c.local
						? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.local)}`
						: null;
					return (
						<article key={c.id} className="rounded-2xl border border-borda bg-cartao p-4" data-captacao={c.id}>
							<div className="flex items-center justify-between gap-2">
								<p className={c.ehHoje ? "font-semibold text-sm" : "font-semibold text-sm text-texto-2"}>{c.quando}</p>
								<span className="rounded-md bg-fundo px-2 py-0.5 text-texto-2 text-xs">{c.formato}</span>
							</div>
							<h2 className="mt-2 font-semibold text-lg leading-snug">{c.nome}</h2>
							<p className="text-sm text-texto-3">{c.cliente}</p>
							<ul className="mt-2.5 flex flex-col gap-1.5 text-[13px] text-texto-2">
								<li className="flex gap-2">
									<MapPin className="mt-0.5 size-4 shrink-0 text-texto-3" aria-hidden />
									{c.local ?? <span className="text-texto-3">Local não informado</span>}
								</li>
								<li className="flex gap-2">
									<User className="mt-0.5 size-4 shrink-0 text-texto-3" aria-hidden />
									{c.contato ?? <span className="text-texto-3">Contato não informado</span>}
								</li>
								<li className="flex gap-2">
									<ListChecks className="mt-0.5 size-4 shrink-0 text-texto-3" aria-hidden />
									{c.cenas
										? `${gravadas} de ${plural(c.cenas, "cena gravada", "cenas gravadas")}`
										: "Sem roteiro de cenas"}
								</li>
							</ul>
							{concluida ? (
								<p className="mt-3 rounded-lg bg-destaque-bg px-3 py-2 text-destaque-escuro text-sm">
									Captação concluída{ops.some((o) => o.criativoId === c.id) ? " · aguardando internet para enviar" : ""}
								</p>
							) : (
								<div className="mt-3.5 grid grid-cols-2 gap-2">
									{mapa ? (
										<Button variant="outline" size="lg" asChild>
											<a href={mapa} target="_blank" rel="noreferrer">
												Abrir mapa
											</a>
										</Button>
									) : (
										<Button variant="outline" size="lg" disabled type="button">
											Abrir mapa
										</Button>
									)}
									<Button size="lg" asChild>
										<a href={`/campo/${c.id}`}>{gravadas > 0 ? "Continuar" : "Começar"}</a>
									</Button>
								</div>
							)}
						</article>
					);
				})}
			</main>
		</>
	);
}
