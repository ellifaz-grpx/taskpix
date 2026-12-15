"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Vazio } from "@/components/estados/vazio";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ItemLixeira, TipoLixeira } from "@/lib/lixeira";
import { cn } from "@/lib/utils";
import * as acoes from "./acoes";

const ROTULO: Record<TipoLixeira, string> = {
	cliente: "Cliente",
	projeto: "Projeto",
	pauta: "Pauta",
	criativo: "Criativo",
	arquivo: "Arquivo",
	contrato: "Contrato",
	contato: "Contato",
	acesso: "Senha",
	comentario: "Comentário",
	horas: "Horas",
};

/** O que mais vai junto quando se apaga de vez. */
const LEVA_JUNTO: Partial<Record<TipoLixeira, string>> = {
	cliente: " Os projetos, pautas, criativos, contratos e arquivos dele vão junto.",
	projeto: " As pautas, criativos e arquivos dele vão junto.",
	pauta: " Os criativos e arquivos dela vão junto.",
	criativo: " As versões, comentários e arquivos dele vão junto.",
};

const DIA = 86_400_000;
const dataCurta = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");

function ha(d: Date, agora: number) {
	const dias = Math.floor((agora - d.getTime()) / DIA);
	return dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`;
}

function Confirmar({
	gatilho,
	titulo,
	descricao,
	acao,
	fazer,
}: {
	gatilho: React.ReactNode;
	titulo: string;
	descricao: string;
	acao: string;
	fazer: () => void;
}) {
	return (
		<AlertDialog>
			<AlertDialogTrigger asChild>{gatilho}</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogTitle>{titulo}</AlertDialogTitle>
				<AlertDialogDescription>{descricao}</AlertDialogDescription>
				<AlertDialogFooter>
					<AlertDialogCancel>Cancelar</AlertDialogCancel>
					<AlertDialogAction className="bg-erro hover:bg-erro/90" onClick={fazer}>
						{acao}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

export function TelaLixeira({ itens, agora }: { itens: ItemLixeira[]; agora: number }) {
	const router = useRouter();
	const [filtro, setFiltro] = useState<TipoLixeira | "todos">("todos");
	const [ocupado, setOcupado] = useState<string | null>(null);
	const [, iniciar] = useTransition();

	const contagem = new Map<TipoLixeira, number>();
	for (const i of itens) contagem.set(i.tipo, (contagem.get(i.tipo) ?? 0) + 1);
	const visiveis = filtro === "todos" ? itens : itens.filter((i) => i.tipo === filtro);

	function rodar(chave: string, f: () => Promise<{ ok: true } | { ok: false; erro: string }>, ok: string) {
		setOcupado(chave);
		iniciar(async () => {
			const r = await f();
			setOcupado(null);
			if (!r.ok) return void toast.error(r.erro);
			toast(ok);
			router.refresh();
		});
	}

	return (
		<div className="mx-auto flex max-w-5xl flex-col gap-5">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h1 className="font-bold text-2xl tracking-tight">Lixeira</h1>
					<p className="mt-1 text-sm text-texto-2">
						Tudo o que foi excluído fica aqui por 30 dias e depois é apagado sozinho.
					</p>
				</div>
				{itens.length > 0 && (
					<Confirmar
						gatilho={
							<Button type="button" variant="outline" className="text-erro" disabled={!!ocupado}>
								<Trash2 className="size-4" aria-hidden /> Esvaziar lixeira
							</Button>
						}
						titulo="Esvaziar a lixeira?"
						descricao={`Os ${itens.length} itens serão apagados de vez, com os arquivos. Não dá para desfazer.`}
						acao="Esvaziar lixeira"
						fazer={() => rodar("tudo", acoes.esvaziar, "Lixeira esvaziada")}
					/>
				)}
			</div>

			{itens.length === 0 ? (
				<Vazio
					icone={Trash2}
					titulo="A lixeira está vazia"
					descricao="O que for excluído aparece aqui por 30 dias, com a opção de restaurar."
					acao={null}
				/>
			) : (
				<>
					<fieldset className="flex flex-wrap gap-2" aria-label="Filtrar por tipo">
						{(["todos", ...contagem.keys()] as const).map((t) => (
							<button
								key={t}
								type="button"
								aria-pressed={filtro === t}
								onClick={() => setFiltro(t)}
								className={cn(
									"rounded-full border px-3.5 py-1.5 text-sm",
									filtro === t ? "border-texto bg-texto font-semibold text-white" : "border-borda bg-cartao",
								)}
							>
								{t === "todos" ? `Todos · ${itens.length}` : `${ROTULO[t]} · ${contagem.get(t)}`}
							</button>
						))}
					</fieldset>

					<ul className="flex flex-col divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-cartao">
						{visiveis.map((i) => {
							const chave = `${i.tipo}:${i.id}`;
							const faltam = Math.max(0, Math.ceil((i.apagaEm.getTime() - agora) / DIA));
							return (
								<li
									key={chave}
									data-testid="item-lixeira"
									className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
								>
									<div className="flex min-w-0 flex-1 flex-col gap-1">
										<div className="flex min-w-0 items-center gap-2">
											<span className="shrink-0 rounded-md bg-fundo px-2 py-0.5 font-medium text-texto-2 text-xs">
												{ROTULO[i.tipo]}
											</span>
											<span className="truncate font-semibold">{i.nome}</span>
										</div>
										<span className="text-[13px] text-texto-3 sm:truncate">
											{[
												i.onde,
												`Excluído ${ha(i.excluidoEm, agora)}${i.por ? ` por ${i.por}` : ""}`,
												faltam === 0 ? "apaga hoje" : `apaga em ${dataCurta(i.apagaEm)} (${faltam} dias)`,
											]
												.filter(Boolean)
												.join(" · ")}
										</span>
									</div>
									<div className="flex shrink-0 gap-2">
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={!!ocupado}
											onClick={() => rodar(chave, () => acoes.restaurar(i.tipo, i.id), `${ROTULO[i.tipo]} restaurado`)}
										>
											<RotateCcw className="size-3.5" aria-hidden />
											{ocupado === chave ? "Restaurando…" : "Restaurar"}
										</Button>
										<Confirmar
											gatilho={
												<Button type="button" variant="ghost" size="sm" className="text-erro" disabled={!!ocupado}>
													<Trash2 className="size-3.5" aria-hidden /> Excluir de vez
												</Button>
											}
											titulo={`Excluir de vez "${i.nome}"?`}
											descricao={`Não dá para desfazer.${LEVA_JUNTO[i.tipo] ?? ""}`}
											acao="Excluir de vez"
											fazer={() =>
												rodar(chave, () => acoes.apagarDeVez(i.tipo, i.id), `${ROTULO[i.tipo]} excluído de vez`)
											}
										/>
									</div>
								</li>
							);
						})}
					</ul>
				</>
			)}
		</div>
	);
}
