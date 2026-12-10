"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Erro com "Tentar de novo". Se repetir, aparece "Avisar o suporte".
 * Tom "aviso" (laranja) para situações esperadas, como sem internet ou link expirado.
 */
export function Erro({
	titulo,
	descricao,
	tentarDeNovo,
	avisarSuporte,
	tom = "erro",
	className,
}: {
	titulo: string;
	descricao: string;
	tentarDeNovo?: () => void;
	avisarSuporte?: () => void;
	tom?: "erro" | "aviso";
	className?: string;
}) {
	const [tentativas, setTentativas] = useState(0);
	const erro = tom === "erro";
	return (
		<div
			role="alert"
			className={cn(
				"flex flex-col gap-3 rounded-xl border p-4",
				erro ? "border-erro-borda bg-erro-bg" : "border-aviso-borda bg-aviso-bg",
				className,
			)}
		>
			<div className="flex gap-3">
				<span
					aria-hidden
					className={cn(
						"flex size-6 shrink-0 items-center justify-center rounded-full font-bold text-white text-xs",
						erro ? "bg-erro" : "bg-[#C2410C]",
					)}
				>
					!
				</span>
				<div className="flex flex-col gap-1">
					<span className={cn("font-semibold text-sm", erro ? "text-[#991B1B]" : "text-aviso")}>{titulo}</span>
					<span className="text-sm text-texto-3 leading-relaxed">{descricao}</span>
				</div>
			</div>
			{tentarDeNovo && (
				<div className="flex gap-2 pl-9">
					<Button
						size="sm"
						variant="outline"
						onClick={() => {
							setTentativas((n) => n + 1);
							tentarDeNovo();
						}}
					>
						Tentar de novo
					</Button>
					{tentativas > 0 && avisarSuporte && (
						<Button size="sm" variant="ghost" onClick={avisarSuporte}>
							Avisar o suporte
						</Button>
					)}
				</div>
			)}
		</div>
	);
}
