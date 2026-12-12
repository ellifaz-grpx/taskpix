import Link from "next/link";
import { minhasPreferencias } from "@/lib/notificacoes";
import { exigirSessao } from "@/lib/sessao";
import { TabelaPreferencias } from "./tabela";

export const metadata = { title: "Preferências de notificação" };

export default async function Preferencias() {
	const eu = await exigirSessao();
	const prefs = await minhasPreferencias(eu.membroId);
	return (
		<div className="mx-auto flex max-w-3xl flex-col gap-5">
			<div className="flex flex-col gap-1">
				<Link href="/notificacoes" className="text-sm text-suave hover:text-texto">
					‹ Notificações
				</Link>
				<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Preferências de notificação</h1>
				<p className="text-sm text-texto-2">
					Escolha o que chega no sininho e o que chega por e-mail. WhatsApp fica para a próxima versão.
				</p>
			</div>
			<TabelaPreferencias prefs={prefs} />
		</div>
	);
}
