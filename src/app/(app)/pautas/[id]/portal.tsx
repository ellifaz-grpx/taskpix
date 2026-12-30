"use client";

import { ExternalLink } from "lucide-react";
import { CopiarLinkDoCliente } from "@/components/producao/copiar-link";
import { Button } from "@/components/ui/button";
import { dataCurta, plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type DadosPortal = {
	motivo: string | null;
	prontos: { nome: string; motivo: string | null }[];
	link: {
		url: string | null;
		ativo: boolean;
		enviadoEm: string;
		expiraEm: string;
		ultimoLembreteEm: string | null;
	} | null;
	itens: {
		criativoId: string;
		nome: string;
		numero: number;
		decisao: "aprovado" | "ajuste" | "fora" | null;
		nomeCliente: string | null;
		em: string | null;
	}[];
};

const SELO = {
	aprovado: ["Aprovado", "bg-[#F0FDFA] text-[#115E59]"],
	ajuste: ["Ajuste pedido", "bg-[#FFF7ED] text-[#9A3412]"],
	fora: ["Resolvido pela equipe", "bg-secondary text-texto-3"],
	pendente: ["Aguardando cliente", "bg-secondary text-texto-2"],
} as const;

/** Portal do cliente na tela da pauta: copiar o link e acompanhar as decisões. */
export function PainelPortal({ pautaId, dados }: { pautaId: string; dados: DadosPortal }) {
	const prontos = dados.prontos.filter((p) => !p.motivo);
	const pulados = dados.prontos.filter((p) => p.motivo);
	const pendentes = dados.itens.filter((i) => !i.decisao).length;
	const ativo = dados.link?.ativo ? dados.link : null;

	return (
		<section
			aria-labelledby="portal-titulo"
			className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5"
		>
			<h2 id="portal-titulo" className="font-semibold text-texto-3 text-xs uppercase tracking-[0.08em]">
				Portal do cliente
			</h2>

			{ativo ? (
				<div className="flex flex-col gap-2">
					<p className="text-sm text-texto-2">
						Link ativo até <strong className="text-texto">{dataCurta(new Date(ativo.expiraEm))}</strong>
						{pendentes > 0 && ` · ${plural(pendentes, "esperando o cliente", "esperando o cliente")}`}
					</p>
					{ativo.url && (
						<Button variant="ghost" size="sm" className="self-start" asChild>
							<a href={ativo.url} target="_blank" rel="noreferrer">
								<ExternalLink className="size-3.5" /> Ver como cliente
							</a>
						</Button>
					)}
					{ativo.ultimoLembreteEm && (
						<p className="text-suave text-xs">Lembrete por e-mail em {dataCurta(new Date(ativo.ultimoLembreteEm))}.</p>
					)}
				</div>
			) : dados.link ? (
				<p className="text-sm text-texto-2">
					O último link expirou em {dataCurta(new Date(dados.link.expiraEm))}. Copie de novo para gerar outro.
				</p>
			) : (
				<p className="text-sm text-texto-2">
					Os criativos em Aprovação ficam num link só, que vale 30 dias. Copie e mande para o cliente.
				</p>
			)}

			{dados.itens.length > 0 && (
				<ul className="flex flex-col divide-y divide-borda rounded-xl border border-borda">
					{dados.itens.map((i) => {
						const [rotulo, classe] = SELO[i.decisao ?? "pendente"];
						return (
							<li key={i.criativoId} className="flex items-center gap-2 px-3 py-2 text-[13px]">
								<a href={`/criativos/${i.criativoId}`} className="min-w-0 flex-1 truncate hover:underline">
									{i.nome} <span className="text-suave">v{i.numero}</span>
								</a>
								<span
									title={i.nomeCliente && i.em ? `${i.nomeCliente} · ${dataCurta(new Date(i.em))}` : undefined}
									className={cn("shrink-0 rounded-full px-2 py-0.5 font-medium text-[11px]", classe)}
								>
									{rotulo}
								</span>
							</li>
						);
					})}
				</ul>
			)}

			{dados.motivo ? (
				<p className="rounded-lg bg-aviso-bg px-3 py-2 text-aviso text-xs">{dados.motivo}</p>
			) : prontos.length > 0 || ativo ? (
				<>
					<CopiarLinkDoCliente pautaId={pautaId} pronto={prontos.length === 0 ? (ativo?.url ?? null) : null} />
					{prontos.length > 0 && ativo && (
						<p className="text-suave text-xs">
							{plural(prontos.length, "criativo novo entra", "criativos novos entram")} no mesmo link quando você
							copiar.
						</p>
					)}
					{pulados.map((p) => (
						<p key={p.nome} className="text-suave text-xs">
							Fica de fora: {p.nome}. {p.motivo}
						</p>
					))}
				</>
			) : (
				<p className="text-suave text-xs">
					{pulados.length ? `${pulados[0]?.nome}: ${pulados[0]?.motivo}` : "Nenhum criativo em Aprovação."}
				</p>
			)}
		</section>
	);
}
