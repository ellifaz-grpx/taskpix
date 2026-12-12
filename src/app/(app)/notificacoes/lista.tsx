"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { Vazio } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { marcarNotificacao } from "../pautas/acoes";

type Item = {
	id: string;
	evento: string;
	titulo: string;
	href: string | null;
	lidaEm: string | null;
	criadoEm: string;
};

const quando = (iso: string) =>
	new Date(iso).toLocaleString("pt-BR", {
		day: "2-digit",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
		timeZone: "America/Sao_Paulo",
	});

export function ListaDeNotificacoes({ itens }: { itens: Item[] }) {
	const [pendente, iniciar] = useTransition();
	const naoLidas = itens.filter((n) => !n.lidaEm).length;
	const marcar = (id: string) =>
		iniciar(async () => {
			const r = await marcarNotificacao(id);
			if (!r.ok) return void toast.error(r.erro);
		});

	return (
		<section className="rounded-2xl border border-borda bg-cartao">
			<header className="flex items-center justify-between gap-3 border-borda border-b px-5 py-3.5">
				<span className="text-sm text-texto-2">
					{naoLidas === 0 ? "Tudo lido" : naoLidas === 1 ? "1 não lida" : `${naoLidas} não lidas`}
				</span>
				{naoLidas > 0 && (
					<Button variant="outline" size="sm" disabled={pendente} onClick={() => marcar("todas")}>
						Marcar todas como lidas
					</Button>
				)}
			</header>
			{itens.length === 0 ? (
				<Vazio
					icone={Bell}
					titulo="Nenhuma notificação"
					descricao="Menções, bandeja e liberações aparecem aqui."
					acao={null}
				/>
			) : (
				<ul className="divide-y divide-borda">
					{itens.map((n) => (
						<li key={n.id} className="flex items-start gap-3 px-5 py-3.5">
							<span
								aria-hidden
								className={`mt-1.5 size-2 shrink-0 rounded-full ${n.lidaEm ? "bg-transparent" : "bg-destaque"}`}
							/>
							<span className="flex min-w-0 flex-1 flex-col gap-0.5">
								{n.href ? (
									<Link
										href={n.href}
										onClick={() => !n.lidaEm && marcar(n.id)}
										className={`text-sm hover:underline ${n.lidaEm ? "text-texto-2" : "font-semibold"}`}
									>
										{n.titulo}
									</Link>
								) : (
									<span className={`text-sm ${n.lidaEm ? "text-texto-2" : "font-semibold"}`}>{n.titulo}</span>
								)}
								<span className="text-suave text-xs">{quando(n.criadoEm)}</span>
							</span>
							{!n.lidaEm && (
								<button
									type="button"
									disabled={pendente}
									onClick={() => marcar(n.id)}
									className="shrink-0 font-semibold text-destaque text-xs"
								>
									Marcar como lida
								</button>
							)}
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
