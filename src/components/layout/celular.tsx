"use client";

import { Bell, ChevronLeft, Ellipsis, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { ABAS_CELULAR, estaAtivo, ITENS_MAIS } from "./navegacao";

/** Topo do celular (design/MTopo.dc.html). */
export function TopoCelular({
	titulo = "Girapix",
	voltar,
	avisos = 0,
}: {
	titulo?: string;
	voltar?: string;
	avisos?: number;
}) {
	return (
		<header
			className={cn(
				"sticky top-0 z-20 flex h-14 items-center gap-2 border-borda border-b bg-cartao pr-3 lg:hidden",
				voltar ? "pl-1" : "pl-4",
			)}
		>
			{voltar ? (
				<Link href={voltar} aria-label="Voltar" className="flex size-10 items-center justify-center">
					<ChevronLeft className="size-[22px]" strokeWidth={2.2} aria-hidden />
				</Link>
			) : (
				<span
					aria-hidden
					className="flex size-7 items-center justify-center rounded-lg bg-destaque font-bold text-[13px] text-white"
				>
					G
				</span>
			)}
			<span className="flex-1 truncate font-bold text-[17px]">{titulo}</span>
			<Link href="/busca" aria-label="Buscar" className="flex size-10 items-center justify-center text-texto-2">
				<Search className="size-5" aria-hidden />
			</Link>
			<Link
				href="/notificacoes"
				aria-label={avisos ? `Notificações, ${avisos} não lidas` : "Notificações, nenhuma não lida"}
				className="relative flex size-10 items-center justify-center text-texto-2"
			>
				<Bell className="size-5" aria-hidden />
				{avisos > 0 && (
					<span className="absolute top-1.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-erro px-1 font-semibold text-[10px] text-white">
						{avisos > 9 ? "9+" : avisos}
					</span>
				)}
			</Link>
		</header>
	);
}

/** Abas embaixo no celular (design/MTabs.dc.html). */
export function AbasCelular() {
	const pathname = usePathname();
	const maisAtivo = pathname === "/mais" || ITENS_MAIS.some((i) => estaAtivo(i.href, pathname));
	const abas = [...ABAS_CELULAR, { id: "mais", nome: "Mais", href: "/mais", icone: Ellipsis }];
	return (
		<nav
			aria-label="Navegação"
			className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-borda border-t bg-cartao px-1.5 pt-2 pb-[max(env(safe-area-inset-bottom),12px)] lg:hidden"
		>
			{abas.map((aba) => {
				const ativo = aba.id === "mais" ? maisAtivo : estaAtivo(aba.href, pathname);
				const Icone = aba.icone;
				return (
					<Link
						key={aba.id}
						href={aba.href}
						aria-current={ativo ? "page" : undefined}
						className={cn(
							"flex flex-col items-center gap-1 px-0.5 py-1.5 font-semibold text-[11px]",
							ativo ? "text-destaque" : "text-suave",
						)}
					>
						<Icone className="size-[22px]" strokeWidth={1.9} aria-hidden />
						{aba.nome}
					</Link>
				);
			})}
		</nav>
	);
}
