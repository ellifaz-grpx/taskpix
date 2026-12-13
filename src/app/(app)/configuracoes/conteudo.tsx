import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SemPermissao } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { configuracoesCompletas } from "@/lib/configuracoes";
import { listarAcessos } from "@/lib/equipe";
import { ROTULO_AREA } from "@/lib/formato";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";
import { cn } from "@/lib/utils";
import { SECOES, type Secao } from "./secoes";
import { SecaoEmpresa, SecaoFluxo, SecaoHoras, SecaoListas, SecaoMetas, SecaoNotificacoes, SecaoPortal } from "./telas";

const PERMISSOES_VISIVEIS: [string, boolean, boolean, boolean][] = [
	["Mudar status do cliente", true, false, false],
	["Ver e editar contratos", true, false, false],
	["Liberar pauta de cliente inadimplente", true, false, false],
	["Criar clientes, projetos e pautas", true, true, false],
	["Atribuir criativos e enviar ao portal", true, true, false],
	["Produzir e avançar criativos", true, true, true],
	["Ver senhas dos projetos em que está", true, true, true],
	["Convidar pessoas e mudar configurações", true, false, false],
];

export async function Configuracoes({ secao }: { secao: string | null }) {
	const eu = await exigirSessao();
	if (!pode(eu.perfil, "configuracoes.editar"))
		return (
			<div className="mx-auto flex max-w-5xl flex-col gap-6">
				<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Configurações</h1>
				<SemPermissao
					titulo="Só a Direção abre as Configurações"
					descricao="Metas, listas e regras do sistema são definidas pela Direção. Se precisar mudar algo, fale com ela."
				/>
			</div>
		);
	const atual = SECOES.find((s) => s.id === (secao ?? "metas"));
	if (!atual) notFound();
	const dados = await configuracoesCompletas();
	const pessoas =
		atual.id === "equipe" ? await listarAcessos({ membroId: eu.membroId, perfil: eu.perfil, nome: eu.nome }) : [];
	const resumo: Partial<Record<Secao, string>> = {
		metas: `Pontualidade ${dados.regras["meta.pontualidade"]}% · contrato ${dados.regras["aviso.contrato_dias"]} dias`,
		portal: `Link sem login · lembrete em ${dados.regras["portal.lembrete_dias"]} dias`,
		fluxo: "4 fases · 13 passos",
	};

	const conteudo = (() => {
		switch (atual.id) {
			case "metas":
				return <SecaoMetas regras={dados.regras} />;
			case "horas":
				return <SecaoHoras horas={dados.horas} />;
			case "tipos":
				return <SecaoListas listas={dados.listas} />;
			case "notificacoes":
				return <SecaoNotificacoes padrao={dados.notificacoes} />;
			case "portal":
				return <SecaoPortal portal={dados.portal} regras={dados.regras} />;
			case "empresa":
				return <SecaoEmpresa empresa={dados.empresa} />;
			case "fluxo":
				return <SecaoFluxo />;
			case "equipe":
				return (
					<div className="flex flex-col gap-5">
						<ul className="flex flex-col divide-y divide-[#F5F5F4] rounded-xl border border-borda">
							{pessoas.map((p) => (
								<li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
									<span className="grid size-9 flex-none place-items-center rounded-full bg-destaque-bg font-semibold text-destaque text-sm">
										{p.nome[0]}
									</span>
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="truncate font-medium text-sm">{p.nome}</span>
										<span className="truncate text-texto-3 text-xs">{p.email}</span>
									</span>
									<span className="text-[13px] text-texto-2">
										{{ direcao: "Direção", gestor: "Gestor", colaborador: "Colaborador" }[p.perfil]}
										{p.areas.length ? ` · ${p.areas.map((a) => ROTULO_AREA[a]).join(", ")}` : ""}
									</span>
									<span
										className={cn(
											"rounded-full px-2 py-0.5 font-semibold text-[11px]",
											p.situacao === "Ativo"
												? "bg-[#F0FDF4] text-[#166534]"
												: p.tipo === "convite"
													? "bg-[#FFF7ED] text-[#9A3412]"
													: "bg-[#F5F5F4] text-texto-3",
										)}
									>
										{p.situacao}
									</span>
								</li>
							))}
						</ul>
						<div className="flex flex-wrap gap-2">
							<Button asChild>
								<Link href="/equipe/acessos?convidar=1">+ Convidar pessoa</Link>
							</Button>
							<Button variant="outline" asChild>
								<Link href="/equipe/acessos">Gerenciar acessos</Link>
							</Button>
						</div>
						<section className="flex flex-col gap-3">
							<h3 className="font-semibold text-sm">O que cada perfil pode fazer</h3>
							<div className="overflow-x-auto rounded-xl border border-borda">
								<table className="w-full min-w-[480px] text-sm">
									<thead>
										<tr className="border-borda border-b text-texto-3 text-xs">
											<th className="px-4 py-2.5 text-left font-semibold" />
											<th className="px-2 py-2.5 font-semibold">Direção</th>
											<th className="px-2 py-2.5 font-semibold">Gestor</th>
											<th className="px-2 py-2.5 font-semibold">Colaborador</th>
										</tr>
									</thead>
									<tbody>
										{PERMISSOES_VISIVEIS.map(([nome, ...v]) => (
											<tr key={nome} className="border-[#F5F5F4] border-b last:border-0">
												<td className="px-4 py-2.5">{nome}</td>
												{v.map((ok, i) => (
													<td
														// biome-ignore lint/suspicious/noArrayIndexKey: colunas fixas de perfil
														key={i}
														className={cn("px-2 py-2.5 text-center", ok ? "text-[#166534]" : "text-suave")}
													>
														{ok ? "✓" : "—"}
													</td>
												))}
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</section>
					</div>
				);
			case "integracoes":
				return (
					<div className="grid gap-4 sm:grid-cols-2">
						{[
							["GD", "Google Drive", "Pastas de material bruto e documentos de cada projeto.", "Em breve"],
							[
								"IG",
								"Instagram e Meta",
								"Agendar e publicar criativos e trazer os resultados dos posts.",
								"Próxima versão",
							],
							["WA", "WhatsApp", "Enviar o link do portal e os lembretes de aprovação.", "Próxima versão"],
							["GC", "Google Agenda", "Reuniões e datas de captação no calendário da equipe.", "Próxima versão"],
						].map(([sigla, nome, uso, status]) => (
							<div key={nome} className="flex flex-col gap-2 rounded-xl border border-borda p-4">
								<div className="flex items-center gap-3">
									<span className="grid size-9 place-items-center rounded-lg bg-fundo font-bold text-texto-2 text-xs">
										{sigla}
									</span>
									<span className="flex-1 font-semibold text-sm">{nome}</span>
									<span className="rounded-full bg-[#F5F5F4] px-2 py-0.5 font-semibold text-[11px] text-texto-3">
										{status}
									</span>
								</div>
								<p className="text-[13px] text-texto-2">{uso}</p>
							</div>
						))}
					</div>
				);
		}
	})();

	return (
		<div className="mx-auto flex max-w-[1200px] flex-col gap-6">
			<div className={cn("flex flex-col gap-1", secao && "hidden lg:flex")}>
				<p className="text-sm text-texto-3">Girapix · somente Direção</p>
				<h1 className="font-bold text-2xl tracking-tight lg:text-[28px]">Configurações</h1>
			</div>

			{/* Celular: a lista de seções é a página inicial. */}
			{!secao && (
				<nav
					aria-label="Seções"
					className="flex flex-col divide-y divide-[#F5F5F4] rounded-2xl border border-borda bg-cartao lg:hidden"
				>
					{SECOES.map((s) => (
						<Link key={s.id} href={`/configuracoes/${s.id}`} className="flex items-center gap-3 px-4 py-3.5">
							<span className="flex min-w-0 flex-1 flex-col">
								<span className="font-medium text-[15px]">{s.nome}</span>
								<span className="truncate text-texto-3 text-xs">{resumo[s.id] ?? s.sub}</span>
							</span>
							<ChevronRight className="size-4 text-suave" />
						</Link>
					))}
				</nav>
			)}

			<div className={cn("gap-6 lg:flex lg:flex-row lg:items-start", secao ? "flex flex-col" : "hidden")}>
				<nav aria-label="Seções" className="hidden w-[240px] flex-none flex-col gap-0.5 lg:flex">
					{SECOES.map((s) => (
						<Link
							key={s.id}
							href={`/configuracoes/${s.id}`}
							aria-current={s.id === atual.id ? "page" : undefined}
							className={cn(
								"flex flex-col rounded-[10px] px-3 py-2.5",
								s.id === atual.id ? "bg-destaque-bg" : "hover:bg-cartao",
							)}
						>
							<span className={cn("text-sm", s.id === atual.id ? "font-semibold text-destaque" : "font-medium")}>
								{s.nome}
							</span>
							<span className="text-texto-3 text-xs">{s.sub}</span>
						</Link>
					))}
				</nav>
				<main className="flex min-w-0 flex-1 flex-col gap-5 rounded-2xl border border-borda bg-cartao p-5 lg:p-7">
					<Link href="/configuracoes" className="font-medium text-[13px] text-destaque lg:hidden">
						← Configurações
					</Link>
					<div className="flex flex-col gap-1">
						<h2 className="font-bold text-xl">{atual.nome}</h2>
						<p className="text-sm text-texto-2">{atual.descricao}</p>
					</div>
					{conteudo}
				</main>
			</div>
		</div>
	);
}
