import type { LucideIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

/** Estado vazio: sempre com uma ação (design/Estados.dc.html → Vazio). */
export function Vazio({
	icone: Icone,
	titulo,
	descricao,
	acao,
	className,
}: {
	icone: LucideIcon;
	titulo: string;
	descricao: string;
	acao: React.ReactNode;
	className?: string;
}) {
	return (
		<div className={cn("flex flex-col items-center gap-2 px-6 py-10 text-center", className)}>
			<span className="mb-1 flex size-12 items-center justify-center rounded-2xl bg-secondary text-suave">
				<Icone className="size-[22px]" strokeWidth={1.9} aria-hidden />
			</span>
			<p className="font-semibold text-[15px] text-texto">{titulo}</p>
			<p className="max-w-sm text-sm text-texto-3 leading-relaxed">{descricao}</p>
			<div className="mt-3">{acao}</div>
		</div>
	);
}
