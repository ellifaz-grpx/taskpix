"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LinhaAcesso, SituacaoAcesso } from "@/lib/equipe";
import { dataCurta, expiraEm, quandoPassado, ROTULO_AREA } from "@/lib/formato";
import { ROTULO_PERFIL } from "@/lib/permissoes";
import { cn } from "@/lib/utils";
import * as acoes from "./acoes";
import { ConviteModal } from "./convite-modal";
import { DialogoAreas, DialogoCancelarConvite, DialogoPerfil, DialogoRepasse } from "./dialogos";

const ABAS = ["Todos", "Ativos", "Convites", "Desativados"] as const;
type Aba = (typeof ABAS)[number];
const grupo = (s: SituacaoAcesso): Aba => (s === "Ativo" ? "Ativos" : s === "Desativado" ? "Desativados" : "Convites");

const COR_SITUACAO: Record<SituacaoAcesso, string> = {
	Ativo: "bg-[#DCFCE7] text-[#166534]",
	"Convite enviado": "bg-fase-planejamento-bg text-fase-planejamento",
	"Convite expirado": "bg-aviso-bg text-aviso",
	Desativado: "bg-secondary text-texto-3",
};

function detalhe(l: LinhaAcesso) {
	switch (l.situacao) {
		case "Ativo":
			return l.ultimoAcessoEm ? `Último acesso ${quandoPassado(l.ultimoAcessoEm)}` : "Ainda não entrou";
		case "Convite enviado":
			return l.expiraEm ? expiraEm(l.expiraEm) : "";
		case "Convite expirado":
			return l.enviadoEm ? `Enviado em ${dataCurta(l.enviadoEm)}` : "";
		case "Desativado":
			return l.desativadoEm ? `Desde ${quandoPassado(l.desativadoEm).replace(/^hoje.*/, "hoje")}` : "";
	}
}

const areasTexto = (l: LinhaAcesso) => l.areas.map((a) => ROTULO_AREA[a]).join(", ");

const iniciais = (nome: string) =>
	nome
		.split(/\s+/)
		.map((p) => p[0])
		.join("")
		.slice(0, 2)
		.toUpperCase();

type Dialogo =
	| { tipo: "perfil" | "areas" | "cancelar"; linha: LinhaAcesso }
	| { tipo: "desativar" | "reatribuir"; linha: LinhaAcesso };

export function TelaAcessos({
	cabecalho,
	linhas,
	projetos,
	convidarAberto,
	horasPadrao = 40,
}: {
	cabecalho: ReactNode;
	linhas: LinhaAcesso[];
	projetos: { id: string; rotulo: string }[];
	convidarAberto: boolean;
	horasPadrao?: number;
}) {
	const router = useRouter();
	const [aba, setAba] = useState<Aba>("Todos");
	const [dialogo, setDialogo] = useState<Dialogo | null>(null);
	const [, iniciar] = useTransition();
	const contagem = (a: Aba) => (a === "Todos" ? linhas.length : linhas.filter((l) => grupo(l.situacao) === a).length);
	const visiveis = linhas.filter((l) => aba === "Todos" || grupo(l.situacao) === aba);

	const rodar = <T,>(fn: () => Promise<{ ok: true; dados: T } | { ok: false; erro: string }>, ok: (d: T) => void) =>
		iniciar(async () => {
			const r = await fn();
			if (r.ok) ok(r.dados);
			else toast.error(r.erro);
		});

	const copiar = (l: LinhaAcesso) =>
		rodar(
			() => acoes.copiarLink(l.id),
			async (link) => {
				await navigator.clipboard.writeText(link);
				toast("Link copiado");
			},
		);

	return (
		<div className="mx-auto flex max-w-6xl flex-col gap-5">
			<div className="flex flex-wrap items-end justify-between gap-4">
				{cabecalho}
				<Button asChild>
					<Link href="/equipe/acessos?convidar=1" scroll={false}>
						Convidar pessoa
					</Link>
				</Button>
			</div>

			<div role="tablist" aria-label="Situação" className="flex flex-wrap gap-2">
				{ABAS.map((a) => (
					<button
						key={a}
						type="button"
						role="tab"
						aria-selected={aba === a}
						onClick={() => setAba(a)}
						className={cn(
							"flex h-9 items-center gap-2 rounded-full border px-3.5 font-semibold text-[13px]",
							aba === a ? "border-texto bg-texto text-white" : "border-borda-forte bg-cartao text-texto-2",
						)}
					>
						{a}
						<span className={cn("text-xs", aba === a ? "text-white/70" : "text-suave")}>{contagem(a)}</span>
					</button>
				))}
			</div>

			<section className="overflow-hidden rounded-2xl border border-borda bg-cartao">
				<div className="hidden grid-cols-[minmax(0,2.2fr)_1fr_1.4fr_1.5fr_48px] gap-4 border-borda border-b px-5 py-3 font-semibold text-[12px] text-suave uppercase tracking-[0.04em] md:grid">
					<span>Pessoa</span>
					<span>Perfil</span>
					<span>Áreas</span>
					<span>Situação</span>
					<span />
				</div>
				{visiveis.length === 0 && <p className="px-5 py-10 text-center text-sm text-suave">Ninguém nesta aba.</p>}
				<ul className="divide-y divide-borda">
					{visiveis.map((l) => {
						const off = l.situacao === "Desativado";
						return (
							<li
								key={`${l.tipo}-${l.id}`}
								className="grid grid-cols-[minmax(0,1fr)_40px] items-center gap-x-4 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,2.2fr)_1fr_1.4fr_1.5fr_48px]"
							>
								<div className={cn("flex min-w-0 items-center gap-3", off && "opacity-60")}>
									<span
										aria-hidden
										className={cn(
											"flex size-9 shrink-0 items-center justify-center rounded-full font-bold text-[13px]",
											off ? "bg-borda-forte text-texto-3" : "bg-destaque-claro text-destaque-escuro",
										)}
									>
										{iniciais(l.nome)}
									</span>
									<span className="flex min-w-0 flex-col">
										<span className="truncate font-semibold text-sm">
											{l.nome}
											{l.euMesmo && <span className="font-normal text-suave"> (você)</span>}
										</span>
										<span className="truncate text-[13px] text-suave">{l.email}</span>
									</span>
								</div>
								<div className="col-start-2 row-start-1 md:col-start-5">
									<AcoesDaLinha
										linha={l}
										onReenviar={() =>
											rodar(
												() => acoes.reenviar(l.id),
												() => toast(`Convite reenviado para ${l.nome}`),
											)
										}
										onCopiar={() => copiar(l)}
										onReativar={() =>
											rodar(
												() => acoes.reativar(l.id),
												() => toast(`${l.nome} pode entrar de novo`),
											)
										}
										abrir={(tipo) => setDialogo({ tipo, linha: l })}
									/>
								</div>
								<span className={cn("col-start-1 text-sm md:col-start-2 md:row-start-1", off && "opacity-60")}>
									{ROTULO_PERFIL[l.perfil]}
									<span className="text-texto-3 md:hidden">{l.areas.length ? ` · ${areasTexto(l)}` : ""}</span>
								</span>
								<span
									className={cn(
										"hidden text-sm text-texto-3 md:col-start-3 md:row-start-1 md:block",
										off && "opacity-60",
									)}
								>
									{l.areas.length ? areasTexto(l) : "—"}
								</span>
								<span className="col-start-1 flex flex-col items-start gap-1 md:col-start-4 md:row-start-1">
									<span className={cn("rounded-full px-2.5 py-0.5 font-semibold text-xs", COR_SITUACAO[l.situacao])}>
										{l.situacao}
									</span>
									<span className="text-suave text-xs">{detalhe(l)}</span>
								</span>
							</li>
						);
					})}
				</ul>
			</section>

			<ConviteModal
				aberto={convidarAberto}
				fechar={() => router.replace("/equipe/acessos", { scroll: false })}
				projetos={projetos}
				horasPadrao={horasPadrao}
			/>
			{dialogo?.tipo === "perfil" && <DialogoPerfil linha={dialogo.linha} fechar={() => setDialogo(null)} />}
			{dialogo?.tipo === "areas" && <DialogoAreas linha={dialogo.linha} fechar={() => setDialogo(null)} />}
			{dialogo?.tipo === "cancelar" && <DialogoCancelarConvite linha={dialogo.linha} fechar={() => setDialogo(null)} />}
			{(dialogo?.tipo === "desativar" || dialogo?.tipo === "reatribuir") && (
				<DialogoRepasse modo={dialogo.tipo} linha={dialogo.linha} fechar={() => setDialogo(null)} />
			)}
		</div>
	);
}

function AcoesDaLinha({
	linha: l,
	onReenviar,
	onCopiar,
	onReativar,
	abrir,
}: {
	linha: LinhaAcesso;
	onReenviar: () => void;
	onCopiar: () => void;
	onReativar: () => void;
	abrir: (tipo: Dialogo["tipo"]) => void;
}) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="ghost" size="icon-sm" aria-label={`Ações para ${l.nome}`}>
					<Ellipsis className="size-[18px]" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				{l.situacao === "Ativo" && (
					<>
						<DropdownMenuItem
							titulo="Mudar perfil"
							descricao="Direção, Gestor ou Colaborador"
							onSelect={() => abrir("perfil")}
						/>
						<DropdownMenuItem
							titulo="Editar áreas e horas"
							descricao="Muda a bandeja e a capacidade"
							onSelect={() => abrir("areas")}
						/>
						<DropdownMenuItem
							titulo="Reatribuir criativos"
							descricao="Passa os criativos dele para outra pessoa"
							onSelect={() => abrir("reatribuir")}
						/>
						{!l.euMesmo && (
							<DropdownMenuItem
								titulo="Desativar acesso"
								descricao="Mantém o histórico"
								perigo
								onSelect={() => abrir("desativar")}
							/>
						)}
					</>
				)}
				{l.situacao === "Desativado" && (
					<DropdownMenuItem
						titulo="Reativar acesso"
						descricao="Volta com o mesmo perfil e áreas"
						onSelect={onReativar}
					/>
				)}
				{l.tipo === "convite" && (
					<>
						<DropdownMenuItem
							titulo="Reenviar convite"
							descricao="Novo link, válido por 7 dias"
							onSelect={onReenviar}
						/>
						{l.situacao === "Convite enviado" && (
							<DropdownMenuItem
								titulo="Copiar link do convite"
								descricao="Para mandar pelo WhatsApp"
								onSelect={onCopiar}
							/>
						)}
						<DropdownMenuItem
							titulo="Cancelar convite"
							descricao="O link para de funcionar"
							perigo
							onSelect={() => abrir("cancelar")}
						/>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
