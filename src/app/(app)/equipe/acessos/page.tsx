import Link from "next/link";
import { SemPermissao } from "@/components/estados";
import { regra } from "@/lib/configuracoes";
import { listarAcessos, projetosParaConvite } from "@/lib/equipe";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";
import { TelaAcessos } from "./tela";

export const metadata = { title: "Acessos da equipe" };

/** Acessos da equipe (design/Acessos.dc.html). Só a Direção. */
export default async function Acessos({ searchParams }: PageProps<"/equipe/acessos">) {
	const eu = await exigirSessao();
	const cabecalho = (
		<div className="flex flex-col gap-1">
			<Link href="/equipe" className="font-medium text-[13px] text-destaque">
				← Equipe e capacidade
			</Link>
			<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Acessos da equipe</h1>
			<p className="text-sm text-texto-3">
				Quem entra no sistema, com qual perfil e quais áreas. Só a direção altera perfis.
			</p>
		</div>
	);
	if (!pode(eu.perfil, "equipe.gerenciar")) {
		return (
			<div className="mx-auto flex max-w-5xl flex-col gap-6">
				{cabecalho}
				<SemPermissao
					titulo="Só a Direção gerencia os acessos"
					descricao="Convites, perfis e desativações são feitos pela Direção da Girapix."
				/>
			</div>
		);
	}
	const ator = { membroId: eu.membroId, perfil: eu.perfil, nome: eu.nome };
	const [linhas, projetos, horasPadrao] = await Promise.all([
		listarAcessos(ator),
		projetosParaConvite(),
		regra("capacidade.horas_padrao"),
	]);
	const { convidar } = await searchParams;
	return (
		<TelaAcessos
			cabecalho={cabecalho}
			linhas={linhas}
			projetos={projetos}
			convidarAberto={convidar === "1"}
			horasPadrao={horasPadrao}
		/>
	);
}
