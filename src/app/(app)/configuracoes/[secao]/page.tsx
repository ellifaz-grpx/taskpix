import { Configuracoes } from "../conteudo";

export const metadata = { title: "Configurações" };

/** design/Configuracoes.dc.html; celular em M-Configuracoes. */
export default async function PaginaSecao({ params }: PageProps<"/configuracoes/[secao]">) {
	const { secao } = await params;
	return <Configuracoes secao={secao} />;
}
