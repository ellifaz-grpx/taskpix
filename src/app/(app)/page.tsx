import { dataPorExtenso, maiuscula, saudacao } from "@/lib/formato";
import { meuDia } from "@/lib/meu-dia";
import { exigirSessao } from "@/lib/sessao";
import { TelaInicio } from "./inicio";

export const metadata = { title: "Início" };

/** Início, o meu dia (design/Inicio.dc.html e M-Inicio). */
export default async function Inicio() {
	const eu = await exigirSessao();
	const agora = new Date();
	const d = await meuDia({ membroId: eu.membroId, perfil: eu.perfil, areas: eu.areas }, agora);
	return (
		<TelaInicio
			eu={{ membroId: eu.membroId, perfil: eu.perfil, areas: eu.areas }}
			data={maiuscula(dataPorExtenso(agora))}
			saudacao={`${saudacao(agora)}, ${eu.apelido ?? eu.nome.split(" ")[0]}`}
			dia={d}
		/>
	);
}
