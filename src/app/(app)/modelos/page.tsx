import { listarModelos, projetosParaModelo } from "@/lib/modelos";
import { hojeIso, mesesParaEscolher } from "@/lib/modelos-comum";
import { opcoesDeLista } from "@/lib/pautas";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";
import { TelaModelos } from "./tela";

export const metadata = { title: "Modelos de pauta" };

/** design/Modelos.dc.html; celular em M-Modelos. */
export default async function Modelos({ searchParams }: PageProps<"/modelos">) {
	const eu = await exigirSessao();
	const sp = await searchParams;
	const podeEditar = pode(eu.perfil, "cadastro.criar");
	const [{ modelos, diasUteis }, projetos, editorias] = await Promise.all([
		listarModelos(),
		podeEditar ? projetosParaModelo() : Promise.resolve([]),
		opcoesDeLista("editoria"),
	]);
	const selecionado = typeof sp.m === "string" && modelos.some((m) => m.id === sp.m) ? sp.m : (modelos[0]?.id ?? null);
	return (
		<TelaModelos
			modelos={modelos}
			selecionado={selecionado}
			diasUteis={diasUteis}
			projetos={projetos}
			editorias={editorias}
			meses={mesesParaEscolher(hojeIso())}
			podeEditar={podeEditar}
		/>
	);
}
