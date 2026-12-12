import type * as React from "react";
import { cn } from "@/lib/utils";

const base =
	"w-full min-w-0 rounded-lg border border-input bg-cartao px-3.5 text-[15px] text-texto outline-none transition-[color,box-shadow] placeholder:text-suave/80 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

/** Select nativo com o visual do Input (funciona bem no celular). */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
	return <select className={cn(base, "h-11 cursor-pointer pr-8", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
	return <textarea className={cn(base, "min-h-24 py-2.5 leading-relaxed", className)} {...props} />;
}

/** Rótulo + campo + dica, em coluna. */
export function Campo({
	rotulo,
	dica,
	htmlFor,
	className,
	children,
}: {
	rotulo: React.ReactNode;
	dica?: React.ReactNode;
	htmlFor?: string;
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
			<label htmlFor={htmlFor} className="font-medium text-[13px] text-texto-2">
				{rotulo}
			</label>
			{children}
			{dica && <p className="text-suave text-xs">{dica}</p>}
		</div>
	);
}

/** Select compacto das barras de filtro (36 px). */
export function SelectFiltro({
	rotulo,
	className,
	classeRotulo,
	...props
}: React.ComponentProps<"select"> & { rotulo: string; classeRotulo?: string }) {
	return (
		<label className={cn("flex items-center gap-2 text-[13px] text-suave", classeRotulo)}>
			{rotulo}
			<select
				className={cn(
					"h-9 cursor-pointer rounded-lg border border-borda-forte bg-cartao px-2.5 text-[13px] text-texto outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
					className,
				)}
				{...props}
			/>
		</label>
	);
}
