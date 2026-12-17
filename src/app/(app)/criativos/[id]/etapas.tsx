"use client";

import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
	type Ator,
	type CriativoParaRegra,
	type EtapaTarefa,
	motivoParaNaoMoverTarefa,
	rotuloDaEtapa,
} from "@/lib/fluxo";
import { cn } from "@/lib/utils";
import * as acoes from "../acoes";

type Props = {
	id: string;
	etapas: EtapaTarefa[];
	etapa: number;
	eu: Ator;
	regra: CriativoParaRegra;
	editavel: boolean;
	versao?: number;
};

/** Regras e ação de mover uma tarefa (usado na faixa de etapas e na caixa Etapa). */
export function useEtapas({ id, etapas, etapa, eu, regra, editavel, versao }: Props) {
	const router = useRouter();
	const [movendo, iniciar] = useTransition();
	const concluida = etapa >= etapas.length;
	const motivo = (para: number) =>
		editavel ? motivoParaNaoMoverTarefa(eu, { ...regra, etapas, etapa }, para) : "Tarefa só para consulta.";
	const proxima = etapa + 1;
	const rotuloPrincipal = concluida
		? null
		: proxima >= etapas.length
			? "Concluir tarefa"
			: etapas[proxima]?.aprovacao
				? `Enviar ${versao ? `v${versao} ` : ""}para aprovação`
				: `Avançar para ${etapas[proxima]?.nome}`;
	function mover(para: number) {
		iniciar(async () => {
			const r = await acoes.moverTarefa(id, para);
			if (!r.ok) return void toast.error(r.erro);
			toast(`Foi para ${r.dados.etapa}`);
			router.refresh();
		});
	}
	return { concluida, motivo, proxima, rotuloPrincipal, mover, movendo };
}

/** Faixa com as etapas da tarefa: cada uma é um atalho; o botão leva para a próxima. */
export function FaixaDeEtapas(props: Props) {
	const { etapas, etapa } = props;
	const e = useEtapas(props);
	const [editando, setEditando] = useState(false);
	const motivoPrincipal = e.concluida ? null : e.motivo(e.proxima);
	const gestao = props.eu.perfil === "direcao" || props.eu.perfil === "gestor";
	const podeEditar = props.editavel && (gestao || props.regra.responsavelId === props.eu.membroId);
	return (
		<div className="mt-3 flex flex-col gap-3">
			<div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FAFAF9] py-2 pr-2.5 pl-3.5">
				<span className="font-semibold text-texto-3 text-xs">{e.concluida ? "Concluída" : "Etapas"}</span>
				<span aria-hidden className="text-suave">
					›
				</span>
				{[...etapas, { id: "__fim", nome: "Concluída", aprovacao: false }].map((et, i) => {
					const atual = i === etapa;
					const m = atual ? null : e.motivo(i);
					return (
						<button
							key={et.id}
							type="button"
							aria-current={atual ? "step" : undefined}
							disabled={atual || !!m || e.movendo}
							title={m && !atual ? m : `Atalho para ${et.nome}`}
							onClick={() => e.mover(i)}
							className={cn(
								"inline-flex h-[30px] items-center gap-1.5 rounded-full border px-3 text-xs disabled:cursor-default",
								atual ? "border-destaque bg-cartao font-semibold" : "border-transparent",
								i > etapa ? "text-suave" : "text-texto",
								!atual && !m && "hover:bg-cartao",
							)}
						>
							{i < etapa && <Check className="size-3" strokeWidth={3} aria-hidden />}
							{et.nome}
							{et.aprovacao && <span className="text-suave">(portal)</span>}
						</button>
					);
				})}
				{podeEditar && (
					<button
						type="button"
						onClick={() => setEditando(true)}
						className="inline-flex h-[30px] items-center gap-1 rounded-full px-2.5 text-destaque text-xs hover:bg-cartao"
					>
						<Pencil className="size-3" aria-hidden /> Editar etapas
					</button>
				)}
				<span className="flex-1" />
				{e.rotuloPrincipal && !motivoPrincipal && (
					<Button size="sm" variant="outline" onClick={() => e.mover(e.proxima)} disabled={e.movendo} className="h-8">
						{e.rotuloPrincipal}
					</Button>
				)}
			</div>
			{e.rotuloPrincipal && motivoPrincipal && (
				<p className="text-[13px] text-texto-3">
					<strong className="font-semibold">{e.rotuloPrincipal}:</strong> {motivoPrincipal}
				</p>
			)}
			{editando && <EditarEtapas id={props.id} etapas={etapas} etapa={etapa} fechar={() => setEditando(false)} />}
		</div>
	);
}

/** Botão principal e caixa "Etapa" do painel lateral. */
export function CaixaDeEtapa(props: Props) {
	const { etapas, etapa } = props;
	const e = useEtapas(props);
	const motivoPrincipal = e.concluida ? null : e.motivo(e.proxima);
	const motivoAtalho = e.motivo(etapa === 0 ? 1 : 0);
	return (
		<>
			{e.rotuloPrincipal && !motivoPrincipal && (
				<Button onClick={() => e.mover(e.proxima)} disabled={e.movendo} className="h-12">
					{e.rotuloPrincipal}
				</Button>
			)}
			<label htmlFor="etapa-tarefa" className="mt-1.5 flex flex-col gap-1.5 font-medium text-texto-3 text-xs">
				Etapa
				<Select
					id="etapa-tarefa"
					value={String(etapa)}
					disabled={!!motivoAtalho || e.movendo}
					onChange={(ev) => e.mover(Number(ev.target.value))}
				>
					{[...etapas.map((_, i) => i), etapas.length].map((i) => (
						<option key={i} value={i}>
							{rotuloDaEtapa(etapas, i)}
						</option>
					))}
				</Select>
			</label>
			{motivoAtalho && <p className="text-suave text-xs">{motivoAtalho}</p>}
		</>
	);
}

/** Renomear, tirar, incluir e reordenar as etapas; marcar qual é a aprovação do cliente (vai ao portal). */
function EditarEtapas({
	id,
	etapas: iniciais,
	etapa,
	fechar,
}: {
	id: string;
	etapas: EtapaTarefa[];
	etapa: number;
	fechar: () => void;
}) {
	const router = useRouter();
	const [etapas, setEtapas] = useState(iniciais);
	const [erro, setErro] = useState<string | null>(null);
	const [salvando, iniciar] = useTransition();
	const muda = (i: number, m: Partial<EtapaTarefa>) =>
		setEtapas((l) => l.map((x, j) => (j === i ? { ...x, ...m } : x)));
	const mover = (i: number, d: -1 | 1) =>
		setEtapas((l) => {
			const n = [...l];
			const [x] = n.splice(i, 1);
			if (x) n.splice(i + d, 0, x);
			return n;
		});
	const atualId = iniciais[etapa]?.id;

	function salvar(ev: React.FormEvent) {
		ev.preventDefault();
		setErro(null);
		iniciar(async () => {
			const r = await acoes.salvarEtapas(id, etapas);
			if (!r.ok) return setErro(r.erro);
			toast("Etapas salvas");
			fechar();
			router.refresh();
		});
	}

	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent className="max-w-lg">
				<form onSubmit={salvar} className="flex flex-col gap-4">
					<DialogTitle>Etapas da tarefa</DialogTitle>
					<DialogDescription>
						A tarefa anda por estas etapas, na ordem. A etapa marcada como aprovação vai para o portal do cliente.
					</DialogDescription>
					{erro && (
						<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
							{erro}
						</p>
					)}
					<ol className="flex flex-col gap-2">
						{etapas.map((et, i) => (
							<li key={et.id || `nova${i}`} className="flex items-center gap-2" data-testid="etapa-editavel">
								<span className="w-5 text-right text-suave text-xs tabular-nums">{i + 1}</span>
								<Input
									aria-label={`Nome da etapa ${i + 1}`}
									value={et.nome}
									onChange={(e) => muda(i, { nome: e.target.value })}
									required
									maxLength={40}
									className="h-9 flex-1"
								/>
								<label className="flex shrink-0 items-center gap-1.5 text-texto-2 text-xs">
									<input
										type="checkbox"
										checked={et.aprovacao}
										onChange={(e) => muda(i, { aprovacao: e.target.checked })}
									/>
									Aprovação
								</label>
								<button
									type="button"
									aria-label="Subir"
									disabled={i === 0}
									onClick={() => mover(i, -1)}
									className="rounded p-1 text-suave hover:bg-secondary disabled:opacity-30"
								>
									<ArrowUp className="size-4" />
								</button>
								<button
									type="button"
									aria-label="Descer"
									disabled={i === etapas.length - 1}
									onClick={() => mover(i, 1)}
									className="rounded p-1 text-suave hover:bg-secondary disabled:opacity-30"
								>
									<ArrowDown className="size-4" />
								</button>
								<button
									type="button"
									aria-label={`Tirar a etapa ${et.nome}`}
									disabled={etapas.length === 1}
									title={et.id === atualId ? "A tarefa está nesta etapa agora" : "Tirar"}
									onClick={() => setEtapas((l) => l.filter((_, j) => j !== i))}
									className="rounded p-1 text-suave hover:bg-erro-bg hover:text-erro disabled:opacity-30"
								>
									<Trash2 className="size-4" />
								</button>
							</li>
						))}
					</ol>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="self-start text-destaque"
						disabled={etapas.length >= 15}
						onClick={() => setEtapas((l) => [...l, { id: "", nome: "", aprovacao: false }])}
					>
						<Plus className="size-4" /> Etapa
					</Button>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						<Button type="submit" disabled={salvando}>
							{salvando ? "Salvando…" : "Salvar etapas"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
