"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ListaComAbas } from "@/components/notificacoes/sino";
import type { ItemNotificacao } from "@/components/notificacoes/visual";
import { marcarLida } from "./acoes";

export function ListaDeNotificacoes({ itens: iniciais }: { itens: ItemNotificacao[] }) {
	const router = useRouter();
	const [itens, setItens] = useState(iniciais);
	const [pendente, iniciar] = useTransition();
	const naoLidas = itens.filter((n) => !n.lidaEm).length;
	const ler = (id: string | "todas") =>
		iniciar(async () => {
			setItens((l) => l.map((n) => (id === "todas" || n.id === id ? { ...n, lidaEm: new Date().toISOString() } : n)));
			const r = await marcarLida(id);
			if (!r.ok) return void toast.error(r.erro);
			router.refresh();
		});

	return (
		<section className="flex flex-col gap-3">
			<ListaComAbas
				itens={itens}
				aoAbrir={(n) => !n.lidaEm && ler(n.id)}
				className="overflow-hidden rounded-[14px] border border-borda bg-cartao"
			/>
			{naoLidas > 0 && (
				<button
					type="button"
					disabled={pendente}
					onClick={() => ler("todas")}
					className="self-center py-1 font-medium text-destaque text-sm"
				>
					Marcar tudo como lido
				</button>
			)}
		</section>
	);
}
