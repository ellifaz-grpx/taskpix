import Link from "next/link";
import { SemPermissao } from "@/components/estados";
import { nichos, pessoasAtivas } from "@/lib/clientes";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";
import { FormularioCliente } from "../formulario";

export const metadata = { title: "Novo cliente" };

export default async function NovoCliente() {
	const eu = await exigirSessao();
	if (!pode(eu.perfil, "cadastro.criar")) {
		return (
			<div className="mx-auto flex max-w-5xl flex-col gap-6">
				<Link href="/clientes" className="font-medium text-[13px] text-destaque">
					← Clientes
				</Link>
				<SemPermissao
					titulo="Só Direção e Gestores cadastram clientes"
					descricao="Peça para a Direção ou para um gestor cadastrar o cliente."
				/>
			</div>
		);
	}
	const [listaNichos, pessoas] = await Promise.all([nichos(), pessoasAtivas()]);
	return (
		<FormularioCliente
			inicial={null}
			nichos={listaNichos}
			pessoas={pessoas.map((p) => ({ id: p.id, nome: p.apelido || p.nome }))}
			ehDirecao={pode(eu.perfil, "cliente.mudar_status")}
			podeEditar
			projetos={[]}
		/>
	);
}
