import type * as React from "react";

/**
 * Ação bloqueada: botões desativados com o motivo escrito ao lado, nunca só cinza.
 * Passe os botões já com `disabled` e `aria-describedby={id}`.
 */
export function Bloqueado({
	id,
	motivo,
	children,
}: {
	id: string;
	motivo: React.ReactNode;
	children: React.ReactNode;
}) {
	return (
		<div className="flex flex-col gap-2">
			<div className="flex flex-wrap gap-2">{children}</div>
			<p id={id} className="text-[13px] text-texto-3 leading-relaxed">
				{motivo}
			</p>
		</div>
	);
}
