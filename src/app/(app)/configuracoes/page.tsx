import { Settings } from "lucide-react";
import Link from "next/link";
import { SemPermissao, Vazio } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";

export const metadata = { title: "Configurações" };

export default async function Configuracoes() {
	const eu = await exigirSessao();
	return (
		<div className="mx-auto flex max-w-5xl flex-col gap-6">
			<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Configurações</h1>
			{pode(eu.perfil, "configuracoes.editar") ? (
				<section className="rounded-2xl border border-borda bg-cartao">
					<Vazio
						icone={Settings}
						titulo="As configurações completas chegam na Etapa 6"
						descricao="Metas, horas estimadas, listas, notificações e portal. A equipe já pode ser gerenciada em Acessos."
						acao={
							<Button asChild>
								<Link href="/equipe/acessos">Ver acessos da equipe</Link>
							</Button>
						}
					/>
				</section>
			) : (
				<SemPermissao
					titulo="Só a Direção abre as Configurações"
					descricao="Metas, listas e regras do sistema são definidas pela Direção. Se precisar mudar algo, fale com ela."
				/>
			)}
		</div>
	);
}
