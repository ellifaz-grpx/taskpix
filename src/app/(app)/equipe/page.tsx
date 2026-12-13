import { bandejasComSugestao, cargaDaEquipe } from "@/lib/capacidade";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";
import { TelaEquipe } from "./tela";

export const metadata = { title: "Equipe e capacidade" };

/** design/Equipe.dc.html; celular em M-Equipe. */
export default async function Equipe({ searchParams }: PageProps<"/equipe">) {
	const eu = await exigirSessao();
	const sp = await searchParams;
	const carga = await cargaDaEquipe(typeof sp.semana === "string" ? sp.semana : null);
	const bandeja = await bandejasComSugestao(carga);
	const { tabela: _, ...resto } = carga;
	return (
		<TelaEquipe
			carga={resto}
			bandeja={bandeja}
			podeAtribuir={pode(eu.perfil, "criativo.atribuir")}
			podeConvidar={pode(eu.perfil, "equipe.gerenciar")}
			euId={eu.membroId}
		/>
	);
}
