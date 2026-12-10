"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** Esqueleto de lista. Só aparece se a espera passar de 300 ms, para não piscar. */
export function Esqueleto({ linhas = 5, atraso = 300 }: { linhas?: number; atraso?: number }) {
	const [visivel, setVisivel] = useState(false);
	useEffect(() => {
		const t = setTimeout(() => setVisivel(true), atraso);
		return () => clearTimeout(t);
	}, [atraso]);
	if (!visivel) return null;
	const larguras = ["70%", "55%", "80%", "60%", "45%"];
	return (
		<div role="status" aria-busy="true" aria-label="Carregando" className="flex flex-col gap-4 p-4">
			{Array.from({ length: linhas }, (_, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: linhas estáticas do esqueleto
				<div key={i} className="flex items-center gap-3">
					<Skeleton className="size-9 rounded-lg" />
					<div className="flex flex-1 flex-col gap-2">
						<Skeleton className="h-3" style={{ width: larguras[i % larguras.length] }} />
						<Skeleton className="h-2.5 w-1/3" />
					</div>
					<Skeleton className="h-6 w-20 rounded-full" />
				</div>
			))}
		</div>
	);
}
