import { Users } from "lucide-react";
import Link from "next/link";
import { Vazio } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";

export const metadata = { title: "Equipe" };

/** Equipe e capacidade chega na Etapa 6. Por enquanto, só o caminho para os acessos. */
export default async function Equipe() {
	const eu = await exigirSessao();
	return (
		<div className="mx-auto flex max-w-5xl flex-col gap-6">
			<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Equipe e capacidade</h1>
			<section className="rounded-2xl border border-borda bg-cartao">
				<Vazio
					icone={Users}
					titulo="A carga da equipe chega na Etapa 6"
					descricao="Aqui vai aparecer quanto cada pessoa tem de trabalho na semana. Os acessos da equipe já estão prontos."
					acao={
						pode(eu.perfil, "equipe.gerenciar") ? (
							<Button asChild>
								<Link href="/equipe/acessos">Ver acessos da equipe</Link>
							</Button>
						) : (
							<Button variant="outline" asChild>
								<Link href="/">Ir para o Início</Link>
							</Button>
						)
					}
				/>
			</section>
		</div>
	);
}
