import { Settings2 } from "lucide-react";
import Link from "next/link";
import { minhasNotificacoes } from "@/lib/notificacoes";
import { exigirSessao } from "@/lib/sessao";
import { ListaDeNotificacoes } from "./lista";

export const metadata = { title: "Notificações" };

/** design/M-Notificacoes (no computador, a mesma lista em página cheia). */
export default async function Notificacoes() {
	const eu = await exigirSessao();
	const itens = await minhasNotificacoes(eu.membroId);
	return (
		<div className="mx-auto flex max-w-3xl flex-col gap-5">
			<div className="flex items-center justify-between gap-3">
				<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Notificações</h1>
				<Link href="/notificacoes/preferencias" className="flex items-center gap-1.5 font-medium text-destaque text-sm">
					<Settings2 className="size-4" aria-hidden /> Preferências
				</Link>
			</div>
			<ListaDeNotificacoes
				itens={itens.map((n) => ({
					...n,
					lidaEm: n.lidaEm?.toISOString() ?? null,
					criadoEm: n.criadoEm.toISOString(),
				}))}
			/>
		</div>
	);
}
