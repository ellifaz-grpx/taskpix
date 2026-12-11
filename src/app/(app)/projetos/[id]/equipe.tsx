"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Iniciais } from "@/components/clientes/visual";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/campos";
import type { Area, Perfil } from "@/lib/fluxo";
import { plural, ROTULO_AREA } from "@/lib/formato";
import { ROTULO_PERFIL } from "@/lib/permissoes";
import * as acoes from "../acoes";

type Pessoa = {
	id: string;
	nome: string;
	apelido: string | null;
	perfil: Perfil;
	areas: Area[];
	pautas: number;
};

export function CartaoEquipe({
	projetoId,
	gestorId,
	equipe,
	pessoas,
	podeEditar,
}: {
	projetoId: string;
	gestorId: string | null;
	equipe: Pessoa[];
	pessoas: { id: string; nome: string }[];
	podeEditar: boolean;
}) {
	const router = useRouter();
	const [adicionando, setAdicionando] = useState(false);
	const [escolha, setEscolha] = useState("");
	const fora = pessoas.filter((p) => !equipe.some((e) => e.id === p.id));
	const papel = (p: Pessoa) =>
		p.id === gestorId ? "Gestor do projeto" : p.areas.map((a) => ROTULO_AREA[a]).join(", ") || ROTULO_PERFIL[p.perfil];

	async function adicionar() {
		if (!escolha) return;
		const r = await acoes.adicionarMembro(projetoId, escolha);
		if (!r.ok) return void toast.error(r.erro);
		setEscolha("");
		setAdicionando(false);
		router.refresh();
	}

	async function remover(p: Pessoa) {
		const r = await acoes.removerMembro(projetoId, p.id);
		if (!r.ok) return void toast.error(r.erro);
		toast(`${p.apelido || p.nome} saiu da equipe`);
		router.refresh();
	}

	return (
		<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5">
			<div className="flex items-center justify-between gap-2">
				<h2 className="font-semibold text-base">Equipe · {equipe.length}</h2>
				{podeEditar && fora.length > 0 && (
					<Button size="sm" variant="outline" onClick={() => setAdicionando((x) => !x)}>
						+ Adicionar
					</Button>
				)}
			</div>
			{adicionando && (
				<div className="flex gap-2">
					<Select
						aria-label="Pessoa"
						className="h-9 text-sm"
						value={escolha}
						onChange={(e) => setEscolha(e.target.value)}
					>
						<option value="">Escolha a pessoa</option>
						{fora.map((p) => (
							<option key={p.id} value={p.id}>
								{p.nome}
							</option>
						))}
					</Select>
					<Button size="sm" className="h-9" onClick={adicionar} disabled={!escolha}>
						Adicionar
					</Button>
				</div>
			)}
			{equipe.length === 0 && <p className="text-sm text-suave">Ninguém na equipe ainda.</p>}
			<ul className="flex flex-col gap-2.5">
				{equipe.map((p) => (
					<li key={p.id} className="group flex items-center gap-3 text-sm">
						<Iniciais nome={p.apelido || p.nome} className="size-8 text-xs" />
						<span className="flex min-w-0 flex-1 flex-col">
							<span className="truncate font-medium">{p.apelido || p.nome}</span>
							<span className="truncate text-suave text-xs">{papel(p)}</span>
						</span>
						<span className="text-suave text-xs">{plural(p.pautas, "pauta", "pautas")}</span>
						{podeEditar && p.id !== gestorId && (
							<button
								type="button"
								aria-label={`Tirar ${p.apelido || p.nome} da equipe`}
								onClick={() => remover(p)}
								className="rounded p-1 text-suave hover:bg-secondary hover:text-erro"
							>
								<X className="size-3.5" />
							</button>
						)}
					</li>
				))}
			</ul>
		</div>
	);
}
