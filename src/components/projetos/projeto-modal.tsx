"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/projetos/acoes";
import { Button } from "@/components/ui/button";
import { Campo, Select, Textarea } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { StatusCliente } from "@/lib/fluxo";
import { ROTULO_STATUS_CLIENTE } from "@/lib/status-cliente";

export type ProjetoEditavel = {
	id: string;
	clienteId: string;
	nome: string;
	descricao: string;
	inicio: string;
	prazo: string;
	gestorId: string;
	status: "ativo" | "pausado" | "concluido";
};

/** Novo projeto / editar projeto. */
export function ProjetoModal({
	aberto,
	fechar,
	clientes,
	pessoas,
	clienteFixo,
	projeto,
}: {
	aberto: boolean;
	fechar: () => void;
	clientes: { id: string; nome: string; status: StatusCliente }[];
	pessoas: { id: string; nome: string }[];
	clienteFixo?: string;
	projeto?: ProjetoEditavel;
}) {
	const uid = useId();
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [erro, setErro] = useState<string | null>(null);
	const [d, setD] = useState({
		clienteId: projeto?.clienteId ?? clienteFixo ?? "",
		nome: projeto?.nome ?? "",
		descricao: projeto?.descricao ?? "",
		inicio: projeto?.inicio ?? "",
		prazo: projeto?.prazo ?? "",
		gestorId: projeto?.gestorId ?? "",
		status: projeto?.status ?? "ativo",
	});
	const muda = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));

	function salvar(e: React.FormEvent) {
		e.preventDefault();
		setErro(null);
		iniciar(async () => {
			const r = await acoes.salvarProjeto(projeto?.id ?? null, {
				...d,
				status: projeto ? (d.status as ProjetoEditavel["status"]) : undefined,
			});
			if (!r.ok) return setErro(r.erro);
			toast(projeto ? "Projeto salvo" : "Projeto criado");
			fechar();
			if (projeto) router.refresh();
			else router.push(`/projetos/${r.dados.id}`);
		});
	}

	return (
		<Dialog open={aberto} onOpenChange={(o) => !o && fechar()}>
			<DialogContent className="max-w-xl">
				<form onSubmit={salvar} className="flex flex-col gap-4">
					<DialogTitle>{projeto ? "Editar projeto" : "Novo projeto"}</DialogTitle>
					<DialogDescription>
						{projeto ? "Nome, datas e gestor do projeto." : "Depois você cria as pautas dentro dele."}
					</DialogDescription>
					{erro && (
						<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
							{erro}
						</p>
					)}
					<div className="grid gap-4 sm:grid-cols-2">
						{!clienteFixo && !projeto && (
							<Campo rotulo="Cliente" htmlFor={`${uid}cli`} className="sm:col-span-2">
								<Select
									id={`${uid}cli`}
									required
									value={d.clienteId}
									onChange={(e) => muda("clienteId", e.target.value)}
								>
									<option value="">Escolha o cliente</option>
									{clientes.map((c) => (
										<option key={c.id} value={c.id}>
											{c.nome}
											{c.status !== "ativo" ? ` · ${ROTULO_STATUS_CLIENTE[c.status]}` : ""}
										</option>
									))}
								</Select>
							</Campo>
						)}
						<Campo rotulo="Nome do projeto" htmlFor={`${uid}nome`} className="sm:col-span-2">
							<Input
								id={`${uid}nome`}
								required
								autoFocus
								placeholder="Ex.: Campanha de Volta às Aulas"
								value={d.nome}
								onChange={(e) => muda("nome", e.target.value)}
							/>
						</Campo>
						<Campo rotulo="Início" htmlFor={`${uid}ini`}>
							<Input id={`${uid}ini`} type="date" value={d.inicio} onChange={(e) => muda("inicio", e.target.value)} />
						</Campo>
						<Campo rotulo="Prazo de entrega" htmlFor={`${uid}prazo`}>
							<Input id={`${uid}prazo`} type="date" value={d.prazo} onChange={(e) => muda("prazo", e.target.value)} />
						</Campo>
						<Campo rotulo="Gestor do projeto" htmlFor={`${uid}gestor`} dica={projeto ? undefined : "Vazio = você."}>
							<Select id={`${uid}gestor`} value={d.gestorId} onChange={(e) => muda("gestorId", e.target.value)}>
								<option value="">{projeto ? "Ninguém" : "Eu mesmo"}</option>
								{pessoas.map((p) => (
									<option key={p.id} value={p.id}>
										{p.nome}
									</option>
								))}
							</Select>
						</Campo>
						{projeto && (
							<Campo rotulo="Situação" htmlFor={`${uid}st`}>
								<Select id={`${uid}st`} value={d.status} onChange={(e) => muda("status", e.target.value)}>
									<option value="ativo">Em andamento</option>
									<option value="pausado">Pausado</option>
									<option value="concluido">Concluído</option>
								</Select>
							</Campo>
						)}
						<Campo rotulo="Descrição" htmlFor={`${uid}desc`} className="sm:col-span-2">
							<Textarea
								id={`${uid}desc`}
								className="min-h-20"
								placeholder="Opcional"
								value={d.descricao}
								onChange={(e) => muda("descricao", e.target.value)}
							/>
						</Campo>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						<Button type="submit" disabled={salvando}>
							{salvando ? "Salvando…" : projeto ? "Salvar projeto" : "Criar projeto"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
