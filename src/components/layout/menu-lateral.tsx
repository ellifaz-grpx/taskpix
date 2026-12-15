"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sair } from "@/app/(app)/acoes";
import { cn } from "@/lib/utils";
import { estaAtivo, ITEM_LIXEIRA, type ItemMenu, iniciais, MENU_CONFIGURAR, MENU_PRINCIPAL } from "./navegacao";

export function MenuLateral({
	nome,
	subtitulo,
	lixeira = false,
}: {
	nome: string;
	subtitulo: string;
	lixeira?: boolean;
}) {
	const pathname = usePathname();
	return (
		<nav
			aria-label="Menu principal"
			className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col gap-1 border-borda border-r bg-cartao px-3.5 py-5 lg:flex"
		>
			<Link href="/" className="flex items-center gap-2.5 px-2 pt-1 pb-[18px]">
				<Marca />
				<span className="font-bold text-[17px] tracking-tight">Girapix</span>
			</Link>
			{MENU_PRINCIPAL.map((item) => (
				<ItemLink key={item.id} item={item} ativo={estaAtivo(item.href, pathname)} />
			))}
			<span className="px-2.5 pt-[18px] pb-1.5 font-semibold text-[11px] text-suave uppercase tracking-[0.06em]">
				Configurar
			</span>
			{(lixeira ? [...MENU_CONFIGURAR, ITEM_LIXEIRA] : MENU_CONFIGURAR).map((item) => (
				<ItemLink key={item.id} item={item} ativo={estaAtivo(item.href, pathname)} />
			))}
			<span className="min-h-6 flex-1" />
			<div className="flex items-center gap-2.5 rounded-xl bg-[#FAFAF9] p-2.5">
				<Avatar nome={nome} />
				<span className="flex min-w-0 flex-1 flex-col">
					<span className="truncate font-semibold text-[13px]">{nome}</span>
					<span className="truncate text-suave text-xs">{subtitulo}</span>
				</span>
				<form action={sair}>
					<button
						type="submit"
						aria-label="Sair"
						title="Sair"
						className="flex size-8 items-center justify-center rounded-lg text-suave hover:bg-secondary"
					>
						<LogOut className="size-4" aria-hidden />
					</button>
				</form>
			</div>
		</nav>
	);
}

function ItemLink({ item, ativo }: { item: ItemMenu; ativo: boolean }) {
	const Icone = item.icone;
	return (
		<Link
			href={item.href}
			aria-current={ativo ? "page" : undefined}
			className={cn(
				"flex h-10 items-center gap-3 rounded-[10px] px-2.5 text-sm",
				ativo ? "bg-destaque-bg font-semibold text-destaque-escuro" : "font-medium text-texto-2 hover:bg-secondary",
			)}
		>
			<Icone className="size-[18px]" strokeWidth={1.9} aria-hidden />
			<span className="flex-1">{item.nome}</span>
		</Link>
	);
}

export function Marca({ className }: { className?: string }) {
	return (
		<span
			aria-hidden
			className={cn(
				"flex size-8 items-center justify-center rounded-[10px] bg-destaque font-bold text-[15px] text-white",
				className,
			)}
		>
			G
		</span>
	);
}

export function Avatar({ nome, className }: { nome: string; className?: string }) {
	return (
		<span
			aria-hidden
			className={cn(
				"flex size-[34px] shrink-0 items-center justify-center rounded-full bg-destaque-claro font-bold text-[13px] text-destaque-escuro",
				className,
			)}
		>
			{iniciais(nome)}
		</span>
	);
}
