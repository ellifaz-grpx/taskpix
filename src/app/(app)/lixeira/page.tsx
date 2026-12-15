import { notFound } from "next/navigation";
import { itensDaLixeira } from "@/lib/lixeira";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";
import { TelaLixeira } from "./tela";

export const metadata = { title: "Lixeira" };

/** Tudo o que foi excluído, por 30 dias. Só a Direção. */
export default async function Lixeira() {
	const eu = await exigirSessao();
	if (!pode(eu.perfil, "lixeira.apagar_antes")) notFound();
	const itens = await itensDaLixeira(eu);
	return <TelaLixeira itens={itens} agora={Date.now()} />;
}
