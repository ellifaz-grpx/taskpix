"use client";

import { Copy, ExternalLink, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/pautas/acoes";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { dataCurta, plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type DadosPortal = {
	motivo: string | null;
	contato: string | null;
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

async function copiar(url: string) {
	try {
		await navigator.clipboard.writeText(url);
		toast("Link copiado");
	} catch {
		toast.error("Não deu para copiar. Selecione o link e copie à mão.");
	}
}

/** Portal do cliente na tela da pauta: enviar, copiar o link e acompanhar as decisões. */
export function PainelPortal({ pautaId, dados }: { pautaId: string; dados: DadosPortal }) {
	const router = useRouter();
	const [aberto, setAberto] = useState(false);
	const [porEmail, setPorEmail] = useState(!!dados.contato);
	const [enviando, iniciar] = useTransition();
	const prontos = dados.prontos.filter((p) => !p.motivo);
	const pulados = dados.prontos.filter((p) => p.motivo);
	const pendentes = dados.itens.filter((i) => !i.decisao).length;
	const ativo = dados.link?.ativo ? dados.link : null;

	function enviar() {
		iniciar(async () => {
			const r = await acoes.enviarAoPortal(pautaId, porEmail);
			if (!r.ok) return void toast.error(r.erro);
			setAberto(false);
			const d = r.dados;
			toast(
				`${plural(d.enviados.length, "criativo enviado", "criativos enviados")} ao portal${
					d.emailPara ? `. E-mail para ${d.emailPara}` : ""
				}`,
				{
					description: d.semEmail
						? "O cliente não tem contato com e-mail. Copie o link e mande por outro canal."
						: d.pulados.length
							? `${plural(d.pulados.length, "ficou", "ficaram")} de fora: ${d.pulados.map((p) => p.nome).join(", ")}.`
							: undefined,
					action: { label: "Copiar link", onClick: () => void copiar(d.url) },
				},
			);
			router.refresh();
		});
	}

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
						<div className="flex gap-2">
							<Button variant="outline" size="sm" onClick={() => copiar(ativo.url as string)}>
								<Copy className="size-3.5" /> Copiar link
							</Button>
							<Button variant="ghost" size="sm" asChild>
								<a href={ativo.url} target="_blank" rel="noreferrer">
									<ExternalLink className="size-3.5" /> Ver como cliente
								</a>
							</Button>
						</div>
					)}
					{ativo.ultimoLembreteEm && (
						<p className="text-suave text-xs">Lembrete por e-mail em {dataCurta(new Date(ativo.ultimoLembreteEm))}.</p>
					)}
				</div>
			) : dados.link ? (
				<p className="text-sm text-texto-2">
					O último link expirou em {dataCurta(new Date(dados.link.expiraEm))}. Envie de novo para gerar outro.
				</p>
			) : (
				<p className="text-sm text-texto-2">
					Os criativos em Aprovação vão para o cliente num link só, que vale 30 dias.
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
			) : prontos.length > 0 ? (
				<Button onClick={() => setAberto(true)}>
					<Send className="size-4" />
					{ativo ? `Enviar ${plural(prontos.length, "novo", "novos")} ao portal` : "Enviar ao portal"}
				</Button>
			) : (
				<p className="text-suave text-xs">
					{pulados.length
						? `${pulados[0]?.nome}: ${pulados[0]?.motivo}`
						: "Nenhum criativo novo em Aprovação para enviar."}
				</p>
			)}

			{aberto && (
				<Dialog open onOpenChange={(o) => !o && setAberto(false)}>
					<DialogContent>
						<DialogTitle>Enviar ao portal</DialogTitle>
						<DialogDescription>
							{ativo
								? "Os criativos entram no link que o cliente já tem, e o prazo volta para 30 dias."
								: "O cliente recebe um link que vale 30 dias, sem precisar de senha."}
						</DialogDescription>
						<ul className="flex flex-col gap-1 text-sm">
							{prontos.map((p) => (
								<li key={p.nome}>✓ {p.nome}</li>
							))}
							{pulados.map((p) => (
								<li key={p.nome} className="text-suave">
									— {p.nome}: {p.motivo}
								</li>
							))}
						</ul>
						<label className="flex items-start gap-2.5 rounded-lg border border-borda px-3 py-2.5 text-sm">
							<input
								type="checkbox"
								className="mt-0.5 size-4 accent-[var(--color-destaque)]"
								checked={porEmail}
								disabled={!dados.contato}
								onChange={(e) => setPorEmail(e.target.checked)}
							/>
							<span>
								{dados.contato ? (
									<>
										Mandar o link por e-mail para <strong>{dados.contato}</strong>
									</>
								) : (
									"O cliente não tem contato com e-mail. Copie o link depois de enviar."
								)}
							</span>
						</label>
						<DialogFooter>
							<Button variant="outline" onClick={() => setAberto(false)}>
								Cancelar
							</Button>
							<Button onClick={enviar} disabled={enviando}>
								{enviando ? "Enviando…" : `Enviar ${plural(prontos.length, "criativo", "criativos")}`}
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			)}
		</section>
	);
}
