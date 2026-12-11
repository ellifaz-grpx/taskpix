import { Moldura } from "../../moldura";
import { pedirLinkDeAcesso } from "../acoes-email";
import { PedidoPorEmail } from "../pedido-por-email";

export const metadata = { title: "Link de acesso" };

export default function LinkDeAcesso() {
	return (
		<Moldura titulo="Entrar sem senha" sub="Enviamos para o seu e-mail um link que entra direto no sistema.">
			<PedidoPorEmail
				acao={pedirLinkDeAcesso}
				botao="Receber link de acesso"
				enviadoTexto="Se este e-mail tiver acesso à Girapix, o link chega em alguns minutos. Ele vale por 10 minutos e funciona uma vez só."
			/>
		</Moldura>
	);
}
