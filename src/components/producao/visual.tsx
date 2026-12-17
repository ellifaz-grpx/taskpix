import { Inbox } from "lucide-react";
import { EtiquetaStatus } from "@/components/clientes/visual";
import {
	estaNaBandeja,
	FASES,
	type Fase,
	faseDo,
	PASSOS,
	ROTULO_FASE,
	ROTULO_TIPO,
	rotuloDoStatus,
	type StatusCliente,
	type StatusCriativo,
	type TipoCriativo,
} from "@/lib/fluxo";
import { cn } from "@/lib/utils";

/** Cores de fase (tokens do CLAUDE.md). */
export const COR_FASE: Record<Fase, { chip: string; ponto: string; texto: string }> = {
	planejamento: {
		chip: "bg-fase-planejamento-bg text-fase-planejamento",
		ponto: "bg-fase-planejamento",
		texto: "text-fase-planejamento",
	},
	captacao: { chip: "bg-fase-captacao-bg text-fase-captacao", ponto: "bg-fase-captacao", texto: "text-fase-captacao" },
	criacao: { chip: "bg-fase-criacao-bg text-fase-criacao", ponto: "bg-fase-criacao", texto: "text-fase-criacao" },
	entrega: { chip: "bg-fase-entrega-bg text-fase-entrega", ponto: "bg-fase-entrega", texto: "text-fase-entrega" },
};

/** Etiqueta do passo, na cor da fase. "· na bandeja" quando espera alguém puxar. */
export function EtiquetaPasso({
	status,
	etapa,
	comBandeja = false,
	className,
}: {
	status: StatusCriativo;
	/** Tarefa: nome da etapa no lugar do passo. */
	etapa?: string | null;
	comBandeja?: boolean;
	className?: string;
}) {
	const fase = faseDo(status);
	const c = COR_FASE[fase];
	return (
		<span
			title={`Fase: ${ROTULO_FASE[fase]}`}
			className={cn(
				"inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] font-medium text-xs",
				status === "concluido" ? "bg-secondary text-texto-3" : c.chip,
				className,
			)}
		>
			<span className={cn("size-1.5 rounded-full", status === "concluido" ? "bg-texto-3" : c.ponto)} aria-hidden />
			{etapa ?? rotuloDoStatus(status)}
			{comBandeja && estaNaBandeja(status) && <span className="font-normal">· na bandeja</span>}
		</span>
	);
}

export function EtiquetaTipo({ tipo, className }: { tipo: TipoCriativo; className?: string }) {
	return (
		<span className={cn("inline-flex rounded-md bg-secondary px-2 py-0.5 text-texto-2 text-xs", className)}>
			{ROTULO_TIPO[tipo]}
		</span>
	);
}

/** Etiqueta do cliente, só quando não é Ativo (docs/01-dominio.md → Clientes). */
export function AvisoCliente({ status, className }: { status: StatusCliente; className?: string }) {
	if (status === "ativo") return null;
	return <EtiquetaStatus status={status} className={cn("px-1.5 py-0 text-[11px]", className)} />;
}

export function LegendaFases({ className }: { className?: string }) {
	return (
		<div className={cn("flex flex-wrap gap-x-4 gap-y-1 text-suave text-xs", className)}>
			{FASES.map((f) => (
				<span key={f} className="flex items-center gap-1.5">
					<span className={cn("size-2 rounded-full", COR_FASE[f].ponto)} aria-hidden />
					{ROTULO_FASE[f]}
				</span>
			))}
		</div>
	);
}

/** Barra das 4 fases (design/Painel e Criativo): passadas em preto, a atual em destaque. */
export function BarraDeFases({
	atual,
	concluido = false,
	compacta = false,
}: {
	atual: Fase;
	concluido?: boolean;
	compacta?: boolean;
}) {
	const i = FASES.indexOf(atual);
	return (
		<ol aria-label="Fases" className="grid grid-cols-4 gap-2">
			{FASES.map((f, n) => {
				const agora = n === i && !concluido;
				return (
					<li
						key={f}
						aria-current={agora ? "step" : undefined}
						className={cn(
							"flex flex-col gap-2 text-[13px]",
							agora ? "font-semibold text-texto" : n > i ? "text-suave" : "text-texto",
						)}
					>
						<span
							className={cn(
								"block h-1 w-full rounded",
								n < i || concluido ? "bg-texto" : agora ? "bg-destaque" : "bg-borda",
							)}
						/>
						<span className="truncate">{compacta ? ROTULO_FASE[f] : `${n + 1} · ${ROTULO_FASE[f]}`}</span>
					</li>
				);
			})}
		</ol>
	);
}

export function IconeBandeja({ className }: { className?: string }) {
	return <Inbox className={cn("size-3.5", className)} aria-hidden />;
}

export const rotuloDoPasso = (s: StatusCriativo) => (s === "concluido" ? "Publicado" : PASSOS[s].rotulo);
