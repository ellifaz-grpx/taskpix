import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { EtiquetaStatus, LogoCliente } from "@/components/clientes/visual";
import { PaginaPortfolio } from "@/components/projetos/pagina-portfolio";
import { db } from "@/db";
import { cliente } from "@/db/schema";
import { exigirSessao } from "@/lib/sessao";

export const metadata = { title: "Projetos do cliente" };

export default async function ProjetosDoCliente({ params, searchParams }: PageProps<"/clientes/[id]/projetos">) {
	const { id } = await params;
	if (!z.uuid().safeParse(id).success) notFound();
	const eu = await exigirSessao();
	const [c] = await db
		.select({ id: cliente.id, nome: cliente.nome, status: cliente.status, logoUrl: cliente.logoUrl })
		.from(cliente)
		.where(eq(cliente.id, id));
	if (!c) notFound();
	const { novo } = await searchParams;
	return (
		<PaginaPortfolio
			eu={eu}
			cliente={{ id: c.id, status: c.status }}
			novoAberto={novo === "1"}
			cabecalho={
				<div className="flex items-center gap-4">
					<LogoCliente nome={c.nome} logoUrl={c.logoUrl} tamanho={56} />
					<div className="flex flex-col gap-1">
						<nav aria-label="Caminho" className="text-[13px] text-suave">
							<Link href="/clientes" className="font-medium text-destaque">
								Clientes
							</Link>{" "}
							·{" "}
							<Link href={`/clientes/${c.id}`} className="font-medium text-destaque">
								{c.nome}
							</Link>
						</nav>
						<h1 className="flex flex-wrap items-center gap-3 font-bold text-2xl tracking-tight lg:text-[32px]">
							Projetos de {c.nome}
							{c.status !== "ativo" && <EtiquetaStatus status={c.status} />}
						</h1>
					</div>
				</div>
			}
		/>
	);
}
