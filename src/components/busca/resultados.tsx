import Link from "next/link";
import { EtiquetaPasso } from "@/components/producao/visual";
import type { ResultadoBusca } from "@/lib/busca";
import { ROTULO_TIPO } from "@/lib/fluxo";
import { cn } from "@/lib/utils";

type Item = { href: string; titulo: string; sub: string; extra?: React.ReactNode };

/** Resultados da busca agrupados (design/M-Busca.dc.html). */
export function ResultadosBusca({
	r,
	aoEscolher,
	compacto,
}: {
	r: ResultadoBusca;
	aoEscolher?: () => void;
	compacto?: boolean;
}) {
	const grupos: [string, Item[]][] = [
		[
			"Criativos",
			r.criativos.map((c) => ({
				href: `/criativos/${c.id}`,
				titulo: c.nome,
				sub: `${c.pauta} · ${c.cliente}`,
				extra: compacto ? (
					<span className="text-suave text-xs">{ROTULO_TIPO[c.tipo]}</span>
				) : (
					<EtiquetaPasso status={c.status} />
				),
			})),
		],
		[
			"Pautas",
			r.pautas.map((p) => ({ href: `/pautas/${p.id}`, titulo: p.titulo, sub: `${p.projeto} · ${p.cliente}` })),
		],
		["Projetos", r.projetos.map((p) => ({ href: `/projetos/${p.id}`, titulo: p.nome, sub: p.cliente }))],
		[
			"Clientes",
			r.clientes.map((c) => ({
				href: `/clientes/${c.id}`,
				titulo: c.nome,
				sub: c.razaoSocial && c.razaoSocial !== c.nome ? c.razaoSocial : "Cliente",
			})),
		],
	];
	return (
		<div className="flex flex-col gap-4">
			{grupos
				.filter(([, itens]) => itens.length)
				.map(([nome, itens]) => (
					<section key={nome} className="flex flex-col gap-2">
						<h2 className="px-1 font-semibold text-texto-3 text-xs uppercase tracking-[0.06em]">{nome}</h2>
						<ul
							className={cn(
								"flex flex-col divide-y divide-[#F5F5F4] overflow-hidden",
								!compacto && "rounded-[14px] border border-borda bg-cartao",
							)}
						>
							{itens.map((i) => (
								<li key={i.href}>
									<Link
										href={i.href}
										onClick={aoEscolher}
										data-resultado
										className="flex items-center gap-3 px-3.5 py-3 outline-none hover:bg-fundo focus-visible:bg-destaque-bg"
									>
										<span className="flex min-w-0 flex-1 flex-col">
											<span className="truncate font-semibold text-sm">{i.titulo}</span>
											<span className="truncate text-suave text-xs">{i.sub}</span>
										</span>
										{i.extra}
									</Link>
								</li>
							))}
						</ul>
					</section>
				))}
		</div>
	);
}
