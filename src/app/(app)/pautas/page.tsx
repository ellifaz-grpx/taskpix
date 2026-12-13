import { pessoasAtivas } from "@/lib/clientes";
import { listarCriativos } from "@/lib/criativos";
import { ROTULO_AREA } from "@/lib/formato";
import { opcoesDeLista, pautasParaNovoCriativo } from "@/lib/pautas";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";
import { type Escopo, TelaPautas } from "./tela";

export const metadata = { title: "Pautas e criativos" };

const ESCOPOS: Escopo[] = ["todos", "minha-pauta", "minha-bandeja"];

/** design/Tarefas.dc.html (lista) e Tarefas-Kanban; celular em M-Pautas. */
export default async function Pautas({ searchParams }: PageProps<"/pautas">) {
	const eu = await exigirSessao();
	const sp = await searchParams;
	const podeCriar = pode(eu.perfil, "cadastro.criar");
	const [linhas, pessoas, pautas, editorias] = await Promise.all([
		listarCriativos(),
		pessoasAtivas(),
		podeCriar ? pautasParaNovoCriativo() : Promise.resolve([]),
		podeCriar ? opcoesDeLista("editoria") : Promise.resolve([]),
	]);
	const escopo = ESCOPOS.includes(sp.escopo as Escopo) ? (sp.escopo as Escopo) : "todos";
	return (
		<TelaPautas
			eu={{
				membroId: eu.membroId,
				perfil: eu.perfil,
				areas: eu.areas,
				nome: eu.apelido || eu.nome.split(" ")[0] || eu.nome,
				subtitulo: eu.areas.map((a) => ROTULO_AREA[a]).join(", "),
			}}
			linhas={linhas}
			vistaInicial={sp.vista === "kanban" ? "kanban" : "lista"}
			escopoInicial={escopo}
			pessoaInicial={typeof sp.responsavel === "string" ? sp.responsavel : undefined}
			podeCriar={podeCriar}
			novoAberto={podeCriar && sp.novo === "1"}
			pautas={pautas}
			editorias={editorias}
			pessoas={pessoas.map((p) => ({ id: p.id, nome: p.apelido || p.nome }))}
		/>
	);
}
