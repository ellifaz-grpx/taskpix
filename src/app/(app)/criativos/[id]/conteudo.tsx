"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/criativos/acoes";
import { Textarea } from "@/components/ui/campos";
import { Input } from "@/components/ui/input";
import type { DadosConteudoCriativo } from "@/lib/esquemas";
import { abasDoTipo, blocoNovo, type TipoCriativo } from "@/lib/fluxo";
import { dataCurta } from "@/lib/formato";
import { cn } from "@/lib/utils";
import type { Versao } from "./previa";

type Bloco = { rotulo: string; texto: string; nota: string; gravado?: boolean };
type Item = { item: string; feito: boolean };

export function useSalvarCriativo(criativoId: string) {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	return {
		salvando,
		salvar: (dados: DadosConteudoCriativo, aviso?: string) =>
			iniciar(async () => {
				const r = await acoes.salvarConteudo(criativoId, dados);
				if (!r.ok) return void toast.error(r.erro);
				if (aviso) toast(aviso);
				router.refresh();
			}),
	};
}

/** Abas Roteiro/Copy, Edição/Design e Legenda (mudam de nome conforme o formato). */
export function AbasDoCriativo({
	criativoId,
	tipo,
	blocos: blocosIniciais,
	checklist: checklistInicial,
	legenda: legendaInicial,
	roteiro: roteiroInicial = "",
	versoes,
	versaoId,
	ajustesPorVersao,
	escolherVersao,
	editavel,
}: {
	criativoId: string;
	tipo: TipoCriativo;
	blocos: Bloco[];
	checklist: Item[];
	legenda: string;
	/** Tarefa: o briefing dela (texto livre). */
	roteiro?: string;
	versoes: Versao[];
	versaoId: string | null;
	ajustesPorVersao: Map<string, number>;
	escolherVersao: (id: string) => void;
	editavel: boolean;
}) {
	const nomes = abasDoTipo(tipo);
	const [aba, setAba] = useState<"roteiro" | "edicao" | "legenda">("roteiro");
	const s = useSalvarCriativo(criativoId);
	const [blocos, setBlocos] = useState(blocosIniciais);
	// Blocos não têm id no banco: chaves locais para o React não perder o foco ao digitar.
	const seq = useRef(0);
	const [chaves, setChaves] = useState(() => blocosIniciais.map(() => `b${seq.current++}`));
	const [checklist, setChecklist] = useState(checklistInicial);
	const [legenda, setLegenda] = useState(legendaInicial);
	const [briefing, setBriefing] = useState(roteiroInicial);
	const tarefa = tipo === "tarefa";
	const [novoItem, setNovoItem] = useState("");

	const mudarBloco = (i: number, k: "rotulo" | "texto" | "nota", v: string) =>
		setBlocos((l) => l.map((b, j) => (j === i ? { ...b, [k]: v } : b)));
	const salvarBlocos = (l = blocos) => JSON.stringify(l) !== JSON.stringify(blocosIniciais) && s.salvar({ blocos: l });
	const salvarChecklist = (l: Item[]) => {
		setChecklist(l);
		s.salvar({ checklist: l });
	};
	const primeiraLinha = legenda.split("\n")[0] ?? "";
	const hashtags = [...new Set(legenda.match(/#[\p{L}\d_]+/gu) ?? [])];

	return (
		<section className="flex min-w-0 flex-[1_1_360px] flex-col gap-5">
			<div role="tablist" className="flex gap-0.5 self-start rounded-[10px] bg-secondary p-[3px]">
				{(tarefa ? (["roteiro", "edicao"] as const) : (["roteiro", "edicao", "legenda"] as const)).map((a) => (
					<button
						key={a}
						type="button"
						role="tab"
						aria-selected={aba === a}
						onClick={() => setAba(a)}
						className={cn(
							"h-[34px] rounded-lg px-4 text-[13px]",
							aba === a ? "bg-cartao font-semibold shadow-xs" : "text-texto-2",
						)}
					>
						{nomes[a]}
					</button>
				))}
			</div>

			{aba === "roteiro" && (
				<div className="flex flex-col gap-2">
					{tarefa && (
						<label className="mb-3 flex flex-col gap-1.5">
							<span className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">Briefing</span>
							<textarea
								aria-label="Briefing da tarefa"
								value={briefing}
								readOnly={!editavel}
								onChange={(e) => setBriefing(e.target.value)}
								onBlur={() => briefing !== roteiroInicial && s.salvar({ roteiro: briefing })}
								rows={6}
								placeholder="O que precisa ser feito, para quem, referências, o que o cliente espera…"
								className="w-full resize-y rounded-[10px] border border-[#F0EFEC] bg-cartao px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-destaque-claro"
							/>
						</label>
					)}
					{tarefa && <span className="font-semibold text-suave text-xs uppercase tracking-[0.06em]">Textos</span>}
					{blocos.length === 0 && (
						<p className="text-sm text-suave">
							{tarefa
								? "Blocos de texto da tarefa (ex.: textos de cada página do site, conceito da marca)."
								: tipo === "reels" || tipo === "stories"
									? "Divida o roteiro em cenas, com o tempo de cada uma e o texto na tela."
									: tipo === "carrossel"
										? "Escreva o texto de cada tela do carrossel."
										: "Escreva o título, o apoio e a chamada da arte."}
						</p>
					)}
					{blocos.map((b, i) => (
						<div
							key={chaves[i]}
							className="group grid grid-cols-[88px_minmax(0,1fr)_auto] gap-3 rounded-[10px] border border-[#F0EFEC] px-3.5 py-3"
						>
							<input
								aria-label="Tempo ou tela"
								value={b.rotulo}
								readOnly={!editavel}
								onChange={(e) => mudarBloco(i, "rotulo", e.target.value)}
								onBlur={() => salvarBlocos()}
								className="min-w-0 bg-transparent font-semibold text-texto-3 text-xs tabular-nums outline-none"
							/>
							<span className="flex min-w-0 flex-col gap-1">
								<textarea
									aria-label="Texto"
									rows={1}
									value={b.texto}
									readOnly={!editavel}
									onChange={(e) => mudarBloco(i, "texto", e.target.value)}
									onBlur={() => salvarBlocos()}
									placeholder="O que acontece / o que está escrito"
									className="field-sizing-content resize-none bg-transparent font-medium text-sm outline-none placeholder:text-suave"
								/>
								<input
									aria-label="Nota"
									value={b.nota}
									readOnly={!editavel}
									onChange={(e) => mudarBloco(i, "nota", e.target.value)}
									onBlur={() => salvarBlocos()}
									placeholder={tipo === "carrossel" ? "Visual: …" : "Texto na tela: …"}
									className="bg-transparent text-[13px] text-suave outline-none placeholder:text-suave/60"
								/>
							</span>
							{editavel && (
								<button
									type="button"
									onClick={() => {
										const l = blocos.filter((_, j) => j !== i);
										setChaves((k) => k.filter((_, j) => j !== i));
										setBlocos(l);
										salvarBlocos(l);
									}}
									aria-label="Tirar este bloco"
									className="self-start rounded-md p-1 text-suave opacity-0 hover:bg-erro-bg hover:text-erro group-hover:opacity-100 focus:opacity-100"
								>
									<Trash2 className="size-3.5" />
								</button>
							)}
						</div>
					))}
					{editavel && (
						<button
							type="button"
							onClick={() => {
								setChaves((k) => [...k, `b${seq.current++}`]);
								setBlocos((l) => [...l, { rotulo: blocoNovo(tipo, l.length).rotulo, texto: "", nota: "" }]);
							}}
							className="self-start py-1.5 font-semibold text-destaque text-sm"
						>
							{blocoNovo(tipo, blocos.length).botao}
						</button>
					)}
				</div>
			)}

			{aba === "edicao" && (
				<div className="flex flex-col gap-6">
					<div className="flex flex-col gap-2">
						<h2 className="mb-1 font-semibold text-suave text-xs uppercase tracking-[0.06em]">Versões</h2>
						{versoes.length === 0 && (
							<p className="text-sm text-suave">Nenhuma versão ainda. Use “+ Versão” embaixo da prévia.</p>
						)}
						{[...versoes].reverse().map((v, i) => {
							const ajustes = ajustesPorVersao.get(v.id) ?? 0;
							const ultima = i === 0;
							return (
								<button
									key={v.id}
									type="button"
									onClick={() => escolherVersao(v.id)}
									className={cn(
										"grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 rounded-[10px] border px-3.5 py-3 text-left text-sm",
										v.id === versaoId ? "border-destaque-claro" : "border-[#F0EFEC]",
									)}
								>
									<span className="font-semibold">v{v.numero}</span>
									<span className="flex min-w-0 flex-col">
										<span className="truncate">{v.oQueMudou}</span>
										<span className="text-suave text-xs">
											{v.por} · {dataCurta(new Date(v.enviadaEm))}
										</span>
									</span>
									<span
										className={cn(
											"rounded-full px-2 py-0.5 text-xs",
											ultima ? "bg-aviso-bg text-aviso" : "bg-secondary text-texto-2",
										)}
									>
										{ultima ? "Em revisão" : `${ajustes} ${ajustes === 1 ? "ajuste" : "ajustes"}`}
									</span>
								</button>
							);
						})}
					</div>
					<div className="flex flex-col gap-2.5">
						<h2 className="mb-0.5 font-semibold text-suave text-xs uppercase tracking-[0.06em]">
							Checklist de entrega · {checklist.filter((k) => k.feito).length}/{checklist.length}
						</h2>
						{checklist.map((k, i) => (
							<label key={k.item} className="group flex items-center gap-3 text-sm text-texto-2">
								<input
									type="checkbox"
									checked={k.feito}
									disabled={!editavel}
									onChange={() => salvarChecklist(checklist.map((x, j) => (j === i ? { ...x, feito: !x.feito } : x)))}
									className="size-[18px] accent-destaque"
								/>
								<span className={cn("flex-1", k.feito && "text-suave line-through")}>{k.item}</span>
								{editavel && (
									<button
										type="button"
										onClick={(e) => {
											e.preventDefault();
											salvarChecklist(checklist.filter((_, j) => j !== i));
										}}
										aria-label={`Tirar "${k.item}" do checklist`}
										className="rounded-md p-1 text-suave opacity-0 hover:text-erro group-hover:opacity-100 focus:opacity-100"
									>
										<Trash2 className="size-3.5" />
									</button>
								)}
							</label>
						))}
						{editavel && (
							<form
								onSubmit={(e) => {
									e.preventDefault();
									if (!novoItem.trim() || checklist.some((k) => k.item === novoItem.trim())) return setNovoItem("");
									salvarChecklist([...checklist, { item: novoItem.trim(), feito: false }]);
									setNovoItem("");
								}}
								className="flex items-center gap-2"
							>
								<Plus className="size-4 text-suave" aria-hidden />
								<Input
									aria-label="Novo item do checklist"
									value={novoItem}
									onChange={(e) => setNovoItem(e.target.value)}
									placeholder="Adicionar item"
									className="h-9 border-transparent px-1 shadow-none"
								/>
							</form>
						)}
					</div>
				</div>
			)}

			{aba === "legenda" && (
				<div className="flex flex-col gap-3">
					<label htmlFor="legenda" className="font-medium text-[13px] text-texto-2">
						Legenda do post
					</label>
					<Textarea
						id="legenda"
						rows={8}
						value={legenda}
						maxLength={2200}
						readOnly={!editavel}
						onChange={(e) => setLegenda(e.target.value)}
						onBlur={() => legenda !== legendaInicial && s.salvar({ legenda })}
						placeholder="Escreva a legenda. A primeira linha é o que aparece antes do “mais”."
						className="text-sm leading-relaxed"
					/>
					<div className="flex justify-between text-suave text-xs">
						<span className={cn(primeiraLinha.length > 125 && "text-aviso")}>
							Primeira linha: {primeiraLinha.length} de até 125 caracteres
						</span>
						<span className="tabular-nums">{legenda.length.toLocaleString("pt-BR")} / 2.200</span>
					</div>
					<div className="flex flex-wrap gap-1.5">
						{hashtags.map((h) => (
							<span key={h} className="rounded-full bg-destaque-bg px-2.5 py-1 text-[13px] text-fase-entrega">
								{h}
							</span>
						))}
						{editavel && (
							<button
								type="button"
								onClick={() => {
									const l = `${legenda.trimEnd()}${legenda.trim() ? (hashtags.length ? " " : "\n\n") : ""}#`;
									setLegenda(l);
									requestAnimationFrame(() => {
										const el = document.getElementById("legenda") as HTMLTextAreaElement | null;
										el?.focus();
										el?.setSelectionRange(l.length, l.length);
									});
								}}
								className="rounded-full border border-input border-dashed px-2.5 py-1 text-[13px] text-texto-3"
							>
								+ Hashtag
							</button>
						)}
					</div>
				</div>
			)}
			{s.salvando && <p className="text-suave text-xs">Salvando…</p>}
		</section>
	);
}
