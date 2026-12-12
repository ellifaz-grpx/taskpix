"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { buscarAgora } from "@/app/(app)/busca/acoes";
import type { ResultadoBusca } from "@/lib/busca";
import { ResultadosBusca } from "./resultados";

/** Busca da barra de cima: resultados enquanto digita, Ctrl K (ou ⌘K) para focar, setas e Enter. */
export function BuscaGeral() {
	const pathname = usePathname();
	const [q, setQ] = useState("");
	const [r, setR] = useState<ResultadoBusca | null>(null);
	const [aberto, setAberto] = useState(false);
	const campo = useRef<HTMLInputElement | null>(null);
	const raiz = useRef<HTMLDivElement | null>(null);
	const pedido = useRef(0);

	useEffect(() => {
		const atalho = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				campo.current?.focus();
				campo.current?.select();
			}
		};
		const fora = (e: MouseEvent) => raiz.current && !raiz.current.contains(e.target as Node) && setAberto(false);
		document.addEventListener("keydown", atalho);
		document.addEventListener("mousedown", fora);
		return () => {
			document.removeEventListener("keydown", atalho);
			document.removeEventListener("mousedown", fora);
		};
	}, []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: fecha ao trocar de tela
	useEffect(() => setAberto(false), [pathname]);

	useEffect(() => {
		const t = q.trim();
		if (t.length < 2) {
			setR(null);
			return;
		}
		const n = ++pedido.current;
		const id = setTimeout(async () => {
			const res = await buscarAgora(t);
			if (n === pedido.current && res.ok) setR(res.dados);
		}, 180);
		return () => clearTimeout(id);
	}, [q]);

	function teclas(e: React.KeyboardEvent<HTMLDivElement>) {
		if (e.key === "Escape") {
			setAberto(false);
			campo.current?.blur();
			return;
		}
		if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
		const links = [...(raiz.current?.querySelectorAll<HTMLAnchorElement>("[data-resultado]") ?? [])];
		if (!links.length) return;
		e.preventDefault();
		const i = links.indexOf(document.activeElement as HTMLAnchorElement);
		const prox = e.key === "ArrowDown" ? (i + 1) % links.length : i <= 0 ? -1 : i - 1;
		if (prox === -1) campo.current?.focus();
		else links[prox]?.focus();
	}

	const mostrar = aberto && q.trim().length >= 2;
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: só repassa as setas para os resultados
		<div ref={raiz} className="relative w-full max-w-[440px]" onKeyDown={teclas}>
			<label htmlFor="buscaGeral" className="sr-only">
				Buscar
			</label>
			<div className="flex h-10 items-center gap-2 rounded-[10px] border border-borda-forte bg-fundo px-3 text-suave focus-within:border-destaque focus-within:bg-cartao">
				<Search className="size-4 flex-none" aria-hidden />
				<input
					id="buscaGeral"
					ref={campo}
					value={q}
					autoComplete="off"
					onChange={(e) => {
						setQ(e.target.value);
						setAberto(true);
					}}
					onFocus={() => setAberto(true)}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							const primeiro = raiz.current?.querySelector<HTMLAnchorElement>("[data-resultado]");
							primeiro?.click();
						}
					}}
					role="combobox"
					aria-autocomplete="list"
					aria-expanded={mostrar}
					aria-controls="resultados-busca"
					placeholder="Buscar cliente, projeto, pauta ou criativo"
					className="min-w-0 flex-1 bg-transparent text-sm text-texto outline-none placeholder:text-suave"
				/>
				{q ? (
					<button type="button" aria-label="Limpar busca" onClick={() => setQ("")} className="text-suave">
						<X className="size-4" />
					</button>
				) : (
					<kbd className="rounded-md border border-borda-forte bg-cartao px-1.5 py-0.5 font-medium font-sans text-[11px]">
						Ctrl K
					</kbd>
				)}
			</div>
			{mostrar && (
				<div
					id="resultados-busca"
					className="absolute top-12 right-0 left-0 z-30 max-h-[70vh] overflow-y-auto rounded-2xl border border-borda bg-cartao p-3 shadow-[0_16px_40px_rgba(28,25,23,0.14)]"
				>
					{!r ? (
						<p className="px-2 py-3 text-sm text-suave">Buscando…</p>
					) : r.total === 0 ? (
						<p className="px-2 py-3 text-sm text-suave">Nada encontrado para “{q.trim()}”.</p>
					) : (
						<>
							<ResultadosBusca r={r} compacto aoEscolher={() => setAberto(false)} />
							<Link
								href={`/busca?q=${encodeURIComponent(q.trim())}`}
								onClick={() => setAberto(false)}
								className="mt-2 block rounded-lg px-2 py-2 text-center font-medium text-[13px] text-destaque hover:bg-fundo"
							>
								Ver todos os resultados
							</Link>
						</>
					)}
				</div>
			)}
		</div>
	);
}
