"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Iniciais } from "@/components/clientes/visual";
import { avisarComDesfazer, Bloqueado } from "@/components/estados";
import { NovaTarefaModal } from "@/components/producao/nova-tarefa";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Campo, Textarea } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { type Fase, ROTULO_FASE } from "@/lib/fluxo";
import { dataCurta, deIso, diasEntre, isoDoDia, plural } from "@/lib/formato";
import { cn } from "@/lib/utils";
import * as acoes from "../acoes";

type Pauta = {
	id: string;
	titulo: string;
	prazo: string | null;
	status: "aguardando_direcao" | "ativa" | "concluida";
	briefing: string | null;
	excluidoEm: string | null;
	/** "Tarefas do projeto": guarda as tarefas criadas direto no projeto. Não se edita nem exclui. */
	interna: boolean;
	criativos: number;
	tipos: string[];
	responsaveis: string[];
	fase: Fase | null;
};

type Filtro = "abertas" | "atrasadas" | "concluidas" | "excluidas";

const ROTULO_TIPO: Record<string, string> = {
	reels: "Reels",
	post: "Post",
	carrossel: "Carrossel",
	stories: "Stories",
	anuncio: "Anúncio",
	tarefa: "Tarefas",
};

const FILTROS: { id: Filtro; nome: string; rotulo: string }[] = [
	{ id: "abertas", nome: "A fazer", rotulo: "a fazer" },
	{ id: "atrasadas", nome: "Atrasadas", rotulo: "atrasadas" },
	{ id: "concluidas", nome: "Concluídas", rotulo: "concluídas" },
	{ id: "excluidas", nome: "Excluídas", rotulo: "excluídas" },
];

const COR_FASE: Record<Fase, string> = {
	planejamento: "bg-fase-planejamento-bg text-fase-planejamento",
	captacao: "bg-fase-captacao-bg text-fase-captacao",
	criacao: "bg-fase-criacao-bg text-fase-criacao",
	entrega: "bg-fase-entrega-bg text-fase-entrega",
};

function Etapa({ p }: { p: Pauta }) {
	const base = "inline-flex whitespace-nowrap rounded-full px-2.5 py-[3px] font-semibold text-xs";
	if (p.excluidoEm) return <span className={cn(base, "bg-secondary text-texto-3")}>Excluída</span>;
	if (p.status === "aguardando_direcao")
		return <span className={cn(base, "bg-erro-bg text-erro")}>Aguardando a Direção</span>;
	if (p.status === "concluida") return <span className={cn(base, "bg-secondary text-texto-3")}>Concluída</span>;
	if (!p.fase) return <span className={cn(base, "bg-secondary text-suave")}>Sem criativos</span>;
	return <span className={cn(base, COR_FASE[p.fase])}>{ROTULO_FASE[p.fase]}</span>;
}

export function AbaPautas({
	projetoId,
	projetoExcluido,
	pautas,
	podeEditar,
	podeApagarDeVez,
	motivoSemPauta,
	pedeLiberacao,
	clienteInadimplente,
	pessoas,
}: {
	projetoId: string;
	/** Projeto na lixeira: nenhuma pauta dele conta como atrasada. */
	projetoExcluido: boolean;
	pautas: Pauta[];
	podeEditar: boolean;
	podeApagarDeVez: boolean;
	motivoSemPauta: string | null;
	pedeLiberacao: boolean;
	clienteInadimplente: boolean;
	pessoas: { id: string; nome: string }[];
}) {
	const router = useRouter();
	const [novaTarefa, setNovaTarefa] = useState(false);
	const [filtro, setFiltro] = useState<Filtro>("abertas");
	const [editando, setEditando] = useState<Pauta | "nova" | null>(null);
	const [apagando, setApagando] = useState<Pauta | null>(null);
	const hoje = isoDoDia(new Date());
	const atrasada = (p: Pauta) =>
		!projetoExcluido && !p.excluidoEm && p.status !== "concluida" && Boolean(p.prazo && p.prazo < hoje);
	const doFiltro: Record<Filtro, (p: Pauta) => boolean> = {
		abertas: (p) => !p.excluidoEm && p.status !== "concluida",
		atrasadas: atrasada,
		concluidas: (p) => !p.excluidoEm && p.status === "concluida",
		excluidas: (p) => Boolean(p.excluidoEm),
	};
	const visiveis = pautas.filter(doFiltro[filtro]);
	const rotulo = FILTROS.find((f) => f.id === filtro)?.rotulo;

	async function excluir(p: Pauta) {
		const r = await acoes.excluirPauta(p.id);
		if (!r.ok) return void toast.error(r.erro);
		router.refresh();
		avisarComDesfazer(`Pauta "${p.titulo}" excluída. Ela fica em Excluídas.`, () => restaurar(p, true));
	}

	async function restaurar(p: Pauta, silencioso = false) {
		const r = await acoes.restaurarPauta(p.id);
		if (!r.ok) return void toast.error(r.erro);
		if (!silencioso) toast(`Pauta "${p.titulo}" restaurada`);
		router.refresh();
	}

	const diasNaLixeira = (p: Pauta) =>
		p.excluidoEm ? Math.max(0, 30 - diasEntre(isoDoDia(new Date(p.excluidoEm)), hoje)) : 0;

	return (
		<section className="flex flex-col gap-4 rounded-2xl border border-borda bg-cartao p-4 md:p-5">
			<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				{FILTROS.map((f) => {
					const on = filtro === f.id;
					return (
						<button
							key={f.id}
							type="button"
							aria-pressed={on}
							onClick={() => setFiltro(f.id)}
							className={cn(
								"flex flex-col gap-0.5 rounded-xl border px-4 py-3 text-left",
								on ? "border-texto ring-1 ring-texto" : "border-borda",
							)}
						>
							<span
								className={cn(
									"font-bold text-[22px] tabular-nums",
									f.id === "atrasadas" && pautas.some(atrasada) && "text-erro",
								)}
							>
								{pautas.filter(doFiltro[f.id]).length}
							</span>
							<span className="text-[13px] text-texto-3">{f.nome}</span>
						</button>
					);
				})}
			</div>

			<div className="flex flex-col gap-1">
				<div className="hidden grid-cols-[minmax(0,1fr)_130px_64px_140px_80px] gap-3 px-3 py-2 text-suave text-xs md:grid">
					<span>Pauta · {rotulo}</span>
					<span>Responsável</span>
					<span>Prazo</span>
					<span>Etapa</span>
					<span className="text-right">Ações</span>
				</div>
				{visiveis.length === 0 && (
					<p className="px-3 py-8 text-center text-sm text-suave">
						{filtro === "excluidas" ? "Nada na lixeira deste projeto." : "Nenhuma pauta aqui."}
					</p>
				)}
				{visiveis.map((p) => (
					<div
						key={p.id}
						className={cn(
							"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#F0EFEC] px-3 py-3 text-sm md:grid-cols-[minmax(0,1fr)_130px_64px_140px_80px]",
							p.excluidoEm && "opacity-70",
						)}
					>
						<span className="flex min-w-0 flex-col">
							{p.excluidoEm ? (
								<span className="truncate font-semibold">{p.titulo}</span>
							) : (
								<Link href={`/pautas/${p.id}`} className="truncate font-semibold hover:text-destaque">
									{p.titulo}
								</Link>
							)}
							<span className="truncate text-suave text-xs">
								{[
									p.tipos.map((t) => ROTULO_TIPO[t]).join(", ") || null,
									p.interna ? plural(p.criativos, "tarefa", "tarefas") : plural(p.criativos, "criativo", "criativos"),
									p.prazo ? `prazo ${dataCurta(deIso(p.prazo))}` : null,
								]
									.filter(Boolean)
									.join(" · ")}
							</span>
							{p.excluidoEm && (
								<span className="text-suave text-xs">Apagada de vez em {plural(diasNaLixeira(p), "dia", "dias")}</span>
							)}
						</span>

						<span className="hidden min-w-0 items-center gap-2 text-texto-2 md:flex">
							{p.responsaveis[0] ? (
								<>
									<Iniciais nome={p.responsaveis[0]} />
									<span className="truncate">
										{p.responsaveis[0]}
										{p.responsaveis.length > 1 ? ` +${p.responsaveis.length - 1}` : ""}
									</span>
								</>
							) : (
								<span className="text-suave">—</span>
							)}
						</span>
						<span className={cn("hidden tabular-nums md:block", atrasada(p) && "font-semibold text-erro")}>
							{p.prazo ? dataCurta(deIso(p.prazo)) : "—"}
						</span>
						<span className="col-start-1 md:col-start-auto">
							<Etapa p={p} />
						</span>
						<span className="col-start-2 row-span-2 row-start-1 flex justify-end gap-1 md:col-start-auto md:row-span-1 md:row-start-auto">
							{podeEditar && !p.excluidoEm && !p.interna && (
								<>
									<button
										type="button"
										aria-label={`Editar pauta ${p.titulo}`}
										title="Editar"
										onClick={() => setEditando(p)}
										className="rounded-lg p-2 text-suave hover:bg-secondary hover:text-texto"
									>
										<Pencil className="size-4" />
									</button>
									<button
										type="button"
										aria-label={`Excluir pauta ${p.titulo}`}
										title="Excluir"
										onClick={() => excluir(p)}
										className="rounded-lg p-2 text-suave hover:bg-erro-bg hover:text-erro"
									>
										<Trash2 className="size-4" />
									</button>
								</>
							)}
							{podeEditar && p.excluidoEm && (
								<div className="flex flex-col items-end gap-1">
									<Button size="sm" variant="outline" onClick={() => restaurar(p)}>
										Restaurar
									</Button>
									{podeApagarDeVez && (
										<button type="button" onClick={() => setApagando(p)} className="text-erro text-xs hover:underline">
											Apagar de vez
										</button>
									)}
								</div>
							)}
						</span>
					</div>
				))}
			</div>

			{podeEditar &&
				(motivoSemPauta ? (
					<Bloqueado id="motivo-nova-pauta" motivo={motivoSemPauta}>
						<span className="flex gap-2">
							<Button disabled aria-describedby="motivo-nova-pauta">
								+ Nova pauta
							</Button>
							<Button variant="outline" disabled aria-describedby="motivo-nova-pauta">
								+ Nova tarefa
							</Button>
						</span>
					</Bloqueado>
				) : (
					<div className="flex flex-col gap-2">
						<span className="flex flex-wrap gap-2">
							<Button onClick={() => setEditando("nova")}>+ Nova pauta</Button>
							<Button variant="outline" onClick={() => setNovaTarefa(true)}>
								+ Nova tarefa
							</Button>
						</span>
						{clienteInadimplente && (
							<p className="text-[13px] text-texto-3">
								{pedeLiberacao
									? "Cliente inadimplente: a pauta nasce aguardando o ok da Direção."
									: "Cliente inadimplente: como você é da Direção, a pauta já nasce liberada."}
							</p>
						)}
					</div>
				))}

			{novaTarefa && <NovaTarefaModal destino={{ projetoId }} pessoas={pessoas} fechar={() => setNovaTarefa(false)} />}

			{editando && (
				<DialogoPauta
					projetoId={projetoId}
					pauta={editando === "nova" ? null : editando}
					pedeLiberacao={pedeLiberacao}
					fechar={() => setEditando(null)}
				/>
			)}

			<AlertDialog open={Boolean(apagando)} onOpenChange={(o) => !o && setApagando(null)}>
				<AlertDialogContent>
					<AlertDialogTitle>Apagar “{apagando?.titulo}” de vez?</AlertDialogTitle>
					<AlertDialogDescription>
						A pauta, os criativos e os arquivos dela somem para sempre. Não dá para desfazer.
					</AlertDialogDescription>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancelar</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive hover:bg-destructive/90"
							onClick={async () => {
								if (!apagando) return;
								const r = await acoes.apagarPautaDeVez(apagando.id);
								if (!r.ok) return void toast.error(r.erro);
								toast("Pauta apagada de vez");
								router.refresh();
							}}
						>
							Apagar de vez
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</section>
	);
}

export function DialogoPauta({
	projetoId,
	pauta,
	pedeLiberacao,
	fechar,
}: {
	projetoId: string;
	pauta: Pick<Pauta, "id" | "titulo" | "prazo" | "briefing"> | null;
	pedeLiberacao: boolean;
	fechar: () => void;
}) {
	const uid = useId();
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [erro, setErro] = useState<string | null>(null);
	const [d, setD] = useState({
		titulo: pauta?.titulo ?? "",
		prazo: pauta?.prazo ?? "",
		briefing: pauta?.briefing ?? "",
		motivoLiberacao: "",
	});
	const muda = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));

	function salvar(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setErro(null);
		const quem = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
		const pedirLiberacao = quem?.value !== "rascunho";
		iniciar(async () => {
			if (pauta) {
				const r = await acoes.editarPauta(pauta.id, d);
				if (!r.ok) return setErro(r.erro);
				toast("Pauta salva");
			} else {
				const r = await acoes.criarPauta(projetoId, { ...d, pedirLiberacao });
				if (!r.ok) return setErro(r.erro);
				toast(
					r.dados.status === "aguardando_direcao"
						? r.dados.pediu
							? "Pauta criada. A Direção foi avisada e ela começa depois do ok."
							: "Rascunho salvo. Peça o ok da Direção na tela da pauta quando quiser."
						: "Pauta criada",
				);
			}
			fechar();
			router.refresh();
		});
	}

	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent>
				<form onSubmit={salvar} className="flex flex-col gap-4">
					<DialogTitle>{pauta ? "Editar pauta" : "Nova pauta"}</DialogTitle>
					<DialogDescription>
						{pauta ? "Título, prazo e briefing da pauta." : "A pauta nasce vazia. Os criativos entram depois."}
					</DialogDescription>
					{erro && (
						<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
							{erro}
						</p>
					)}
					<Campo rotulo="Título" htmlFor={`${uid}t`}>
						<Input
							id={`${uid}t`}
							required
							autoFocus
							placeholder="Ex.: Conteúdo de janeiro"
							value={d.titulo}
							onChange={(e) => muda("titulo", e.target.value)}
						/>
					</Campo>
					<Campo rotulo="Prazo" htmlFor={`${uid}p`}>
						<Input id={`${uid}p`} type="date" value={d.prazo} onChange={(e) => muda("prazo", e.target.value)} />
					</Campo>
					<Campo rotulo="Briefing" htmlFor={`${uid}b`}>
						<Textarea
							id={`${uid}b`}
							placeholder="O que esta pauta precisa entregar"
							value={d.briefing}
							onChange={(e) => muda("briefing", e.target.value)}
						/>
					</Campo>
					{!pauta && pedeLiberacao && (
						<Campo
							rotulo="Pedido para a Direção"
							htmlFor={`${uid}m`}
							dica="Cliente inadimplente: a pauta só começa depois do ok da Direção."
						>
							<Textarea
								id={`${uid}m`}
								className="min-h-16"
								placeholder="Por que esta pauta precisa sair agora (opcional)"
								value={d.motivoLiberacao}
								onChange={(e) => muda("motivoLiberacao", e.target.value)}
							/>
						</Campo>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						{!pauta && pedeLiberacao && (
							<Button type="submit" name="modo" value="rascunho" variant="outline" disabled={salvando}>
								Só salvar rascunho
							</Button>
						)}
						<Button type="submit" disabled={salvando}>
							{salvando ? "Salvando…" : pauta ? "Salvar pauta" : pedeLiberacao ? "Criar e pedir ok" : "Criar pauta"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
