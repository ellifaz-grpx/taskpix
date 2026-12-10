import { Hammer } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Vazio } from "@/components/estados";
import { Button } from "@/components/ui/button";

/** Telas que ainda não foram construídas, com a etapa em que chegam (docs/04-etapas.md). */
const EM_BREVE: Record<string, { nome: string; etapa: number }> = {
	pautas: { nome: "Pautas e criativos", etapa: 3 },
	criativos: { nome: "Criativos", etapa: 3 },
	clientes: { nome: "Clientes", etapa: 2 },
	projetos: { nome: "Projetos", etapa: 2 },
	equipe: { nome: "Equipe", etapa: 1 },
	notificacoes: { nome: "Notificações", etapa: 5 },
	busca: { nome: "Busca", etapa: 5 },
	calendario: { nome: "Calendário", etapa: 6 },
	indicadores: { nome: "Indicadores", etapa: 6 },
	modelos: { nome: "Modelos de pauta", etapa: 6 },
	configuracoes: { nome: "Configurações", etapa: 6 },
	campo: { nome: "Captação no celular", etapa: 6 },
};

export default async function EmBreve({ params }: PageProps<"/[...secao]">) {
	const { secao } = await params;
	const tela = EM_BREVE[secao[0]];
	if (!tela) notFound();
	return (
		<div className="mx-auto flex max-w-5xl flex-col gap-6">
			<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">{tela.nome}</h1>
			<section className="rounded-2xl border border-borda bg-cartao">
				<Vazio
					icone={Hammer}
					titulo="Esta tela ainda está em construção"
					descricao={`${tela.nome} chega na Etapa ${tela.etapa}. Por enquanto, volte para o Início.`}
					acao={
						<Button variant="outline" asChild>
							<Link href="/">Ir para o Início</Link>
						</Button>
					}
				/>
			</section>
		</div>
	);
}
