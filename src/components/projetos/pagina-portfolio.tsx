import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { configuracao } from "@/db/schema";
import { clientesParaSelecao, pessoasAtivas } from "@/lib/clientes";
import type { StatusCliente } from "@/lib/fluxo";
import { pode } from "@/lib/permissoes";
import { listarProjetos } from "@/lib/projetos";
import { somarIndicadores } from "@/lib/saude";
import type { MembroAtual } from "@/lib/sessao";
import { type LinhaPortfolio, Portfolio } from "./portfolio";

/** Portfólio geral ou de um cliente (design/Projetos.dc.html e Projetos-Cliente). */
export async function PaginaPortfolio({
	eu,
	cabecalho,
	cliente,
	novoAberto,
}: {
	eu: MembroAtual;
	cabecalho: React.ReactNode;
	cliente?: { id: string; status: StatusCliente };
	novoAberto: boolean;
}) {
	const [projetos, excluidos, clientes, pessoas, config] = await Promise.all([
		listarProjetos({ clienteId: cliente?.id }),
		pode(eu.perfil, "cadastro.criar")
			? listarProjetos({ clienteId: cliente?.id, excluidos: true })
			: Promise.resolve([]),
		clientesParaSelecao(),
		pessoasAtivas(),
		db
			.select()
			.from(configuracao)
			.where(inArray(configuracao.chave, ["meta.pontualidade", "meta.refacao"])),
	]);
	const meta = (k: string, p: number) => Number(config.find((c) => c.chave === k)?.valor ?? p);
	const paraLinha = (p: (typeof projetos)[number]): LinhaPortfolio => ({
		id: p.id,
		nome: p.nome,
		descricao: p.descricao,
		gestorId: p.gestorId,
		cliente: { id: p.cliente.id, nome: p.cliente.nome, status: p.cliente.status },
		status: p.status,
		inicio: p.inicio,
		prazo: p.prazo,
		saude: p.saude.saude,
		motivo: p.saude.motivo,
		pontualidade: p.saude.pontualidade,
		refacao: p.saude.refacao,
		total: p.saude.pautasTotal,
		entregues: p.saude.pautasEntregues,
		equipe: p.equipe.map((e) => e.nome),
		excluidoEm: p.excluidoEm?.toISOString() ?? null,
	});
	const linhas = projetos.map(paraLinha);
	const ind = somarIndicadores(projetos.map((p) => p.saude));
	return (
		<Portfolio
			linhas={linhas}
			excluidos={excluidos.map(paraLinha)}
			cabecalho={cabecalho}
			clienteFixo={cliente}
			indicadores={{ pontualidade: ind.pontualidade, refacao: ind.refacao }}
			metas={{ pontualidade: meta("meta.pontualidade", 90), refacao: meta("meta.refacao", 10) }}
			podeCriar={pode(eu.perfil, "cadastro.criar")}
			novoAberto={novoAberto && pode(eu.perfil, "cadastro.criar")}
			clientes={clientes}
			pessoas={pessoas.map((p) => ({ id: p.id, nome: p.apelido || p.nome }))}
		/>
	);
}
