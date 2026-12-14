import { notFound } from "next/navigation";
import { TelaEnvio } from "@/components/campo/envio";
import { criativoDeCampo } from "@/lib/campo";
import { exigirSessao } from "@/lib/sessao";

/** Envio do material bruto (design/Captacao-Envio) e conclusão da captação. */
export default async function PaginaEnvio({ params }: PageProps<"/campo/[criativoId]/enviar">) {
	const { criativoId } = await params;
	if (!/^[0-9a-f-]{36}$/i.test(criativoId)) notFound();
	const c = await criativoDeCampo(await exigirSessao(), criativoId);
	if (!c) notFound();
	return <TelaEnvio c={c} geradoEm={Date.now()} />;
}
