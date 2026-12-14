"use client";

import { CalendarDays, ChevronLeft, CloudOff, Upload, User } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { useFila, useOnline } from "./fila";

/** Registra o service worker de /campo (guarda as telas e os arquivos do app para abrir sem internet). */
export function RegistrarServiceWorker() {
	useEffect(() => {
		if ("serviceWorker" in navigator)
			void navigator.serviceWorker.register("/sw.js", { scope: "/campo" }).catch(() => {});
	}, []);
	return null;
}

export function AvisoSemInternet() {
	const online = useOnline();
	const { ops } = useFila();
	if (online) return null;
	return (
		<div role="status" className="flex items-center gap-2 bg-texto px-4 py-2 text-[13px] text-white">
			<CloudOff className="size-4 shrink-0" aria-hidden />
			<span>
				Sem internet. Pode continuar:{" "}
				{ops.length ? `${ops.length} ${ops.length === 1 ? "item espera" : "itens esperam"}` : "tudo fica"} na fila e sai
				sozinho quando o sinal voltar.
			</span>
		</div>
	);
}

/** Links comuns (<a>) de propósito: cada tela é uma página inteira, que o service worker guarda para abrir sem internet. */
const ABAS = [
	{ href: "/campo", nome: "Hoje", icone: CalendarDays },
	{ href: "/campo/envios", nome: "Envios", icone: Upload },
	{ href: "/campo/perfil", nome: "Perfil", icone: User },
];

export function AbasDeCampo() {
	const caminho = usePathname();
	const { ops } = useFila();
	// Roteiro e envio têm o botão principal embaixo, no lugar das abas (design/Captacao-Roteiro).
	if (/^\/campo\/[0-9a-f-]{36}/i.test(caminho)) return null;
	const ativa = caminho.startsWith("/campo/envios")
		? "/campo/envios"
		: caminho.startsWith("/campo/perfil")
			? "/campo/perfil"
			: "/campo";
	return (
		<nav
			aria-label="Captação"
			className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl border-borda border-t bg-cartao pb-[env(safe-area-inset-bottom)]"
		>
			<ul className="grid h-16 grid-cols-3">
				{ABAS.map(({ href, nome, icone: Icone }) => (
					<li key={href}>
						<a
							href={href}
							aria-current={ativa === href ? "page" : undefined}
							className={cn(
								"relative flex h-full flex-col items-center justify-center gap-1 font-medium text-[11px]",
								ativa === href ? "text-destaque" : "text-texto-3",
							)}
						>
							<Icone className="size-[22px]" strokeWidth={1.8} aria-hidden />
							{nome}
							{href === "/campo/envios" && ops.length > 0 && (
								<span className="absolute top-2 left-[calc(50%+6px)] min-w-[18px] rounded-full bg-destaque px-1 text-center font-semibold text-[10px] text-white leading-[18px]">
									{ops.length}
								</span>
							)}
						</a>
					</li>
				))}
			</ul>
		</nav>
	);
}

/** Topo das telas internas: voltar, título e linha de apoio (design/Captacao-Roteiro). */
export function TopoDeCampo({
	titulo,
	apoio,
	voltar,
	children,
}: {
	titulo: string;
	apoio: string;
	voltar: string;
	children?: React.ReactNode;
}) {
	return (
		<header className="sticky top-0 z-10 border-borda border-b bg-cartao">
			<div className="flex items-start gap-1 py-2.5 pr-4 pl-1">
				<a href={voltar} aria-label="Voltar" className="flex size-10 shrink-0 items-center justify-center">
					<ChevronLeft className="size-[22px]" strokeWidth={2.2} aria-hidden />
				</a>
				<div className="min-w-0 pt-1">
					<h1 className="truncate font-bold text-lg leading-tight">{titulo}</h1>
					<p className="truncate text-[13px] text-texto-3">{apoio}</p>
				</div>
			</div>
			{children}
		</header>
	);
}
