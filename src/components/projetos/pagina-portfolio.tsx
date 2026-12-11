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
	const [projetos, clientes, pessoas, config] = await Promise.all([
		listarProjetos({ clienteId: cliente?.id }),
		clientesParaSelecao(),
		pessoasAtivas(),
		db
			.select()
			.from(configuracao)
			.where(inArray(configuracao.chave, ["meta.pontualidade", "meta.refacao"])),
	]);
	const meta = (k: string, p: number) => Number(config.find((c) => c.chave === k)?.valor ?? p);
	const linhas: LinhaPortfolio[] = projetos.map((p) => ({
		id: p.id,
		nome: p.nome,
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
	}));
	const ind = somarIndicadores(projetos.map((p) => p.saude));
	return (
		<Portfolio
			linhas={linhas}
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
