import Link from "next/link";
import { BuscaGeral } from "@/components/busca/busca-geral";
import { Sino } from "@/components/notificacoes/sino";
import { Avatar } from "./menu-lateral";

/** Barra superior do computador (design/Topo.dc.html). Busca com resultados enquanto digita e sininho com painel. */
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
			<BuscaGeral />
			<span className="flex-1" />
			{podeCriar && (
				<Link
					href="/criativos?novo=1"
					className="flex h-[38px] items-center rounded-[10px] bg-destaque px-3.5 font-semibold text-sm text-white hover:bg-destaque-escuro"
				>
					+ Novo criativo
				</Link>
			)}
			<Sino avisos={avisos} />
			<span title={`${nome} · ${subtitulo}`}>
				<Avatar nome={nome} />
			</span>
		</header>
	);
}
