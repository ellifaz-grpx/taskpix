import Link from "next/link";
import { Button } from "@/components/ui/button";
import { conviteDoToken } from "@/lib/equipe";
import { ROTULO_AREA } from "@/lib/formato";
import { Moldura } from "../../moldura";
import { PrimeiroAcesso } from "./primeiro-acesso";

export const metadata = { title: "Primeiro acesso" };

const MENSAGEM = {
	expirado: ["Este convite expirou", "Os convites valem 7 dias. Peça um novo para a Direção da Girapix."],
	cancelado: ["Este convite foi cancelado", "Se você ainda precisa de acesso, fale com a Direção da Girapix."],
	aceito: ["Este convite já foi usado", "Sua conta já existe. Entre com o seu e-mail e a senha que você criou."],
	invalido: ["Link de convite inválido", "Confira se copiou o link inteiro do e-mail ou peça um novo para a Direção."],
} as const;

/** Primeiro acesso em 2 passos (design/PrimeiroAcesso.dc.html). */
export default async function Convite({ params }: PageProps<"/convite/[token]">) {
	const { token } = await params;
	const r = await conviteDoToken(token);
	if (r.situacao !== "valido" || !r.convite) {
		const [titulo, sub] = MENSAGEM[r.situacao === "valido" ? "invalido" : r.situacao];
		return (
			<Moldura titulo={titulo} sub={sub}>
				<Button asChild size="lg">
					<Link href="/entrar">Ir para o login</Link>
				</Button>
			</Moldura>
		);
	}
	const c = r.convite;
	return (
		<PrimeiroAcesso
			token={token}
			nome={c.nome}
			email={c.email}
			perfil={c.perfil}
			areas={c.areas.map((a) => ROTULO_AREA[a])}
			quemConvidou={c.quemConvidou}
			expiraEm={c.expiraEm}
		/>
	);
}
