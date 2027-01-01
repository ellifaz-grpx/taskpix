import { notFound } from "next/navigation";
import { z } from "zod";
import { urlDeVisualizacao } from "@/lib/armazenamento";
import { pctDaSemana } from "@/lib/capacidade";
import { pessoasAtivas } from "@/lib/clientes";
import { criativoCompleto, paraRegra } from "@/lib/criativos";
import type { StatusCriativo } from "@/lib/fluxo";
import { isoDoDia } from "@/lib/formato";
import { opcoesDeLista } from "@/lib/pautas";
import { pode } from "@/lib/permissoes";
import { motivoSemLinkDoCriativo } from "@/lib/portal";
import { exigirSessao } from "@/lib/sessao";
import { TelaCriativo } from "./tela";

export const metadata = { title: "Criativo" };

const hora = new Intl.DateTimeFormat("pt-BR", {
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
	timeZone: "America/Sao_Paulo",
});

/** design/Criativo.dc.html (Reels), Criativo-Feed e Criativo-Carrossel; celular em M-Criativo. */
export default async function PaginaCriativo({ params }: PageProps<"/criativos/[id]">) {
	const eu = await exigirSessao();
	const { id } = await params;
	if (!z.uuid().safeParse(id).success) notFound();
	const c = await criativoCompleto(id);
	if (!c) notFound();
	const podeGerir = pode(eu.perfil, "cadastro.criar");
	const [pessoas, carga, editorias, objetivos, arquivos] = await Promise.all([
		pessoasAtivas(),
		pode(eu.perfil, "criativo.atribuir") ? pctDaSemana() : Promise.resolve({} as Record<string, number>),
		opcoesDeLista("editoria"),
		opcoesDeLista("objetivo"),
		Promise.all(
			c.arquivos.map(async (a) => ({
				id: a.id,
				versaoId: a.versaoId,
				nome: a.nome,
				mime: a.mime,
				origem: a.origem,
				url: a.url,
				tamanhoBytes: a.tamanhoBytes,
				criadoEm: a.criadoEm.toISOString(),
				ver: a.origem === "sistema" && a.storageKey ? await urlDeVisualizacao(a.storageKey) : null,
			})),
		),
	]);
	const editavel = !c.lixeira && c.cliente.status !== "arquivado";
	const linkDoCliente =
		editavel && c.c.status === "aprovacao" && pode(eu.perfil, "criativo.atribuir")
			? { motivo: await motivoSemLinkDoCriativo(c.pauta.id, id) }
			: null;
	const pub = c.c.publicacaoEm;
	return (
		<TelaCriativo
			key={c.c.tipo} // trocou o formato: roteiro, checklist e prévia recomeçam do que está salvo
			eu={{ membroId: eu.membroId, perfil: eu.perfil, areas: eu.areas }}
			criativo={{
				id: c.c.id,
				nome: c.c.nome,
				tema: c.c.tema,
				tipo: c.c.tipo,
				status: c.c.status as StatusCriativo,
				prazo: c.c.prazo,
				publicacao: pub ? `${isoDoDia(pub)}T${hora.format(pub)}` : "",
				editoria: c.c.editoria ?? "",
				objetivo: c.c.objetivo ?? "",
				publicoAlvo: c.c.publicoAlvo ?? "",
				legenda: c.c.legenda ?? "",
				blocos: c.c.blocos ?? [],
				roteiro: c.c.roteiro ?? "",
				etapas: c.c.etapas ?? null,
				etapa: c.c.etapa,
				checklist: c.c.checklist ?? [],
				driveUrl: c.c.driveUrl,
				responsavel: c.responsavel,
				captacao: {
					em: c.c.captacaoEm ? `${isoDoDia(c.c.captacaoEm)}T${hora.format(c.c.captacaoEm)}` : "",
					local: c.c.captacaoLocal ?? "",
					contato: c.c.captacaoContato ?? "",
				},
			}}
			regra={paraRegra(c)}
			pauta={{ id: c.pauta.id, titulo: c.pauta.titulo, driveUrl: c.pauta.driveUrl, interna: c.pauta.interna }}
			projeto={{ id: c.projeto.id, nome: c.projeto.nome, driveUrl: c.projeto.driveUrl }}
			cliente={c.cliente}
			versoes={c.versoes.map((v) => ({ ...v, enviadaEm: v.enviadaEm.toISOString() }))}
			pecas={arquivos.filter((a) => a.versaoId)}
			material={arquivos.filter((a) => !a.versaoId)}
			comentarios={c.comentarios.map((x) => ({
				...x,
				criadoEm: x.criadoEm.toISOString(),
				editadoEm: x.editadoEm?.toISOString() ?? null,
			}))}
			historico={c.historico.map((h) => ({ ...h, em: h.em.toISOString() }))}
			horas={c.horas}
			pessoas={pessoas.map((p) => ({ id: p.id, nome: p.apelido || p.nome, pct: carga[p.id] ?? null }))}
			editorias={editorias}
			objetivos={objetivos}
			podeGerir={podeGerir}
			podeAtribuir={pode(eu.perfil, "criativo.atribuir")}
			editavel={editavel}
			linkDoCliente={linkDoCliente}
			lixeira={c.lixeira}
			criativoExcluido={!!c.c.excluidoEm && !c.pauta.excluidoEm && !c.projeto.excluidoEm && !c.cliente.excluidoEm}
		/>
	);
}
