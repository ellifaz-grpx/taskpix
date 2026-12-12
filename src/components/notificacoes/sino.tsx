"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/notificacoes/acoes";
import { EVENTOS, type Evento } from "@/lib/eventos";
import { cn } from "@/lib/utils";
import { type ItemNotificacao, LinhaNotificacao } from "./visual";

export const ehParaMim = (n: Pick<ItemNotificacao, "evento">) => EVENTOS[n.evento as Evento]?.paraMim ?? true;

/** Lista com abas "Para mim" e "Tudo" (painel do sininho e página do celular). */
export function ListaComAbas({
	itens,
	aoAbrir,
	className,
}: {
	itens: ItemNotificacao[];
	aoAbrir: (n: ItemNotificacao) => void;
	className?: string;
}) {
	const [aba, setAba] = useState<"mim" | "tudo">("mim");
	const lista = aba === "mim" ? itens.filter(ehParaMim) : itens;
	const naoLidas = (l: ItemNotificacao[]) => l.filter((n) => !n.lidaEm).length;
	return (
		<>
			<div role="tablist" aria-label="Filtro" className="flex gap-0.5 rounded-[10px] bg-secondary p-[3px]">
				{(
					[
						["mim", "Para mim", naoLidas(itens.filter(ehParaMim))],
						["tudo", "Tudo", naoLidas(itens)],
					] as const
				).map(([id, nome, n]) => (
					<button
						key={id}
						type="button"
						role="tab"
						aria-selected={aba === id}
						onClick={() => setAba(id)}
						className={cn(
							"h-[30px] flex-1 rounded-lg text-[13px]",
							aba === id ? "bg-cartao font-semibold shadow-xs" : "text-texto-2",
						)}
					>
						{nome} {n > 0 && <span className="font-normal text-suave">{n}</span>}
					</button>
				))}
			</div>
			<div className={cn("flex flex-col divide-y divide-[#F5F5F4]", className)}>
				{lista.length === 0 ? (
					<p className="px-4 py-8 text-center text-sm text-suave">
						{aba === "mim" ? "Nada para você agora." : "Nenhuma notificação ainda."}
					</p>
				) : (
					lista.map((n) => <LinhaNotificacao key={n.id} n={n} aoAbrir={aoAbrir} />)
				)}
			</div>
		</>
	);
}

/** Sininho da barra de cima com o painel (design/Topo.dc.html). */
export function Sino({ avisos }: { avisos: number }) {
	const router = useRouter();
	const pathname = usePathname();
	const [aberto, setAberto] = useState(false);
	const [itens, setItens] = useState<ItemNotificacao[] | null>(null);
	const raiz = useRef<HTMLDivElement | null>(null);

	// Fecha ao trocar de tela, ao clicar fora ou com Esc.
	// biome-ignore lint/correctness/useExhaustiveDependencies: só reage à troca de tela
	useEffect(() => setAberto(false), [pathname]);
	useEffect(() => {
		if (!aberto) return;
		const fora = (e: MouseEvent) => raiz.current && !raiz.current.contains(e.target as Node) && setAberto(false);
		const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
		document.addEventListener("mousedown", fora);
		document.addEventListener("keydown", esc);
		return () => {
			document.removeEventListener("mousedown", fora);
			document.removeEventListener("keydown", esc);
		};
	}, [aberto]);

	async function abrir() {
		if (aberto) return setAberto(false);
		setAberto(true);
		const r = await acoes.ultimasNotificacoes();
		if (!r.ok) return void toast.error(r.erro);
		setItens(r.dados);
	}

	async function ler(id: string | "todas") {
		setItens(
			(l) => l?.map((n) => (id === "todas" || n.id === id ? { ...n, lidaEm: new Date().toISOString() } : n)) ?? l,
		);
		const r = await acoes.marcarLida(id);
		if (!r.ok) return void toast.error(r.erro);
		router.refresh();
	}

	return (
		<div ref={raiz} className="relative">
			<button
				type="button"
				onClick={abrir}
				aria-expanded={aberto}
				aria-haspopup="dialog"
				aria-label={avisos ? `Notificações, ${avisos} não lidas` : "Notificações, nenhuma não lida"}
				className={cn(
					"relative flex size-10 items-center justify-center rounded-[10px] border text-texto-2",
					aberto ? "border-[#99F6E4] bg-destaque-bg" : "border-transparent hover:bg-secondary",
				)}
			>
				<Bell className="size-[18px]" aria-hidden />
				{avisos > 0 && (
					<span className="-top-1.5 -right-1.5 absolute flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-cartao bg-[#DC2626] px-1 font-bold text-[11px] text-white">
						{avisos > 99 ? "99+" : avisos}
					</span>
				)}
			</button>
			{aberto && (
				<section
					role="dialog"
					aria-label="Notificações"
					className="absolute top-[50px] right-0 z-30 flex w-[400px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-2xl border border-borda bg-cartao shadow-[0_16px_40px_rgba(28,25,23,0.14)]"
				>
					<div className="flex flex-col gap-3 px-4 pt-4 pb-2.5">
						<div className="flex items-center justify-between">
							<h2 className="font-bold text-base">Notificações</h2>
							<button type="button" onClick={() => ler("todas")} className="py-1 font-medium text-[13px] text-destaque">
								Marcar tudo como lido
							</button>
						</div>
						{itens === null && <p className="py-6 text-center text-sm text-suave">Carregando…</p>}
					</div>
					{itens && (
						<div className="px-4">
							<ListaComAbas
								itens={itens}
								aoAbrir={(n) => !n.lidaEm && ler(n.id)}
								className="-mx-4 mt-2.5 max-h-[440px] overflow-y-auto border-[#F5F5F4] border-t"
							/>
						</div>
					)}
					<div className="flex border-borda border-t">
						<Link href="/notificacoes" className="flex-1 py-3 text-center font-medium text-[13px] text-destaque">
							Ver todas
						</Link>
						<Link
							href="/notificacoes/preferencias"
							className="flex-1 border-borda border-l py-3 text-center font-medium text-[13px] text-destaque"
						>
							Preferências
						</Link>
					</div>
				</section>
			)}
		</div>
	);
}
