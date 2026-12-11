"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { LinhaAcesso } from "@/lib/equipe";
import type { Area, Perfil } from "@/lib/fluxo";
import { ROTULO_AREA } from "@/lib/formato";
import * as acoes from "./acoes";
import { campoSelect, EscolherAreas, EscolherPerfil, textoDaBandeja } from "./campos";

type Base = { linha: LinhaAcesso; fechar: () => void };

function Erro({ texto }: { texto: string | null }) {
	if (!texto) return null;
	return (
		<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
			{texto}
		</p>
	);
}

/** Hook comum: roda a action, mostra o erro no diálogo ou fecha com um toast. */
function useAcao(fechar: () => void) {
	const [erro, setErro] = useState<string | null>(null);
	const [pendente, iniciar] = useTransition();
	const rodar = <T,>(
		fn: () => Promise<{ ok: true; dados: T } | { ok: false; erro: string }>,
		aviso: (d: T) => string,
	) => {
		setErro(null);
		iniciar(async () => {
			const r = await fn();
			if (!r.ok) return setErro(r.erro);
			toast(aviso(r.dados));
			fechar();
		});
	};
	return { erro, pendente, rodar };
}

export function DialogoPerfil({ linha, fechar }: Base) {
	const [perfil, setPerfil] = useState<Perfil>(linha.perfil);
	const { erro, pendente, rodar } = useAcao(fechar);
	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent className="max-w-xl">
				<DialogTitle>Mudar perfil de {linha.nome}</DialogTitle>
				<EscolherPerfil valor={perfil} mudar={setPerfil} />
				<Erro texto={erro} />
				<DialogFooter>
					<Button variant="outline" onClick={fechar}>
						Cancelar
					</Button>
					<Button
						disabled={pendente || perfil === linha.perfil}
						onClick={() =>
							rodar(
								() => acoes.mudarPerfil(linha.id, perfil),
								() => `Perfil de ${linha.nome} atualizado`,
							)
						}
					>
						Salvar perfil
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

export function DialogoAreas({ linha, fechar }: Base) {
	const [areas, setAreas] = useState<Area[]>(linha.areas);
	const [horas, setHoras] = useState(linha.horasSemana);
	const { erro, pendente, rodar } = useAcao(fechar);
	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent>
				<DialogTitle>Áreas e horas de {linha.nome}</DialogTitle>
				<EscolherAreas valor={areas} mudar={setAreas} />
				<div className="flex max-w-[200px] flex-col gap-1.5">
					<Label htmlFor="horas">Horas por semana</Label>
					<Input
						id="horas"
						type="number"
						min={1}
						max={60}
						value={horas}
						onChange={(e) => setHoras(Number(e.target.value))}
					/>
				</div>
				<p className="text-sm text-texto-3">{textoDaBandeja(areas)}</p>
				<Erro texto={erro} />
				<DialogFooter>
					<Button variant="outline" onClick={fechar}>
						Cancelar
					</Button>
					<Button
						disabled={pendente}
						onClick={() =>
							rodar(
								() => acoes.editarAreasEHoras(linha.id, areas, horas),
								() => `Áreas e horas de ${linha.nome} atualizadas`,
							)
						}
					>
						Salvar
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

export function DialogoCancelarConvite({ linha, fechar }: Base) {
	const { erro, pendente, rodar } = useAcao(fechar);
	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent className="max-w-md" semFechar>
				<DialogTitle>Cancelar o convite de {linha.nome}?</DialogTitle>
				<DialogDescription>O link para de funcionar. Dá para convidar de novo depois.</DialogDescription>
				<Erro texto={erro} />
				<DialogFooter>
					<Button variant="outline" onClick={fechar}>
						Voltar
					</Button>
					<Button
						variant="destructive"
						disabled={pendente}
						onClick={() =>
							rodar(
								() => acoes.cancelar(linha.id),
								() => `Convite de ${linha.nome} cancelado`,
							)
						}
					>
						Cancelar convite
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** Desativar (design/Acessos.dc.html) e Reatribuir: escolhe para onde vão os criativos em andamento. */
export function DialogoRepasse({ linha, fechar, modo }: Base & { modo: "desativar" | "reatribuir" }) {
	const [dados, setDados] = useState<{ emAndamento: number; pessoas: { id: string; rotulo: string }[] } | null>(null);
	const [destino, setDestino] = useState("bandeja");
	const { erro, pendente, rodar } = useAcao(fechar);

	useEffect(() => {
		acoes.dadosDoRepasse(linha.id).then((r) => (r.ok ? setDados(r.dados) : toast.error(r.erro)));
	}, [linha.id]);

	const primeiro = linha.nome.split(" ")[0];
	const bandeja = linha.areas.filter((a) => a === "captacao" || a === "criacao").map((a) => ROTULO_AREA[a]);
	const rotuloBandeja = bandeja.length
		? `Devolver para a bandeja de ${bandeja.join(" e ")}`
		: "Devolver para a bandeja da área";
	const para =
		destino === "bandeja" ? ({ tipo: "bandeja" } as const) : ({ tipo: "pessoa", membroId: destino } as const);
	const n = dados?.emAndamento ?? 0;

	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent className="max-w-md" semFechar={modo === "desativar"}>
				<DialogTitle>
					{modo === "desativar" ? `Desativar acesso de ${linha.nome}?` : `Reatribuir criativos de ${linha.nome}`}
				</DialogTitle>
				<DialogDescription>
					{modo === "desativar"
						? "A pessoa deixa de entrar no sistema na hora. Comentários, horas e histórico continuam com o nome dela. Dá para reativar depois."
						: "Os criativos em andamento saem do nome da pessoa. O histórico registra a mudança."}
				</DialogDescription>
				<div className="flex flex-col gap-3 rounded-xl bg-fundo p-4">
					<span className="font-semibold text-sm">
						{dados === null
							? "Contando criativos em andamento…"
							: n === 0
								? `${primeiro} não tem criativos em andamento`
								: `${primeiro} tem ${n} ${n === 1 ? "criativo" : "criativos"} em andamento`}
					</span>
					{n > 0 && (
						<label className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
							Passar para
							<select className={campoSelect} value={destino} onChange={(e) => setDestino(e.target.value)}>
								<option value="bandeja">{rotuloBandeja}</option>
								{dados?.pessoas.map((p) => (
									<option key={p.id} value={p.id}>
										{p.rotulo}
									</option>
								))}
							</select>
						</label>
					)}
					{n > 0 && destino === "bandeja" && (
						<span className="text-suave text-xs leading-relaxed">
							Em Captação voltam para Preparação, em Criação para Organização. Em Planejamento e Entrega ficam com o
							gestor do projeto.
						</span>
					)}
				</div>
				<Erro texto={erro} />
				<DialogFooter>
					<Button variant="outline" onClick={fechar}>
						Cancelar
					</Button>
					{modo === "desativar" ? (
						<Button
							variant="destructive"
							disabled={pendente || dados === null}
							onClick={() =>
								rodar(
									() => acoes.desativar(linha.id, para),
									(r) =>
										`Acesso de ${linha.nome} desativado${r.repassados ? ` · ${r.repassados} criativos repassados` : ""}`,
								)
							}
						>
							Desativar acesso
						</Button>
					) : (
						<Button
							disabled={pendente || n === 0}
							onClick={() =>
								rodar(
									() => acoes.reatribuir(linha.id, para),
									(q) => `${q} criativos reatribuídos`,
								)
							}
						>
							Reatribuir
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
