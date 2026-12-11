"use client";

import { Ellipsis, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { avisarComDesfazer, BotaoLixeira } from "@/components/estados";
import { type ProjetoEditavel, ProjetoModal } from "@/components/projetos/projeto-modal";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import * as acoes from "../acoes";

export function AcoesDoProjeto({
	projeto,
	excluido,
	pessoas,
}: {
	projeto: ProjetoEditavel;
	excluido: boolean;
	pessoas: { id: string; nome: string }[];
}) {
	const router = useRouter();
	const [editar, setEditar] = useState(false);

	async function restaurar() {
		const r = await acoes.restaurarProjeto(projeto.id);
		if (!r.ok) return void toast.error(r.erro);
		toast("Projeto restaurado");
		router.refresh();
	}

	if (excluido)
		return (
			<Button variant="outline" onClick={restaurar}>
				Restaurar projeto
			</Button>
		);

	return (
		<span className="flex items-center gap-1">
			<Button
				variant="outline"
				size="icon"
				aria-label={`Editar o projeto ${projeto.nome}`}
				title="Editar projeto"
				className="hover:bg-destaque-bg hover:text-destaque"
				onClick={() => setEditar(true)}
			>
				<Pencil className="size-4" />
			</Button>
			<BotaoLixeira
				className="size-10 justify-center border border-input bg-cartao"
				rotulo={`Excluir o projeto ${projeto.nome}`}
				titulo={`Excluir o projeto ${projeto.nome}?`}
				descricao="O projeto e as pautas dele vão para a lixeira. Dá para restaurar por 30 dias."
				aviso={`Projeto "${projeto.nome}" foi para a lixeira.`}
				excluir={() => acoes.excluirProjeto(projeto.id)}
				restaurar={() => acoes.restaurarProjeto(projeto.id)}
				depois="/projetos"
			/>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button variant="outline" size="icon" aria-label="Mais ações do projeto">
						<Ellipsis className="size-5" />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem
						titulo="Editar projeto"
						descricao="Nome, datas, gestor e situação"
						onSelect={() => setEditar(true)}
					/>
					<DropdownMenuItem
						titulo="Excluir projeto"
						descricao="Vai para a lixeira por 30 dias"
						perigo
						onSelect={async () => {
							const r = await acoes.excluirProjeto(projeto.id);
							if (!r.ok) return void toast.error(r.erro);
							avisarComDesfazer(`Projeto "${projeto.nome}" excluído.`, restaurar);
							router.push("/projetos");
						}}
					/>
				</DropdownMenuContent>
			</DropdownMenu>
			{editar && (
				<ProjetoModal aberto fechar={() => setEditar(false)} clientes={[]} pessoas={pessoas} projeto={projeto} />
			)}
		</span>
	);
}
