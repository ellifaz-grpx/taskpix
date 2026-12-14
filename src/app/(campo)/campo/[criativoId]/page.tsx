import { notFound } from "next/navigation";
import { TelaRoteiro } from "@/components/campo/roteiro";
import { criativoDeCampo } from "@/lib/campo";
import { exigirSessao } from "@/lib/sessao";

/** Roteiro em campo (design/Captacao-Roteiro): cenas para marcar, referências do briefing e observação. */
export default async function PaginaRoteiro({ params }: PageProps<"/campo/[criativoId]">) {
	const { criativoId } = await params;
	if (!/^[0-9a-f-]{36}$/i.test(criativoId)) notFound();
	const c = await criativoDeCampo(await exigirSessao(), criativoId);
	if (!c) notFound();
	return <TelaRoteiro c={c} geradoEm={Date.now()} />;
}
