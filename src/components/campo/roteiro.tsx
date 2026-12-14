"use client";

import { Check, ExternalLink, ImageIcon, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/campos";
import type { CriativoDeCampo } from "@/lib/campo";
import { cn } from "@/lib/utils";
import { cenasComMarcas, concluidaNoCelular, situacao } from "./estado";
import { enfileirar, guardarMarcas, lerMarcas, useFila } from "./fila";
import { TopoDeCampo } from "./moldura";

export function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
	return (
		<section className="flex flex-col gap-2">
			<h2 className="font-semibold text-[12px] text-texto-2 uppercase tracking-wide">{titulo}</h2>
			{children}
		</section>
	);
}

export function TelaRoteiro({ c, geradoEm }: { c: CriativoDeCampo; geradoEm: number }) {
	const { ops } = useFila();
	const [cenas, setCenas] = useState(c.cenas);
	const [concluidaAqui, setConcluidaAqui] = useState(false);
	const [obs, setObs] = useState("");
	useEffect(() => {
		setCenas(cenasComMarcas(c, geradoEm));
	}, [c, geradoEm]);
	useEffect(() => setConcluidaAqui(concluidaNoCelular(c, geradoEm, ops)), [c, geradoEm, ops]);

	const { pode, aviso } = situacao(c, concluidaAqui);
	const feitas = cenas.filter((x) => x.gravado).length;
	const obsNaFila = ops.filter((o) => o.criativoId === c.id && o.tipo === "observacao").length;

	function marcar(i: number) {
		if (!pode) return;
		const gravado = !cenas[i]?.gravado;
		setCenas((v) => v.map((x, k) => (k === i ? { ...x, gravado } : x)));
		const m = lerMarcas(c.id);
		guardarMarcas(c.id, { ...m, cenas: { ...m.cenas, [i]: { gravado, em: Date.now() } } });
		void enfileirar(c.id, c.nome, { tipo: "cena", indice: i, gravado });
	}

	async function enviarObservacao() {
		const texto = obs.trim();
		if (!texto) return;
		await enfileirar(c.id, c.nome, { tipo: "observacao", texto });
		setObs("");
		toast.success(
			navigator.onLine ? "Observação enviada para a equipe." : "Observação guardada. Sai quando a internet voltar.",
		);
	}

	return (
		<>
			<TopoDeCampo titulo={c.nome} apoio={`${c.cliente} · ${c.formato}`} voltar="/campo">
				{cenas.length > 0 && (
					<div className="px-4 pb-3">
						<div className="flex items-center justify-between text-[13px]">
							<span className="text-texto-2">Cenas gravadas</span>
							<span className="font-semibold" data-testid="progresso-cenas">
								{feitas} de {cenas.length}
							</span>
						</div>
						<div
							className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-borda"
							role="progressbar"
							aria-label="Cenas gravadas"
							aria-valuemin={0}
							aria-valuemax={cenas.length}
							aria-valuenow={feitas}
						>
							<div
								className="h-full rounded-full bg-destaque transition-all"
								style={{ width: `${(feitas / cenas.length) * 100}%` }}
							/>
						</div>
					</div>
				)}
			</TopoDeCampo>
			<main className="flex flex-col gap-5 p-4 pb-28">
				{aviso && <p className="rounded-xl border border-borda bg-cartao px-3 py-2.5 text-sm text-texto-2">{aviso}</p>}
				{concluidaAqui && (
					<p className="rounded-xl border border-destaque/30 bg-destaque-bg px-3 py-2.5 text-destaque-escuro text-sm">
						Captação concluída neste celular. O criativo vai para Decupagem assim que a fila for enviada.
					</p>
				)}

				{(c.referencias.imagens.length > 0 || c.referencias.links.length > 0 || c.dica) && (
					<Secao titulo="Referências do briefing">
						<div className="flex gap-2">
							{c.referencias.imagens.slice(0, 2).map((r) => (
								<a
									key={r.id}
									href={r.ver}
									target="_blank"
									rel="noreferrer"
									className="size-[72px] shrink-0 overflow-hidden rounded-xl bg-borda"
								>
									{/* biome-ignore lint/performance/noImgElement: URL assinada do armazenamento, sem otimização do Next */}
									<img src={r.ver} alt={r.nome} className="size-full object-cover" />
								</a>
							))}
							{c.referencias.imagens.length === 0 && c.referencias.links.length === 0 && (
								<span className="flex size-[72px] shrink-0 items-center justify-center rounded-xl bg-borda text-texto-3">
									<ImageIcon className="size-5" aria-hidden />
								</span>
							)}
							{c.dica && (
								<p className="min-w-0 flex-1 rounded-xl border border-borda bg-cartao px-3 py-2.5 text-[13px] leading-relaxed">
									{c.dica}
								</p>
							)}
						</div>
						{c.referencias.links.map((l) => (
							<a
								key={l.url}
								href={l.url}
								target="_blank"
								rel="noreferrer"
								className="flex items-center gap-2 rounded-xl border border-borda bg-cartao px-3 py-2.5 text-sm"
							>
								<ExternalLink className="size-4 shrink-0 text-texto-3" aria-hidden />
								<span className="truncate">{l.titulo || l.url}</span>
							</a>
						))}
					</Secao>
				)}

				<Secao titulo={pode ? "Roteiro · toque para marcar" : "Roteiro"}>
					{cenas.length === 0 && (
						<p className="rounded-xl border border-borda bg-cartao px-3 py-3 text-sm text-texto-3">
							Este criativo não tem cenas no roteiro. Combine com quem escreveu e use a observação abaixo.
						</p>
					)}
					{cenas.map((cena, i) => (
						<button
							// biome-ignore lint/suspicious/noArrayIndexKey: as cenas não têm id; a ordem é a identidade
							key={i}
							type="button"
							aria-pressed={cena.gravado}
							disabled={!pode}
							onClick={() => marcar(i)}
							className={cn(
								"flex w-full items-start gap-3 rounded-xl border bg-cartao px-3 py-3 text-left transition-colors",
								cena.gravado ? "border-destaque/40 bg-destaque-bg" : "border-borda",
								pode ? "active:bg-fundo" : "cursor-default",
							)}
						>
							<span
								className={cn(
									"mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2",
									cena.gravado ? "border-destaque bg-destaque text-white" : "border-borda-forte",
								)}
								aria-hidden
							>
								{cena.gravado && <Check className="size-3.5" strokeWidth={3} />}
							</span>
							<span className="min-w-0">
								{cena.rotulo && <span className="block text-texto-3 text-xs">{cena.rotulo}</span>}
								<span className={cn("block font-medium", cena.gravado && "text-texto-2")}>
									{cena.texto || "Cena sem descrição"}
								</span>
								{cena.nota && <span className="mt-0.5 block text-[13px] text-texto-3">{cena.nota}</span>}
							</span>
						</button>
					))}
				</Secao>

				{c.editavel && (
					<Secao titulo="Observação para a equipe">
						<Textarea
							value={obs}
							onChange={(e) => setObs(e.target.value)}
							rows={3}
							maxLength={2000}
							placeholder="Ex.: cliente pediu para gravar também a fachada"
							aria-label="Observação para a equipe"
						/>
						<div className="flex items-center justify-between gap-2">
							<span className="text-texto-3 text-xs">
								{obsNaFila ? `${obsNaFila} na fila de envio` : "Vai como comentário no criativo."}
							</span>
							<Button type="button" variant="outline" size="sm" disabled={!obs.trim()} onClick={enviarObservacao}>
								Enviar observação
							</Button>
						</div>
					</Secao>
				)}
			</main>
			<div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl border-borda border-t bg-cartao px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
				<Button size="lg" className="w-full" asChild>
					<a href={`/campo/${c.id}/enviar`}>
						<Upload className="size-[18px]" aria-hidden />
						Enviar material
					</a>
				</Button>
			</div>
		</>
	);
}
