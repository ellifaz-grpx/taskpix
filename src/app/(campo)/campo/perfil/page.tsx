import { LogOut, Monitor } from "lucide-react";
import { sair } from "@/app/(app)/acoes";
import { Button } from "@/components/ui/button";
import { ROTULO_AREA } from "@/lib/formato";
import { ROTULO_PERFIL } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";

export default async function PaginaPerfil() {
	const eu = await exigirSessao();
	return (
		<>
			<header className="border-borda border-b bg-cartao px-5 pt-5 pb-4">
				<h1 className="font-bold text-2xl tracking-tight">{eu.nome}</h1>
				<p className="mt-1 text-sm text-texto-2">
					{ROTULO_PERFIL[eu.perfil]}
					{eu.areas.length ? ` · ${eu.areas.map((a) => ROTULO_AREA[a]).join(", ")}` : ""}
				</p>
			</header>
			<main className="flex flex-col gap-3 p-4">
				<p className="rounded-xl border border-borda bg-cartao px-3 py-3 text-sm text-texto-2">
					Dica: no navegador do celular, use “Adicionar à tela de início” para abrir a captação como um app, mesmo sem
					internet.
				</p>
				<Button variant="outline" size="lg" asChild>
					<a href="/">
						<Monitor className="size-4" aria-hidden /> Abrir o sistema completo
					</a>
				</Button>
				<form action={sair}>
					<Button type="submit" variant="ghost" size="lg" className="w-full text-erro">
						<LogOut className="size-4" aria-hidden /> Sair
					</Button>
				</form>
			</main>
		</>
	);
}
