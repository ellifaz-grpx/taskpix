import type { ReactNode } from "react";
import { Marca } from "@/components/layout/menu-lateral";

/** Coluna única das telas públicas (primeiro acesso, senha, link): logo, título e conteúdo. */
export function Moldura({
	topo,
	titulo,
	sub,
	children,
}: {
	topo?: ReactNode;
	titulo: string;
	sub?: ReactNode;
	children: ReactNode;
}) {
	return (
		<main className="flex min-h-dvh items-center justify-center bg-fundo px-6 py-12">
			<div className="flex w-full max-w-[420px] flex-col gap-7">
				<div className="flex items-center gap-2.5">
					<Marca className="size-10 rounded-xl" />
					<span className="font-bold text-lg tracking-tight">Girapix</span>
				</div>
				<div className="flex flex-col gap-2">
					{topo}
					<h1 className="font-bold text-[28px] leading-tight tracking-tight">{titulo}</h1>
					{sub && <p className="text-[15px] text-texto-3 leading-normal">{sub}</p>}
				</div>
				{children}
			</div>
		</main>
	);
}
