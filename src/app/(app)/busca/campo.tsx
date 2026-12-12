"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Campo da página de busca: atualiza ?q= enquanto digita. */
export function CampoBusca({ inicial }: { inicial: string }) {
	const router = useRouter();
	const pathname = usePathname();
	const [q, setQ] = useState(inicial);
	const primeira = useRef(true);

	useEffect(() => {
		if (primeira.current) {
			primeira.current = false;
			return;
		}
		const id = setTimeout(() => {
			const t = q.trim();
			router.replace(t ? `${pathname}?q=${encodeURIComponent(t)}` : pathname, { scroll: false });
		}, 250);
		return () => clearTimeout(id);
	}, [q, pathname, router]);

	return (
		<div className="flex h-12 items-center gap-2 rounded-xl border border-borda-forte bg-cartao px-3.5 text-suave focus-within:border-destaque">
			<Search className="size-[18px] flex-none" aria-hidden />
			<label htmlFor="campoBusca" className="sr-only">
				Buscar
			</label>
			<input
				id="campoBusca"
				type="search"
				value={q}
				onChange={(e) => setQ(e.target.value)}
				autoComplete="off"
				placeholder="Cliente, projeto, pauta ou criativo"
				className="min-w-0 flex-1 bg-transparent text-[15px] text-texto outline-none placeholder:text-suave [&::-webkit-search-cancel-button]:hidden"
			/>
			{q && (
				<button type="button" aria-label="Limpar busca" onClick={() => setQ("")} className="text-suave">
					<X className="size-4" />
				</button>
			)}
		</div>
	);
}
