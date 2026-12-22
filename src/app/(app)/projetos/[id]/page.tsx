import { ChevronRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SeloNaLixeira, SeloSaude } from "@/components/clientes/visual";
import { PastaNoDrive } from "@/components/pasta-drive";
import { arquivosDoProjeto } from "@/lib/arquivos";
import { pessoasAtivas } from "@/lib/clientes";
import { dataComAno, plural } from "@/lib/formato";
import { pode } from "@/lib/permissoes";
import { listarAcessosDoProjeto, projetoCompleto } from "@/lib/projetos";
import { exigirSessao } from "@/lib/sessao";
import { AVISO_PROJETO, motivoSemNovaPauta, ROTULO_STATUS_CLIENTE } from "@/lib/status-cliente";
import { cn } from "@/lib/utils";
import { AbaArquivos } from "./arquivos";
import { AbaBriefing } from "./briefing";
import { AcoesDoProjeto } from "./cabecalho";
import { CartaoEquipe } from "./equipe";
import { AbaPautas } from "./pautas";
import { AbaSenhas } from "./senhas";

const ABAS = [
	{ id: "pautas", nome: "Pautas" },
	{ id: "briefing", nome: "Briefing" },
	{ id: "documentos", nome: "Documentos" },
	{ id: "arquivos", nome: "Arquivos" },
	{ id: "senhas", nome: "Senhas e acessos" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

export async function generateMetadata({ params }: PageProps<"/projetos/[id]">) {
	const { id } = await params;
	if (!z.uuid().safeParse(id).success) return { title: "Projeto" };
	const eu = await exigirSessao();
	const p = await projetoCompleto(eu, id);
	return { title: p ? `${p.projeto.nome} · ${p.cliente.nome}` : "Projeto" };
}

/** Projeto (design/Projeto.dc.html e M-Projeto). */
export default async function Projeto({ params, searchParams }: PageProps<"/projetos/[id]">) {
	const { id } = await params;
	if (!z.uuid().safeParse(id).success) notFound();
	const eu = await exigirSessao();
	const dados = await projetoCompleto(eu, id);
	if (!dados) notFound();
	const { projeto: p, cliente: c, saude } = dados;
	const sp = await searchParams;
	const aba: Aba = ABAS.some((a) => a.id === sp.aba) ? (sp.aba as Aba) : "pautas";

	const [arquivos, acessos, pessoas] = await Promise.all([
		aba === "documentos" || aba === "arquivos" ? arquivosDoProjeto(id) : Promise.resolve([]),
		aba === "senhas" && dados.podeVerSenhas ? listarAcessosDoProjeto(eu, id) : Promise.resolve([]),
		pessoasAtivas(),
	]);

	const podeEditar = pode(eu.perfil, "cadastro.criar");
	const arquivado = c.status === "arquivado";
	const motivoPauta = p.excluidoEm
		? "Este projeto está na lixeira. Restaure para criar pautas."
		: motivoSemNovaPauta(c.status);
	const aviso = AVISO_PROJETO[c.status];
	const contagem: Partial<Record<Aba, number>> = {
		pautas: dados.pautas.filter((x) => !x.excluidoEm && x.status !== "concluida").length,
	};

	return (
		<div className="mx-auto grid max-w-[1240px] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
			<main className="flex min-w-0 flex-col gap-5">
				<div className="flex flex-col gap-3 md:px-2">
					<div className="flex items-start justify-between gap-3">
						<div className="flex min-w-0 flex-col gap-1.5">
							<nav aria-label="Caminho" className="text-[13px] text-suave">
								<Link href="/projetos" className="font-medium text-destaque">
									Projetos
								</Link>{" "}
								·{" "}
								<Link href={`/clientes/${c.id}`} className="font-medium text-destaque">
									{c.nome}
								</Link>
							</nav>
							<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">{p.nome}</h1>
							<PastaNoDrive
								nivel="projeto"
								id={p.id}
								proprio={p.driveUrl}
								acima={[{ nivel: "cliente", url: c.driveUrl }]}
								editavel={podeEditar && !p.excluidoEm && c.status !== "arquivado"}
								className="-ml-0.5 mt-1"
							/>
						</div>
						{podeEditar && (
							<AcoesDoProjeto
								projeto={{
									id: p.id,
									clienteId: p.clienteId,
									nome: p.nome,
									descricao: p.descricao ?? "",
									inicio: p.inicio ?? "",
									prazo: p.prazo ?? "",
									gestorId: p.gestorId ?? "",
									status: p.status,
								}}
								excluido={Boolean(p.excluidoEm)}
								pessoas={pessoas.map((x) => ({ id: x.id, nome: x.apelido || x.nome }))}
							/>
						)}
					</div>
					{p.excluidoEm && (
						<div
							role="status"
							className="rounded-[14px] border border-borda-forte bg-secondary px-4 py-3 text-sm text-texto-2"
						>
							<strong className="font-semibold">Projeto na lixeira.</strong> Restaure para voltar a trabalhar nele.
							Depois de 30 dias ele é apagado de vez.
						</div>
					)}
					{aviso && (
						<div
							role="status"
							className={cn(
								"flex items-start gap-3 rounded-[14px] border px-4 py-3 text-sm",
								c.status === "bloqueado" && "border-borda-forte bg-cliente-bloqueado-bg text-texto",
								c.status === "inadimplente" && "border-erro-borda bg-erro-bg text-[#7F1D1D]",
								c.status === "alerta" && "border-aviso-borda bg-aviso-bg text-aviso",
								c.status === "arquivado" && "border-borda bg-cliente-arquivado-bg text-texto-3",
							)}
						>
							<TriangleAlert className="mt-0.5 size-[18px] flex-none" aria-hidden />
							<span>
								<strong className="font-semibold">Cliente {ROTULO_STATUS_CLIENTE[c.status].toLowerCase()}.</strong>{" "}
								{aviso}
							</span>
						</div>
					)}
					<div
						role="tablist"
						aria-label="Seções do projeto"
						className="-mx-4 flex gap-1 overflow-x-auto border-borda border-b px-4 md:mx-0 md:px-0"
					>
						{ABAS.map((a) => (
							<Link
								key={a.id}
								role="tab"
								aria-selected={aba === a.id}
								href={`/projetos/${id}${a.id === "pautas" ? "" : `?aba=${a.id}`}`}
								scroll={false}
								className={cn(
									"-mb-px flex h-11 flex-none items-center gap-1.5 border-b-2 px-3 font-semibold text-sm",
									aba === a.id ? "border-destaque text-texto" : "border-transparent text-suave hover:text-texto-2",
								)}
							>
								{a.nome}
								{contagem[a.id] !== undefined && <span className="text-suave text-xs">{contagem[a.id]}</span>}
							</Link>
						))}
					</div>
				</div>

				{aba === "pautas" && (
					<AbaPautas
						projetoId={id}
						projetoExcluido={Boolean(p.excluidoEm)}
						pautas={dados.pautas.map((x) => ({ ...x, excluidoEm: x.excluidoEm?.toISOString() ?? null }))}
						podeEditar={podeEditar && !arquivado}
						podeApagarDeVez={pode(eu.perfil, "lixeira.apagar_antes")}
						motivoSemPauta={motivoPauta}
						pedeLiberacao={c.status === "inadimplente" && !pode(eu.perfil, "pauta.liberar")}
						clienteInadimplente={c.status === "inadimplente"}
						pessoas={pessoas.map((x) => ({ id: x.id, nome: x.apelido || x.nome }))}
					/>
				)}
				{aba === "briefing" && (
					<AbaBriefing projetoId={id} briefing={p.briefing ?? {}} podeEditar={podeEditar && !arquivado} />
				)}
				{(aba === "documentos" || aba === "arquivos") && (
					<AbaArquivos
						key={aba}
						projetoId={id}
						categoria={aba === "documentos" ? "documento" : "conteudo"}
						arquivos={arquivos
							.filter((a) => (aba === "documentos" ? a.categoria === "documento" : a.categoria !== "documento"))
							.map((a) => ({ ...a, criadoEm: a.criadoEm.toISOString() }))}
						podeEnviar={!arquivado && (podeEditar || dados.ehMembro)}
					/>
				)}
				{aba === "senhas" && (
					<AbaSenhas projetoId={id} acessos={acessos} podeVer={dados.podeVerSenhas} podeEditar={!arquivado} />
				)}
			</main>

			<aside className="flex min-w-0 flex-col gap-4">
				<Link
					href="/pautas?aba=aprovacoes"
					className="flex items-center justify-between gap-3 rounded-2xl border border-borda bg-cartao px-5 py-4 font-semibold text-sm hover:bg-fundo"
				>
					Área de aprovações
					<span className="flex items-center gap-1 font-normal text-suave text-xs">
						{plural(dados.aguardandoAprovacao, "aguardando", "aguardando")}
						<ChevronRight className="size-4" />
					</span>
				</Link>

				<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5">
					<div className="flex items-center justify-between gap-2">
						<h2 className="font-semibold text-base">Saúde do projeto</h2>
						{p.excluidoEm ? (
							<SeloNaLixeira />
						) : (
							<SeloSaude saude={p.status === "concluido" ? "concluido" : saude.saude} />
						)}
					</div>
					<p className="text-[13px] text-texto-3 leading-relaxed">
						{p.excluidoEm ? "Fora da conta de prazos enquanto estiver na lixeira." : saude.motivo}
					</p>
					<Barra nome="Pontualidade" valor={saude.pontualidade} />
					<Barra nome="Refação" valor={saude.refacao} invertida />
					<div className="flex justify-between text-[13px]">
						<span className="text-suave">Atraso médio</span>
						<strong className="font-semibold">
							{saude.atrasoMedio === null
								? "—"
								: `${String(saude.atrasoMedio).replace(".", ",")} ${saude.atrasoMedio === 1 ? "dia" : "dias"}`}
						</strong>
					</div>
				</div>

				<div className="flex flex-col gap-2.5 rounded-2xl border border-borda bg-cartao p-5 text-[13px]">
					<h2 className="mb-1 font-semibold text-base">Detalhes</h2>
					<div className="flex justify-between gap-3">
						<span className="text-suave">Cliente</span>
						<Link href={`/clientes/${c.id}`} className="truncate font-medium text-destaque">
							{c.nome}
						</Link>
					</div>
					<div className="flex justify-between gap-3">
						<span className="text-suave">Início</span>
						<span>{p.inicio ? dataComAno(p.inicio) : "—"}</span>
					</div>
					<div className="flex justify-between gap-3">
						<span className="text-suave">Prazo de entrega</span>
						<span>{p.prazo ? dataComAno(p.prazo) : "—"}</span>
					</div>
				</div>

				<CartaoEquipe
					projetoId={id}
					gestorId={p.gestorId}
					equipe={dados.equipe}
					pessoas={pessoas.map((x) => ({ id: x.id, nome: x.apelido || x.nome }))}
					podeEditar={podeEditar && !arquivado}
				/>
			</aside>
		</div>
	);
}

function Barra({ nome, valor, invertida }: { nome: string; valor: number | null; invertida?: boolean }) {
	return (
		<div className="flex flex-col gap-1.5 text-[13px]">
			<div className="flex justify-between">
				<span className="text-suave">{nome}</span>
				<strong className="font-semibold">{valor === null ? "—" : `${valor}%`}</strong>
			</div>
			<div className="h-1.5 overflow-hidden rounded-full bg-secondary">
				<div
					className={cn("h-full rounded-full", invertida ? "bg-cliente-alerta-ponto" : "bg-destaque")}
					style={{ width: `${valor ?? 0}%` }}
				/>
			</div>
		</div>
	);
}
