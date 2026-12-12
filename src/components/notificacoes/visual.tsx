import Link from "next/link";
import type { Evento } from "@/lib/eventos";
import { cn } from "@/lib/utils";

export type ItemNotificacao = {
	id: string;
	evento: string;
	titulo: string;
	href: string | null;
	dados: unknown;
	lidaEm: string | null;
	criadoEm: string;
};

/** Ícone e cores por evento (design/Topo.dc.html). */
const ICONE: Record<string, [string, string]> = {
	mencao: ["@", "bg-secondary text-texto-2"],
	bandeja: ["↓", "bg-fase-criacao-bg text-fase-criacao"],
	criativo_atribuido: ["→", "bg-fase-criacao-bg text-fase-criacao"],
	ajuste_cliente: ["!", "bg-[#FFF7ED] text-[#9A3412]"],
	criativo_atrasado: ["!", "bg-erro-bg text-erro"],
	aprovado_cliente: ["✓", "bg-destaque-bg text-destaque"],
	liberacao_pedido: ["?", "bg-aviso-bg text-aviso"],
	liberacao_decidida: ["✓", "bg-destaque-bg text-destaque"],
	contrato_vencendo: ["$", "bg-erro-bg text-erro"],
	cliente_status: ["i", "bg-secondary text-texto-2"],
	novo_link_portal: ["↻", "bg-aviso-bg text-aviso"],
};

const FUNDO_NAO_LIDA: Partial<Record<Evento, string>> = {
	criativo_atrasado: "bg-erro-bg/60",
	ajuste_cliente: "bg-[#FFFBEB]",
};

const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export function quando(iso: string, agora = new Date()) {
	const d = new Date(iso);
	const min = Math.round((agora.getTime() - d.getTime()) / 60000);
	if (min < 1) return "agora";
	if (min < 60) return `há ${min} min`;
	if (min < 60 * 12) return `há ${Math.round(min / 60)}h`;
	const ontem = new Date(agora.getTime() - 86_400_000);
	if (dia.format(d) === dia.format(agora)) return `hoje, ${hora.format(d)}`;
	if (dia.format(d) === dia.format(ontem)) return "ontem";
	return dia.format(d).replace(".", "").replace(" de ", " ");
}

export function IconeEvento({ evento, className }: { evento: string; className?: string }) {
	const [simbolo, cor] = ICONE[evento] ?? ["•", "bg-secondary text-texto-2"];
	return (
		<span
			aria-hidden
			className={cn(
				"flex size-8 flex-none items-center justify-center rounded-full font-bold text-[13px]",
				cor,
				className,
			)}
		>
			{simbolo}
		</span>
	);
}

const ondeDe = (dados: unknown) =>
	dados && typeof dados === "object" && "onde" in dados ? String((dados as { onde: unknown }).onde) : null;

/** Uma linha de notificação: ícone, título, onde · quando e o ponto de não lida. */
export function LinhaNotificacao({
	n,
	aoAbrir,
	compacta,
}: {
	n: ItemNotificacao;
	aoAbrir?: (n: ItemNotificacao) => void;
	compacta?: boolean;
}) {
	const naoLida = !n.lidaEm;
	const onde = ondeDe(n.dados);
	const conteudo = (
		<>
			<IconeEvento evento={n.evento} className={compacta ? "size-7 text-xs" : undefined} />
			<span className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className={cn("text-[13px] leading-snug", naoLida ? "font-semibold text-texto" : "text-texto-2")}>
					{n.titulo}
				</span>
				<span className="text-suave text-xs">
					{onde ? `${onde} · ` : ""}
					{quando(n.criadoEm)}
				</span>
			</span>
			{naoLida && (
				<span role="img" aria-label="Não lida" className="mt-1.5 size-2 flex-none rounded-full bg-destaque" />
			)}
		</>
	);
	const classe = cn(
		"flex gap-3 px-4 py-3 text-left",
		naoLida && (FUNDO_NAO_LIDA[n.evento as Evento] ?? "bg-destaque-bg/40"),
	);
	return n.href ? (
		<Link href={n.href} onClick={() => aoAbrir?.(n)} className={cn(classe, "hover:bg-fundo")}>
			{conteudo}
		</Link>
	) : (
		<div className={classe}>{conteudo}</div>
	);
}
