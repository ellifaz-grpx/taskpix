import { minhasNotificacoes } from "@/lib/notificacoes";
import { exigirSessao } from "@/lib/sessao";
import { ListaDeNotificacoes } from "./lista";

export const metadata = { title: "Notificações" };

/** Versão simples: a central completa (filtros, preferências por evento) chega na Etapa 5. */
export default async function Notificacoes() {
	const eu = await exigirSessao();
	const itens = await minhasNotificacoes(eu.membroId);
	return (
		<div className="mx-auto flex max-w-3xl flex-col gap-6">
			<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Notificações</h1>
			<ListaDeNotificacoes
				itens={itens.map((n) => ({
					...n,
					lidaEm: n.lidaEm?.toISOString() ?? null,
					criadoEm: n.criadoEm.toISOString(),
				}))}
			/>
		</div>
	);
}
