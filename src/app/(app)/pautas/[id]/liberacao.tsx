"use client";

import { Check, CircleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/pautas/acoes";
import { Iniciais } from "@/components/clientes/visual";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/campos";
import { Input } from "@/components/ui/input";
import { plural, quandoPassado, reais } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type DadosLiberacao = {
	aberto: { motivo: string | null; pedidoPor: string; pedidoEm: string } | null;
	ultima: { decisao: "liberado" | "negado" | null; recado: string | null; decididoPor: string | null } | null;
	financeiro: { valorEmAberto: number | null; diasDeAtraso: number | null; liberacoesNoMes: number } | null;
};

/**
 * design/Liberacao.dc.html. Quem pede não vê o valor em aberto; a Direção vê valor, atraso,
 * liberações no mês e o motivo, e decide com recado opcional.
 */
export function PainelLiberacao({
	pautaId,
	titulo,
	cliente,
	aguardando,
	dados,
	podeLiberar,
	podePedir,
	destacar,
}: {
	pautaId: string;
	titulo: string;
	cliente: string;
	aguardando: boolean;
	dados: DadosLiberacao;
	podeLiberar: boolean;
	podePedir: boolean;
	destacar: boolean;
}) {
	const uid = useId();
	const router = useRouter();
	const ref = useRef<HTMLElement>(null);
	const [motivo, setMotivo] = useState(dados.aberto?.motivo ?? "");
	const [recado, setRecado] = useState("");
	const [enviando, iniciar] = useTransition();

	useEffect(() => {
		if (destacar) ref.current?.scrollIntoView({ block: "center" });
	}, [destacar]);

	function pedir() {
		iniciar(async () => {
			const r = await acoes.pedirLiberacao(pautaId, motivo);
			if (!r.ok) return void toast.error(r.erro);
			toast("Pedido enviado para a Direção. Você recebe a resposta no sininho.");
			router.refresh();
		});
	}

	function decidir(decisao: "liberado" | "negado") {
		iniciar(async () => {
			const r = await acoes.decidirLiberacao(pautaId, decisao, recado);
			if (!r.ok) return void toast.error(r.erro);
			toast(
				decisao === "liberado"
					? "Pauta liberada. Quem pediu foi avisado."
					: "Pauta não liberada. Quem pediu foi avisado.",
			);
			router.refresh();
		});
	}

	const negada = dados.ultima?.decisao === "negado" && !dados.aberto;
	const fatos = dados.financeiro
		? [
				{
					k: "Em aberto",
					v: dados.financeiro.valorEmAberto != null ? reais(dados.financeiro.valorEmAberto) : "—",
					forte: true,
				},
				{
					k: "Atraso",
					v: dados.financeiro.diasDeAtraso != null ? plural(dados.financeiro.diasDeAtraso, "dia", "dias") : "—",
				},
				{ k: "Liberações no mês", v: String(dados.financeiro.liberacoesNoMes) },
			]
		: [];

	return (
		<section
			ref={ref}
			aria-labelledby={`${uid}-t`}
			className={cn(
				"flex flex-col gap-4 rounded-2xl border border-erro-borda bg-erro-bg/50 p-5",
				destacar && "ring-[3px] ring-erro-borda",
			)}
		>
			<span className="inline-flex items-center gap-1.5 self-start rounded-full bg-erro-bg px-2.5 py-1 font-semibold text-erro text-xs">
				<CircleAlert className="size-3.5" aria-hidden /> Pagamento em atraso
			</span>

			{podeLiberar ? (
				<>
					{dados.aberto && (
						<p className="flex items-center gap-2 text-[13px] text-texto-3">
							<Iniciais nome={dados.aberto.pedidoPor} className="size-6 text-[11px]" />
							<span>
								<strong className="text-texto">{dados.aberto.pedidoPor}</strong> pediu ok ·{" "}
								{quandoPassado(new Date(dados.aberto.pedidoEm))}
							</span>
						</p>
					)}
					<h2 id={`${uid}-t`} className="font-bold text-lg">
						Liberar a pauta {titulo}?
					</h2>
					<dl className="grid grid-cols-3 gap-2">
						{fatos.map((f) => (
							<div key={f.k} className="flex flex-col gap-0.5 rounded-xl bg-cartao px-3 py-2.5">
								<dt className="text-suave text-xs">{f.k}</dt>
								<dd className={cn("font-semibold tabular-nums", f.forte && "text-erro")}>{f.v}</dd>
							</div>
						))}
					</dl>
					{dados.aberto?.motivo && (
						<blockquote className="rounded-xl bg-cartao px-4 py-3 text-sm text-texto-2 italic">
							“{dados.aberto.motivo}”
						</blockquote>
					)}
					<label htmlFor={`${uid}-r`} className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
						<span>
							Recado{dados.aberto ? ` para ${dados.aberto.pedidoPor}` : ""}{" "}
							<span className="font-normal text-suave">opcional</span>
						</span>
						<Input
							id={`${uid}-r`}
							value={recado}
							onChange={(e) => setRecado(e.target.value)}
							placeholder="Ex.: pode seguir, já falei com o financeiro"
						/>
					</label>
					<p className="text-[13px] text-texto-3">
						A liberação vale só para esta pauta, inclusive o envio ao portal. A próxima pede de novo.
					</p>
					<div className="flex flex-wrap justify-end gap-2">
						<Button variant="outline" onClick={() => decidir("negado")} disabled={enviando}>
							<X className="size-4" /> Não liberar
						</Button>
						<Button onClick={() => decidir("liberado")} disabled={enviando}>
							<Check className="size-4" /> Liberar esta pauta
						</Button>
					</div>
				</>
			) : dados.aberto ? (
				<>
					<h2 id={`${uid}-t`} className="font-bold text-lg">
						Pedido enviado para a Direção
					</h2>
					<p className="text-sm text-texto-2">
						{aguardando
							? `A pauta ${titulo} fica como rascunho com o selo “Aguardando Direção”. Dá para planejar os criativos, mas nada avança até o ok.`
							: `Os criativos seguem normalmente, mas só vão para o portal depois do ok da Direção.`}{" "}
						Você recebe a resposta no sininho.
					</p>
					{dados.aberto.motivo && (
						<blockquote className="text-sm text-texto-3 italic">“{dados.aberto.motivo}”</blockquote>
					)}
				</>
			) : (
				<>
					<h2 id={`${uid}-t`} className="font-bold text-lg">
						{negada ? "A Direção não liberou esta pauta" : "Esta pauta precisa do ok da Direção"}
					</h2>
					<p className="text-sm text-texto-2">
						{negada
							? `${dados.ultima?.decididoPor ?? "A Direção"} respondeu${dados.ultima?.recado ? `: “${dados.ultima.recado}”` : "."} Dá para pedir de novo quando houver novidade.`
							: aguardando
								? `${cliente} está com pagamento em atraso. Para a pauta ${titulo} seguir, a Direção precisa liberar.`
								: `${cliente} está com pagamento em atraso. Os criativos desta pauta só vão para o portal depois do ok da Direção.`}
					</p>
					{podePedir ? (
						<>
							<label htmlFor={`${uid}-m`} className="flex flex-col gap-1.5 font-medium text-[13px] text-texto-2">
								<span>
									Por que precisa seguir agora? <span className="font-normal text-suave">opcional</span>
								</span>
								<Textarea
									id={`${uid}-m`}
									rows={3}
									value={motivo}
									onChange={(e) => setMotivo(e.target.value)}
									placeholder="Ex.: captação já marcada para 6/jan com a equipe da clínica."
									className="min-h-20 bg-cartao"
								/>
							</label>
							<div className="flex justify-end">
								<Button onClick={pedir} disabled={enviando}>
									Pedir ok da Direção
								</Button>
							</div>
						</>
					) : (
						<p className="text-[13px] text-texto-3">Peça para um gestor pedir o ok da Direção.</p>
					)}
				</>
			)}
		</section>
	);
}
