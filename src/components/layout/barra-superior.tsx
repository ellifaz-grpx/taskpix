import { Bell, Search } from "lucide-react";
import Link from "next/link";
import { Avatar } from "./menu-lateral";

/** Barra superior do computador (design/Topo.dc.html). Busca só visual até a Etapa 5. */
export function BarraSuperior({
	nome,
	subtitulo,
	avisos,
	podeCriar,
}: {
	nome: string;
	subtitulo: string;
	avisos: number;
	podeCriar: boolean;
}) {
	return (
		<header className="sticky top-0 z-20 hidden h-16 items-center gap-3 border-borda border-b bg-cartao px-6 lg:flex">
			<label htmlFor="buscaGeral" className="sr-only">
				Buscar
			</label>
			<div className="flex h-10 w-full max-w-[440px] items-center gap-2 rounded-[10px] border border-borda-forte bg-fundo px-3 text-suave">
				<Search className="size-4" aria-hidden />
				<input
					id="buscaGeral"
					placeholder="Buscar cliente, projeto, pauta ou criativo"
					className="min-w-0 flex-1 bg-transparent text-sm text-texto outline-none placeholder:text-suave"
				/>
				<span className="rounded-md border border-borda-forte bg-cartao px-1.5 py-0.5 font-medium text-[11px]">
					Ctrl K
				</span>
			</div>
			<span className="flex-1" />
			{podeCriar && (
				<Link
					href="/pautas?novo=1"
					className="flex h-[38px] items-center rounded-[10px] bg-destaque px-3.5 font-semibold text-sm text-white hover:bg-destaque-escuro"
				>
					+ Novo criativo
				</Link>
			)}
			<Link
				href="/notificacoes"
				aria-label={avisos ? `Notificações, ${avisos} não lidas` : "Notificações, nenhuma não lida"}
				className="relative flex size-10 items-center justify-center rounded-[10px] text-texto-2 hover:bg-secondary"
			>
				<Bell className="size-[18px]" aria-hidden />
				{avisos > 0 && (
					<span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-erro px-1 font-semibold text-[10px] text-white">
						{avisos > 9 ? "9+" : avisos}
					</span>
				)}
			</Link>
			<span title={`${nome} · ${subtitulo}`}>
				<Avatar nome={nome} />
			</span>
		</header>
	);
}
