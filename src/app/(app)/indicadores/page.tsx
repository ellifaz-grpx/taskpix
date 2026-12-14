import { lerFiltros, painelDeIndicadores } from "@/lib/indicadores";
import { exigirSessao } from "@/lib/sessao";
import { TelaIndicadores } from "./tela";

export const metadata = { title: "Indicadores" };

/** design/Indicadores.dc.html; celular em M-Indicadores. */
export default async function Indicadores({ searchParams }: PageProps<"/indicadores">) {
	const eu = await exigirSessao();
	const painel = await painelDeIndicadores(eu, lerFiltros(await searchParams));
	return <TelaIndicadores painel={painel} />;
}
