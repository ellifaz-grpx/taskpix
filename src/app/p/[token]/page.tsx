import type { Metadata } from "next";
import { abrirPortal } from "@/lib/portal";
import { LinkFechado, PortalCliente } from "./tela";

export const metadata: Metadata = { title: "Aprovação de conteúdo", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Portal público de aprovação (design/Portal.dc.html e Portal-Celular.dc.html). Sem login. */
export default async function Portal({ params }: PageProps<"/p/[token]">) {
	const { token } = await params;
	const p = await abrirPortal(token);
	if (p.estado === "invalido")
		return (
			<LinkFechado
				titulo="Link não encontrado"
				texto="Confira se o endereço está completo ou peça um novo link para a equipe da Girapix."
			/>
		);
	if (p.estado === "fechado")
		return (
			<LinkFechado
				titulo="Este link não está disponível"
				texto={`O portal de ${p.cliente} está fechado no momento. Fale com a equipe da Girapix.`}
			/>
		);
	if (p.estado === "expirado")
		return (
			<LinkFechado
				titulo="Este link expirou"
				texto={`Os links de aprovação têm prazo de validade. Peça um novo link para ver o conteúdo de "${p.pauta}".`}
				token={token}
			/>
		);
	return (
		<PortalCliente
			token={token}
			cliente={p.cliente}
			pauta={p.pauta}
			itens={p.itens}
			motivos={p.motivos}
			opcoes={p.opcoes}
		/>
	);
}
