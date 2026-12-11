import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Moldura } from "../moldura";
import { FormularioRedefinir } from "./formulario";

export const metadata = { title: "Nova senha" };

export default async function RedefinirSenha({ searchParams }: PageProps<"/redefinir-senha">) {
	const { token, error } = await searchParams;
	if (typeof token !== "string" || error) {
		return (
			<Moldura
				titulo="Este link não vale mais"
				sub="Os links de nova senha valem 1 hora e funcionam uma vez só. Peça um novo."
			>
				<Button asChild size="lg">
					<Link href="/entrar/esqueci">Pedir um novo link</Link>
				</Button>
			</Moldura>
		);
	}
	return (
		<Moldura titulo="Crie uma senha nova" sub="Depois de salvar, você entra com ela em todos os aparelhos.">
			<FormularioRedefinir token={token} />
		</Moldura>
	);
}
