import { SearchX } from "lucide-react";
import { ResultadosBusca } from "@/components/busca/resultados";
import { Vazio } from "@/components/estados";
import { buscar } from "@/lib/busca";
import { exigirSessao } from "@/lib/sessao";
import { CampoBusca } from "./campo";

export const metadata = { title: "Busca" };

/** design/M-Busca (no computador, a mesma lista em página cheia). */
export default async function Busca({ searchParams }: PageProps<"/busca">) {
	await exigirSessao();
	const sp = await searchParams;
	const q = typeof sp.q === "string" ? sp.q : "";
	const r = await buscar(q, 20);
	return (
		<div className="mx-auto flex max-w-3xl flex-col gap-5">
			<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Busca</h1>
			<CampoBusca inicial={q} />
			{r.termo.length < 2 ? (
				<p className="text-sm text-suave">
					Digite pelo menos 2 letras para buscar clientes, projetos, pautas e criativos.
				</p>
			) : r.total === 0 ? (
				<section className="rounded-2xl border border-borda bg-cartao">
					<Vazio
						icone={SearchX}
						titulo="Nada encontrado"
						descricao={`Nenhum resultado para “${q.trim()}”. Tente outra palavra.`}
						acao={null}
					/>
				</section>
			) : (
				<>
					<p className="text-sm text-suave">
						{r.total} {r.total === 1 ? "resultado" : "resultados"} para “{q.trim()}”
					</p>
					<ResultadosBusca r={r} />
				</>
			)}
		</div>
	);
}
