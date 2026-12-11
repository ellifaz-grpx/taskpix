import { Moldura } from "../../moldura";
import { pedirRedefinicao } from "../acoes-email";
import { PedidoPorEmail } from "../pedido-por-email";

export const metadata = { title: "Esqueci minha senha" };

export default function Esqueci() {
	return (
		<Moldura
			titulo="Esqueci minha senha"
			sub="Digite o seu e-mail da agência. Enviamos um link para você criar uma senha nova."
		>
			<PedidoPorEmail
				acao={pedirRedefinicao}
				botao="Enviar link"
				enviadoTexto="Se este e-mail tiver acesso à Girapix, o link chega em alguns minutos. Ele vale por 1 hora."
			/>
		</Moldura>
	);
}
