import { listarClientes, nichos } from "@/lib/clientes";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";
import { TelaClientes } from "./tela";

export const metadata = { title: "Clientes" };

/** Clientes (design/Clientes.dc.html e M-Clientes). */
export default async function Clientes({ searchParams }: PageProps<"/clientes">) {
	const eu = await exigirSessao();
	const [linhas, listaNichos] = await Promise.all([listarClientes(eu), nichos()]);
	const { status } = await searchParams;
	return (
		<TelaClientes
			linhas={linhas}
			nichos={[...new Set([...listaNichos, ...linhas.flatMap((l) => (l.nicho ? [l.nicho] : []))])]}
			podeCriar={pode(eu.perfil, "cadastro.criar")}
			podeExcluir={pode(eu.perfil, "cliente.excluir")}
			veContratos={pode(eu.perfil, "contrato.ver_editar")}
			filtroInicial={typeof status === "string" ? status : "todos"}
		/>
	);
}
