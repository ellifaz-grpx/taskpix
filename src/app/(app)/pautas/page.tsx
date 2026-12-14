import { redirect } from "next/navigation";
import { pautasDoKanban } from "@/lib/pautas";
import { exigirSessao } from "@/lib/sessao";
import { TelaPautas } from "./tela";

export const metadata = { title: "Pautas" };

/** Pautas: kanban macro, uma pauta por cartão nas 4 fases. O detalhe por passo fica em /criativos. */
export default async function Pautas({ searchParams }: PageProps<"/pautas">) {
	const sp = await searchParams;
	// Links antigos da tela "Pautas e criativos" (bandeja, responsável, novo criativo) agora são da tela Criativos.
	if (["escopo", "responsavel", "novo", "vista"].some((k) => k in sp)) {
		const q = new URLSearchParams();
		for (const [k, v] of Object.entries(sp)) if (typeof v === "string") q.set(k, v);
		redirect(`/criativos?${q}`);
	}
	await exigirSessao();
	return <TelaPautas pautas={await pautasDoKanban()} />;
}
