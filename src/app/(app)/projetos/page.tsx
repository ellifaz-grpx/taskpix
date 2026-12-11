import { PaginaPortfolio } from "@/components/projetos/pagina-portfolio";
import { exigirSessao } from "@/lib/sessao";

export const metadata = { title: "Projetos" };

export default async function Projetos({ searchParams }: PageProps<"/projetos">) {
	const eu = await exigirSessao();
	const { novo } = await searchParams;
	return (
		<PaginaPortfolio
			eu={eu}
			novoAberto={novo === "1"}
			cabecalho={
				<div className="flex flex-col gap-1.5">
					<p className="text-[13px] text-suave">Portfólio da agência</p>
					<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">Projetos</h1>
				</div>
			}
		/>
	);
}
