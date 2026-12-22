import type { StatusCliente } from "@/lib/fluxo";
import { iniciais } from "@/lib/formato";
import { ROTULO_SAUDE, type Saude } from "@/lib/saude";
import { ROTULO_STATUS_CLIENTE } from "@/lib/status-cliente";
import { cn } from "@/lib/utils";

const COR_STATUS: Record<StatusCliente, { fundo: string; texto: string; ponto: string }> = {
	ativo: { fundo: "bg-cliente-ativo-bg", texto: "text-cliente-ativo", ponto: "bg-cliente-ativo-ponto" },
	inadimplente: {
		fundo: "bg-cliente-inadimplente-bg",
		texto: "text-cliente-inadimplente",
		ponto: "bg-cliente-inadimplente-ponto",
	},
	bloqueado: { fundo: "bg-cliente-bloqueado-bg", texto: "text-cliente-bloqueado", ponto: "bg-cliente-bloqueado-ponto" },
	alerta: { fundo: "bg-cliente-alerta-bg", texto: "text-cliente-alerta", ponto: "bg-cliente-alerta-ponto" },
	arquivado: { fundo: "bg-cliente-arquivado-bg", texto: "text-cliente-arquivado", ponto: "bg-cliente-arquivado-ponto" },
};

export function EtiquetaStatus({ status, className }: { status: StatusCliente; className?: string }) {
	const c = COR_STATUS[status];
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] font-semibold text-xs",
				c.fundo,
				c.texto,
				className,
			)}
		>
			<span className={cn("size-1.5 rounded-full", c.ponto)} aria-hidden />
			{ROTULO_STATUS_CLIENTE[status]}
		</span>
	);
}

export const COR_SAUDE: Record<Saude, string> = {
	em_risco: "text-erro",
	atencao: "text-aviso",
	no_prazo: "text-cliente-ativo",
	concluido: "text-suave",
};

const FUNDO_SAUDE: Record<Saude, string> = {
	em_risco: "bg-erro-bg text-erro",
	atencao: "bg-aviso-bg text-aviso",
	no_prazo: "bg-cliente-ativo-bg text-cliente-ativo",
	concluido: "bg-secondary text-texto-3",
};

export function TextoSaude({ saude }: { saude: Saude | null }) {
	if (!saude) return <span className="font-semibold text-[#A8A29E] text-xs">—</span>;
	return <span className={cn("font-semibold text-xs", COR_SAUDE[saude])}>{ROTULO_SAUDE[saude]}</span>;
}

export function SeloSaude({ saude, className }: { saude: Saude; className?: string }) {
	return (
		<span
			className={cn("inline-flex rounded-full px-2.5 py-[3px] font-semibold text-xs", FUNDO_SAUDE[saude], className)}
		>
			{ROTULO_SAUDE[saude]}
		</span>
	);
}

/** No lugar da saúde: o que está na lixeira não tem prazo nem risco. */
export function SeloNaLixeira({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				"inline-flex whitespace-nowrap rounded-full bg-secondary px-2.5 py-[3px] font-semibold text-texto-3 text-xs",
				className,
			)}
		>
			Na lixeira
		</span>
	);
}

const CORES_LOGO = [
	"bg-[#CCFBF1] text-[#115E59]",
	"bg-[#EDE9FE] text-[#5B21B6]",
	"bg-[#FFEDD5] text-[#9A3412]",
	"bg-[#DBEAFE] text-[#1E40AF]",
	"bg-[#FCE7F3] text-[#9D174D]",
	"bg-[#F5F5F4] text-[#44403C]",
];

/** Cor estável por nome. */
const corDe = (nome: string) => CORES_LOGO[[...nome].reduce((a, c) => a + c.charCodeAt(0), 0) % CORES_LOGO.length];

export function LogoCliente({
	nome,
	logoUrl,
	tamanho = 40,
	className,
}: {
	nome: string;
	logoUrl?: string | null;
	tamanho?: number;
	className?: string;
}) {
	const estilo = { width: tamanho, height: tamanho };
	if (logoUrl) {
		return (
			// biome-ignore lint/performance/noImgElement: logo vem como data URL redimensionada
			<img
				src={logoUrl}
				alt=""
				style={estilo}
				className={cn("flex-none rounded-[10px] border border-borda bg-cartao object-contain p-1", className)}
			/>
		);
	}
	return (
		<span
			style={estilo}
			aria-hidden
			className={cn(
				"flex flex-none items-center justify-center rounded-[10px] font-bold text-[13px]",
				corDe(nome),
				className,
			)}
		>
			{iniciais(nome)}
		</span>
	);
}

export function Iniciais({ nome, className }: { nome: string; className?: string }) {
	return (
		<span
			title={nome}
			className={cn(
				"flex size-6 flex-none items-center justify-center rounded-full bg-destaque-claro font-semibold text-[11px] text-destaque-escuro",
				className,
			)}
		>
			{iniciais(nome)}
		</span>
	);
}

export const COR_PONTO_SAUDE: Record<Saude, string> = {
	em_risco: "bg-cliente-inadimplente-ponto",
	atencao: "bg-cliente-alerta-ponto",
	no_prazo: "bg-cliente-ativo-ponto",
	concluido: "bg-cliente-arquivado-ponto",
};
