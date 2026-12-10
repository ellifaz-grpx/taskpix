import { Inbox } from "lucide-react";
import Link from "next/link";
import { Vazio } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { dataPorExtenso, maiuscula, saudacao } from "@/lib/formato";
import { exigirSessao } from "@/lib/sessao";

export const metadata = { title: "Início" };

/** Início (meu dia). O conteúdo de verdade chega na Etapa 5. */
export default async function Inicio() {
	const eu = await exigirSessao();
	const agora = new Date();
	return (
		<div className="mx-auto flex max-w-5xl flex-col gap-6">
			<div className="flex flex-col gap-1">
				<p className="text-sm text-suave">{maiuscula(dataPorExtenso(agora))}</p>
				<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">
					{saudacao(agora)}, {eu.apelido ?? eu.nome.split(" ")[0]}
				</h1>
			</div>
			<section className="rounded-2xl border border-borda bg-cartao">
				<Vazio
					icone={Inbox}
					titulo="Nada para hoje ainda"
					descricao="Quando houver pautas, criativos na sua bandeja ou aprovações do cliente, eles aparecem aqui."
					acao={
						<Button variant="outline" asChild>
							<Link href="/pautas">Ver pautas da equipe</Link>
						</Button>
					}
				/>
			</section>
		</div>
	);
}
