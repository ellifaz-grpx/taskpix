"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoesCriativo from "@/app/(app)/criativos/acoes";
import { LinhaNotificacao } from "@/components/notificacoes/visual";
import { EtiquetaPasso, EtiquetaTipo, IconeBandeja } from "@/components/producao/visual";
import { Button } from "@/components/ui/button";
import type { LinhaCriativo } from "@/lib/criativos";
import { type Ator, faseDo, PASSOS, ROTULO_TIPO } from "@/lib/fluxo";
import { plural } from "@/lib/formato";
import type { meuDia } from "@/lib/meu-dia";
import { cn } from "@/lib/utils";

type Dia = Awaited<ReturnType<typeof meuDia>>;

const curta = (iso: string) =>
	new Date(`${iso}T12:00:00Z`)
		.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" })
		.replace(".", "")
		.replace(" de ", " ");
const hora = (iso: string) =>
	new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const duracao = (min: number) =>
	min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}` : `${min} min`;

function Caminho({ c }: { c: Pick<LinhaCriativo, "pauta" | "cliente"> }) {
	return (
		<span className="truncate text-suave text-xs">
			› {c.pauta.titulo} - {c.cliente.nome}
		</span>
	);
}

function Titulo({ children }: { children: React.ReactNode }) {
	return (
		<h2 className="flex items-center gap-2 font-semibold text-texto-3 text-xs uppercase tracking-[0.06em]">
			{children}
		</h2>
	);
}

export function TelaInicio({ eu, data, saudacao, dia }: { eu: Ator; data: string; saudacao: string; dia: Dia }) {
	const router = useRouter();
	const [puxados, setPuxados] = useState<string[]>([]);
	const [, iniciar] = useTransition();
	const bandeja = dia.bandeja.filter((c) => !puxados.includes(c.id));
	const ajustes = dia.urgentes.filter((u) => u.motivo === "ajuste").length;

	function puxar(c: LinhaCriativo) {
		setPuxados((p) => [...p, c.id]);
		iniciar(async () => {
			const r = await acoesCriativo.moverCriativo(c.id, { tipo: "puxar" });
			if (!r.ok) {
				setPuxados((p) => p.filter((x) => x !== c.id));
				return void toast.error(r.erro);
			}
			toast(`${c.nome} é seu agora`);
			router.refresh();
		});
	}

	const partes = [
		dia.atrasados.length ? plural(dia.atrasados.length, "criativo atrasado", "criativos atrasados") : null,
		ajustes ? plural(ajustes, "ajuste do cliente", "ajustes do cliente") : null,
		bandeja.length ? `${bandeja.length} na sua bandeja` : null,
	].filter(Boolean) as string[];
	const frase = partes.length
		? `${partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : partes[0]}.`
		: dia.minhaPauta.length
			? "Nada atrasado. Bom dia para adiantar a sua pauta."
			: "Nada com você agora. Veja a bandeja da sua área ou as pautas da equipe.";

	const numeros = [
		{
			nome: "Na minha bandeja",
			valor: bandeja.length,
			href: "/criativos?vista=lista&escopo=minha-bandeja",
			cor: bandeja.length ? "text-[#9A3412]" : "",
		},
		{
			nome: "Na minha pauta",
			valor: dia.minhaPauta.length,
			href: "/criativos?vista=lista&escopo=minha-pauta",
			cor: "",
		},
		{ nome: "Vencem em 3 dias", valor: dia.vencem.length, href: "/criativos?vista=lista&escopo=minha-pauta", cor: "" },
		{
			nome: "Atrasados",
			valor: dia.atrasados.length,
			href: "/criativos?vista=lista&escopo=minha-pauta",
			cor: dia.atrasados.length ? "text-erro" : "",
		},
	];

	return (
		<div className="mx-auto flex max-w-[1400px] flex-col gap-6">
			<div className="flex flex-wrap items-end justify-between gap-4 lg:px-2">
				<div className="flex flex-col gap-1">
					<p className="text-[13px] text-texto-3">{data}</p>
					<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">{saudacao}</h1>
					<p className="text-sm text-texto-2 lg:text-[15px]">{frase}</p>
				</div>
				<Button variant="outline" asChild className="hidden lg:inline-flex">
					<Link href="/pautas">Ver todas as pautas</Link>
				</Button>
			</div>

			<div className="flex flex-wrap items-start gap-6">
				<div className="flex min-w-0 flex-[999_1_600px] flex-col gap-5">
					<div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
						{numeros.map((n) => (
							<Link
								key={n.nome}
								href={n.href}
								className="flex flex-col gap-0.5 rounded-[14px] border border-borda bg-cartao px-3.5 py-3 hover:border-borda-forte lg:px-[18px] lg:py-4"
							>
								<span className={cn("font-bold text-2xl tabular-nums lg:text-[28px]", n.cor)}>{n.valor}</span>
								<span className="text-texto-2 text-xs lg:text-[13px]">{n.nome}</span>
							</Link>
						))}
					</div>

					{dia.continuar && (
						<Link
							href={`/criativos/${dia.continuar.id}`}
							className="flex items-center gap-4 rounded-2xl border border-borda bg-cartao px-4 py-3.5 hover:border-borda-forte lg:px-5 lg:py-[18px]"
						>
							<span className="flex min-w-0 flex-1 flex-col gap-1">
								<span className="font-semibold text-[11px] text-texto-3 uppercase tracking-[0.06em] lg:text-xs">
									Continuar de onde parou
								</span>
								<span className="truncate font-semibold text-[15px] lg:text-base">{dia.continuar.nome}</span>
								<span className="truncate text-suave text-xs lg:text-[13px]">
									<span className="hidden lg:inline">
										› {dia.continuar.pauta.titulo} - {dia.continuar.cliente.nome} ·{" "}
									</span>
									{PASSOS[dia.continuar.status as keyof typeof PASSOS]?.rotulo} · {duracao(dia.continuar.minutos)}{" "}
									registrad{dia.continuar.minutos === 1 ? "o" : "os"}
								</span>
							</span>
							<span className="flex h-10 flex-none items-center gap-2 rounded-[10px] bg-destaque px-4 font-semibold text-sm text-white lg:h-11">
								<Play className="size-3.5 fill-current" aria-hidden />
								Retomar
							</span>
						</Link>
					)}

					{dia.urgentes.length > 0 && (
						<section className="flex flex-col gap-2.5 lg:rounded-2xl lg:border lg:border-borda lg:bg-cartao lg:p-5">
							<Titulo>Precisa de você agora</Titulo>
							{dia.urgentes.map((u) => {
								const atraso = u.motivo === "atraso";
								return (
									<Link
										key={u.id}
										href={`/criativos/${u.id}`}
										className={cn(
											"flex items-center gap-3.5 rounded-xl border px-3.5 py-3",
											atraso ? "border-erro-borda bg-erro-bg" : "border-[#FED7AA] bg-[#FFF7ED]",
										)}
									>
										<span
											aria-hidden
											className={cn("size-2 flex-none rounded-full", atraso ? "bg-[#DC2626]" : "bg-[#EA580C]")}
										/>
										<span className="flex min-w-0 flex-1 flex-col gap-0.5">
											<span className="truncate font-medium text-sm">{u.nome}</span>
											<Caminho c={u} />
										</span>
										<span
											className={cn("flex-none font-semibold text-[13px]", atraso ? "text-erro" : "text-[#9A3412]")}
										>
											{atraso ? `Venceu ${curta(u.prazo as string)}` : "Cliente pediu ajuste"}
										</span>
									</Link>
								);
							})}
						</section>
					)}

					<section className="flex flex-col gap-2.5 lg:rounded-2xl lg:border lg:border-borda lg:bg-cartao lg:p-5">
						<Titulo>
							<IconeBandeja className="size-4" /> Minha bandeja · {bandeja.length}
						</Titulo>
						{bandeja.length === 0 ? (
							<p className="px-1 py-2 text-sm text-suave">
								{eu.areas.length ? "Bandeja vazia. Nada esperando você." : "Você não é de nenhuma área com bandeja."}
							</p>
						) : (
							bandeja.slice(0, 8).map((c) => (
								<div
									key={c.id}
									className="flex items-center gap-3 rounded-xl border border-borda-forte border-dashed bg-cartao px-3.5 py-3"
								>
									<Link href={`/criativos/${c.id}`} className="flex min-w-0 flex-1 flex-col gap-0.5">
										<span className="truncate font-medium text-sm">{c.nome}</span>
										<span className="truncate text-suave text-xs">
											<span className="hidden lg:inline">
												› {c.pauta.titulo} - {c.cliente.nome} · {ROTULO_TIPO[c.tipo]} ·{" "}
											</span>
											<span className="lg:hidden">{c.cliente.nome} · </span>
											{c.prazo ? `prazo ${curta(c.prazo)}` : "sem prazo"}
										</span>
									</Link>
									<Button size="sm" className="h-9 flex-none bg-texto hover:bg-texto/90" onClick={() => puxar(c)}>
										<span className="lg:hidden">Puxar</span>
										<span className="hidden lg:inline">Puxar para mim</span>
									</Button>
								</div>
							))
						)}
						{bandeja.length > 8 && (
							<Link
								href="/criativos?vista=lista&escopo=minha-bandeja"
								className="font-medium text-[13px] text-destaque"
							>
								Ver os {bandeja.length} da bandeja
							</Link>
						)}
					</section>

					<section className="flex flex-col gap-1 lg:rounded-2xl lg:border lg:border-borda lg:bg-cartao lg:p-5">
						<Titulo>Minha pauta · {dia.minhaPauta.length}</Titulo>
						<div className="mt-2 flex flex-col gap-1.5">
							{dia.minhaPauta.length === 0 && (
								<p className="px-1 py-2 text-sm text-suave">Nenhum criativo com você agora.</p>
							)}
							{dia.minhaPauta.slice(0, 10).map((c) => {
								const atrasado = !!c.prazo && c.prazo < dia.hoje;
								return (
									<Link
										key={c.id}
										href={`/criativos/${c.id}`}
										className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-[10px] border border-[#F0EFEC] bg-cartao px-3 py-2.5 text-sm hover:bg-fundo lg:grid-cols-[minmax(0,1fr)_88px_70px_170px] lg:gap-3.5"
									>
										<span className="flex min-w-0 flex-col gap-0.5">
											<span className="truncate font-medium">{c.nome}</span>
											<Caminho c={c} />
										</span>
										<EtiquetaTipo tipo={c.tipo} className="hidden justify-self-start lg:inline-flex" />
										<span
											className={cn(
												"justify-self-end tabular-nums lg:justify-self-start",
												atrasado ? "font-semibold text-erro" : "text-texto-2",
											)}
										>
											{c.prazo ? curta(c.prazo) : "—"}
										</span>
										<EtiquetaPasso
											status={c.status}
											etapa={c.etapa}
											className="col-span-2 justify-self-start lg:col-span-1"
										/>
									</Link>
								);
							})}
							{dia.minhaPauta.length > 10 && (
								<Link
									href="/criativos?vista=lista&escopo=minha-pauta"
									className="px-1 pt-1 font-medium text-[13px] text-destaque"
								>
									Ver os {dia.minhaPauta.length} da minha pauta
								</Link>
							)}
						</div>
					</section>
				</div>

				<aside className="flex w-full max-w-full flex-[1_1_340px] flex-col gap-4">
					<section className="flex flex-col gap-3.5 rounded-2xl border border-borda bg-cartao p-5">
						<Titulo>Publicações · hoje e amanhã</Titulo>
						{dia.publicacoes.length === 0 ? (
							<p className="text-sm text-suave">Nada marcado para publicar hoje ou amanhã.</p>
						) : (
							dia.publicacoes.map((p) => (
								<Link
									key={p.id}
									href={`/criativos/${p.id}`}
									className="grid grid-cols-[56px_minmax(0,1fr)] items-start gap-3"
								>
									<span className="flex flex-col tabular-nums">
										<span className="font-semibold text-sm">{hora(p.em)}</span>
										<span className="text-suave text-xs">{p.amanha ? "amanhã" : "hoje"}</span>
									</span>
									<span
										className={cn(
											"flex min-w-0 flex-col gap-0.5 border-l-2 pl-3",
											p.amanha ? "border-borda-forte" : "border-destaque",
										)}
									>
										<span className="truncate font-medium text-sm">{p.nome}</span>
										<span className="truncate text-suave text-xs">
											{p.cliente} · {ROTULO_TIPO[p.tipo]} ·{" "}
											{p.status === "concluido"
												? "publicado"
												: p.status === "agendamento"
													? "a agendar"
													: faseDo(p.status) === "entrega"
														? PASSOS[p.status as keyof typeof PASSOS].rotulo.toLowerCase()
														: "em produção"}
										</span>
									</span>
								</Link>
							))
						)}
					</section>

					<section className="hidden flex-col gap-1 rounded-2xl border border-borda bg-cartao py-4 lg:flex">
						<div className="px-5 pb-2">
							<Titulo>Atividade recente</Titulo>
						</div>
						{dia.atividade.length === 0 ? (
							<p className="px-5 text-sm text-suave">Nada por aqui ainda.</p>
						) : (
							dia.atividade.map((n) => <LinhaNotificacao key={n.id} n={n} compacta />)
						)}
						<Link href="/notificacoes" className="px-5 pt-2 font-medium text-[13px] text-destaque">
							Ver todas as notificações
						</Link>
					</section>
				</aside>
			</div>
		</div>
	);
}
