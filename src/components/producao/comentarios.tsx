"use client";

import { ArrowUp, Check, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Iniciais } from "@/components/clientes/visual";
import { quandoPassado } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type Pessoa = { id: string; nome: string };

export type ComentarioTela = {
	id: string;
	texto: string;
	autor: string;
	autorId: string | null;
	criadoEm: string;
	resolvido?: boolean;
	ancora?: string | null;
	irPara?: () => void;
};

/** Destaca as menções (@Nome) no texto. Com o grupo no split, as menções ficam nas posições ímpares. */
function comMencoes(texto: string, pessoas: Pessoa[]) {
	const nomes = pessoas.map((p) => p.nome).sort((a, b) => b.length - a.length);
	if (!nomes.length) return texto;
	const re = new RegExp(`(@(?:${nomes.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}))`);
	return texto.split(re).map((parte, i) =>
		i % 2 === 1 ? (
			// biome-ignore lint/suspicious/noArrayIndexKey: partes fixas do mesmo texto
			<strong key={i} className="font-semibold text-destaque">
				{parte}
			</strong>
		) : (
			parte
		),
	);
}

export function ListaDeComentarios({
	comentarios,
	pessoas,
	euId,
	podeModerar,
	resolver,
	excluir,
	vazio = "Nenhum comentário ainda.",
	limite,
}: {
	comentarios: ComentarioTela[];
	pessoas: Pessoa[];
	euId: string;
	podeModerar: boolean;
	resolver?: (id: string, resolvido: boolean) => void;
	excluir?: (id: string) => void;
	vazio?: string;
	limite?: number;
}) {
	const lista = limite ? comentarios.slice(-limite) : comentarios;
	if (!lista.length) return <p className="text-[13px] text-suave">{vazio}</p>;
	return (
		<ul className="flex flex-col gap-3.5">
			{lista.map((c) => (
				<li key={c.id} className={cn("group flex gap-2.5 text-[13px]", c.resolvido && "opacity-60")}>
					{c.ancora ? (
						<button
							type="button"
							onClick={c.irPara}
							title="Ir para este ponto"
							className="h-6 shrink-0 rounded-md bg-aviso-bg px-2 font-semibold text-aviso text-xs tabular-nums"
						>
							{c.ancora}
						</button>
					) : (
						<Iniciais nome={c.autor} className="size-[26px] shrink-0 text-[11px]" />
					)}
					<p className="min-w-0 flex-1 text-texto-2 leading-normal">
						<strong className="font-semibold text-texto">{c.autor}</strong>{" "}
						<span className="text-suave">· {quandoPassado(new Date(c.criadoEm))}</span>
						{c.resolvido && <span className="text-suave"> · resolvido</span>}
						<br />
						<span className="whitespace-pre-wrap break-words">{comMencoes(c.texto, pessoas)}</span>
					</p>
					<span className="flex shrink-0 items-start gap-0.5 opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
						{resolver && (
							<button
								type="button"
								onClick={() => resolver(c.id, !c.resolvido)}
								aria-label={c.resolvido ? "Reabrir" : "Marcar como resolvido"}
								title={c.resolvido ? "Reabrir" : "Marcar como resolvido"}
								className="rounded-md p-1 text-suave hover:bg-destaque-bg hover:text-destaque"
							>
								<Check className="size-3.5" />
							</button>
						)}
						{excluir && (c.autorId === euId || podeModerar) && (
							<button
								type="button"
								onClick={() => excluir(c.id)}
								aria-label="Apagar comentário"
								title="Apagar comentário"
								className="rounded-md p-1 text-suave hover:bg-erro-bg hover:text-erro"
							>
								<Trash2 className="size-3.5" />
							</button>
						)}
					</span>
				</li>
			))}
		</ul>
	);
}

/** Campo de comentário com @menção (lista as pessoas ativas). */
export function CaixaDeComentario({
	pessoas,
	enviar,
	placeholder = "Comentar… use @ para mencionar",
	prefixo,
	desativado,
}: {
	pessoas: Pessoa[];
	enviar: (texto: string, mencoes: string[]) => Promise<boolean>;
	placeholder?: string;
	prefixo?: React.ReactNode;
	desativado?: string | null;
}) {
	const [texto, setTexto] = useState("");
	const [busca, setBusca] = useState<string | null>(null);
	const [marcado, setMarcado] = useState(0);
	const [enviando, iniciar] = useTransition();
	const ref = useRef<HTMLTextAreaElement>(null);
	const opcoes =
		busca === null ? [] : pessoas.filter((p) => p.nome.toLowerCase().startsWith(busca.toLowerCase())).slice(0, 6);

	function mudou(v: string) {
		setTexto(v);
		const pos = ref.current?.selectionStart ?? v.length;
		const m = /(^|\s)@([\p{L}]*)$/u.exec(v.slice(0, pos));
		setBusca(m ? (m[2] ?? "") : null);
		setMarcado(0);
	}

	function escolher(p: Pessoa) {
		const el = ref.current;
		const pos = el?.selectionStart ?? texto.length;
		const antes = texto.slice(0, pos).replace(/@([\p{L}]*)$/u, `@${p.nome} `);
		const novo = antes + texto.slice(pos);
		setTexto(novo);
		setBusca(null);
		requestAnimationFrame(() => {
			el?.focus();
			el?.setSelectionRange(antes.length, antes.length);
		});
	}

	function mandar() {
		const t = texto.trim();
		if (!t || enviando) return;
		const mencoes = pessoas.filter((p) => t.includes(`@${p.nome}`)).map((p) => p.id);
		iniciar(async () => {
			if (await enviar(t, mencoes)) setTexto("");
		});
	}

	if (desativado) return <p className="text-[13px] text-texto-3">{desativado}</p>;

	return (
		<div className="relative">
			<div className="flex items-end gap-1.5 rounded-[10px] border border-input py-1 pr-1 pl-3 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
				{prefixo && <span className="shrink-0 self-center">{prefixo}</span>}
				<label className="sr-only" htmlFor="comentario">
					Comentário
				</label>
				<textarea
					id="comentario"
					ref={ref}
					rows={1}
					value={texto}
					onChange={(e) => mudou(e.target.value)}
					onKeyDown={(e) => {
						if (opcoes.length) {
							if (e.key === "ArrowDown") {
								e.preventDefault();
								setMarcado((m) => (m + 1) % opcoes.length);
								return;
							}
							if (e.key === "ArrowUp") {
								e.preventDefault();
								setMarcado((m) => (m - 1 + opcoes.length) % opcoes.length);
								return;
							}
							if (e.key === "Enter" || e.key === "Tab") {
								e.preventDefault();
								escolher(opcoes[marcado] as Pessoa);
								return;
							}
							if (e.key === "Escape") return setBusca(null);
						}
						if (e.key === "Enter" && !e.shiftKey) {
							e.preventDefault();
							mandar();
						}
					}}
					placeholder={placeholder}
					className="field-sizing-content max-h-40 min-h-8 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-[13px] outline-none placeholder:text-suave"
				/>
				<button
					type="button"
					onClick={mandar}
					disabled={!texto.trim() || enviando}
					aria-label="Enviar comentário"
					className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-texto text-white disabled:opacity-40"
				>
					<ArrowUp className="size-3.5" strokeWidth={2.4} />
				</button>
			</div>
			{opcoes.length > 0 && (
				<ul
					aria-label="Mencionar"
					className="absolute bottom-full left-0 z-20 mb-1 w-56 overflow-hidden rounded-lg border border-borda bg-cartao py-1 shadow-lg"
				>
					{opcoes.map((p, i) => (
						<li key={p.id}>
							<button
								type="button"
								onMouseDown={(e) => {
									e.preventDefault();
									escolher(p);
								}}
								className={cn(
									"flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm",
									i === marcado && "bg-secondary",
								)}
							>
								<Iniciais nome={p.nome} className="size-5 text-[10px]" />
								{p.nome}
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

/** Envia e mostra o erro como aviso. Devolve true se deu certo. */
export async function enviarComentario(
	acao: () => Promise<{ ok: true } | { ok: false; erro: string }>,
	depois?: () => void,
) {
	const r = await acao();
	if (!r.ok) {
		toast.error(r.erro);
		return false;
	}
	depois?.();
	return true;
}
