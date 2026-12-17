import { notFound } from "next/navigation";
import { z } from "zod";
import { urlDeVisualizacao } from "@/lib/armazenamento";
import { pessoasAtivas } from "@/lib/clientes";
import { dadosDaLiberacao, opcoesDeLista, pautaCompleta } from "@/lib/pautas";
import { pode } from "@/lib/permissoes";
import { painelDoPortal } from "@/lib/portal";
import { exigirSessao } from "@/lib/sessao";
import { type Aba, TelaPauta } from "./tela";

export const metadata = { title: "Pauta" };

const ABAS: Aba[] = ["geral", "comentarios", "documentos", "links", "horas", "historico"];
const midia = (a: { mime: string | null; nome: string }) =>
	/^(image|video)\//.test(a.mime ?? "") || /\.(jpe?g|png|gif|webp|mp4|mov|webm)$/i.test(a.nome);

/** design/Painel.dc.html (computador) e M-Pauta (celular). */
export default async function PaginaPauta({ params, searchParams }: PageProps<"/pautas/[id]">) {
	const eu = await exigirSessao();
	const { id } = await params;
	const sp = await searchParams;
	if (!z.uuid().safeParse(id).success) notFound();
	const p = await pautaCompleta(id);
	if (!p) notFound();
	const podeGerir = pode(eu.perfil, "cadastro.criar");
	const precisaOk = p.cliente.status === "inadimplente" && !p.pauta.liberadaEm;
	const [pessoas, editorias, liberacao, arquivos, portal] = await Promise.all([
		pessoasAtivas(),
		podeGerir ? opcoesDeLista("editoria") : Promise.resolve([]),
		precisaOk || p.pauta.status === "aguardando_direcao" ? dadosDaLiberacao(eu, id) : Promise.resolve(null),
		Promise.all(
			p.arquivos.map(async (a) => ({
				id: a.id,
				categoria: a.categoria,
				nome: a.nome,
				mime: a.mime,
				origem: a.origem,
				url: a.url,
				tamanhoBytes: a.tamanhoBytes,
				criadoEm: a.criadoEm.toISOString(),
				enviadoPor: a.enviadoPor,
				ver: a.origem === "sistema" && a.storageKey && midia(a) ? await urlDeVisualizacao(a.storageKey) : null,
			})),
		),
		pode(eu.perfil, "criativo.atribuir") && !p.lixeira ? painelDoPortal(id) : Promise.resolve(null),
	]);
	const aba = ABAS.includes(sp.aba as Aba) ? (sp.aba as Aba) : "geral";
	const arquivado = p.cliente.status === "arquivado";
	return (
		<TelaPauta
			eu={{ membroId: eu.membroId, perfil: eu.perfil, areas: eu.areas }}
			aba={aba}
			pauta={{
				id: p.pauta.id,
				titulo: p.pauta.titulo,
				briefing: p.pauta.briefing ?? "",
				roteiro: p.pauta.roteiro ?? "",
				legenda: p.pauta.legenda ?? "",
				referencias: p.pauta.referencias ?? [],
				checklist: p.pauta.checklist ?? [],
				driveUrl: p.pauta.driveUrl,
				prazo: p.pauta.prazo,
				status: p.pauta.status,
				liberada: !!p.pauta.liberadaEm,
				criadaEm: p.pauta.criadoEm.toISOString(),
				criadoPor: p.criadoPor,
				concluidaEm: p.pauta.concluidaEm?.toISOString() ?? null,
				interna: p.pauta.interna,
			}}
			projeto={{ id: p.projeto.id, nome: p.projeto.nome, driveUrl: p.projeto.driveUrl }}
			cliente={p.cliente}
			fase={p.fase}
			criativos={p.criativos}
			criativosNaLixeira={p.criativosNaLixeira}
			pautaExcluida={!!p.pauta.excluidoEm}
			arquivos={arquivos}
			comentarios={p.comentarios.map((c) => ({
				...c,
				criadoEm: c.criadoEm.toISOString(),
				editadoEm: c.editadoEm?.toISOString() ?? null,
			}))}
			historico={p.historico.map((h) => ({ ...h, em: h.em.toISOString() }))}
			horas={p.horas}
			liberacao={
				liberacao && {
					aberto: liberacao.aberto && {
						motivo: liberacao.aberto.motivo,
						pedidoPor: liberacao.aberto.pedidoPor,
						pedidoEm: liberacao.aberto.pedidoEm.toISOString(),
					},
					ultima: liberacao.pedidos.find((x) => x.decisao) ?? null,
					financeiro: liberacao.financeiro,
				}
			}
			pessoas={pessoas.map((x) => ({ id: x.id, nome: x.apelido || x.nome }))}
			editorias={editorias}
			podeGerir={podeGerir}
			podeLiberar={pode(eu.perfil, "pauta.liberar")}
			editavel={!p.lixeira && !arquivado}
			lixeira={p.lixeira}
			abrirLiberacao={sp.liberacao === "1"}
			portal={portal}
		/>
	);
}
