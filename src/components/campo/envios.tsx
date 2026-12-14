"use client";

import {
	AlertCircle,
	CheckCircle2,
	CloudOff,
	FileVideo,
	ListChecks,
	MessageSquare,
	RefreshCw,
	Send,
	Wifi,
} from "lucide-react";
import { tamanhoLegivel } from "@/components/arquivos/enviar";
import { Button } from "@/components/ui/button";
import { descartar, type Operacao, processar, tentarDeNovo, useFila, useOnline } from "./fila";

function descrever(o: Operacao) {
	if (o.tipo === "cena")
		return { icone: ListChecks, texto: `Cena ${o.indice + 1} ${o.gravado ? "gravada" : "desmarcada"}` };
	if (o.tipo === "observacao")
		return { icone: MessageSquare, texto: `Observação: “${o.texto.slice(0, 60)}${o.texto.length > 60 ? "…" : ""}”` };
	if (o.tipo === "concluir") return { icone: Send, texto: "Concluir captação (vai para Decupagem)" };
	return { icone: FileVideo, texto: `${o.nome} · ${tamanhoLegivel(o.tamanho)}` };
}

export function TelaEnvios() {
	const { ops, enviando, progresso, esperandoWifi, carregada } = useFila();
	const online = useOnline();
	return (
		<>
			<header className="border-borda border-b bg-cartao px-5 pt-5 pb-4">
				<h1 className="font-bold text-2xl tracking-tight">Envios</h1>
				<p className="mt-1 text-sm text-texto-2">
					{!carregada
						? "Lendo a fila deste celular…"
						: ops.length === 0
							? "Nada na fila. Tudo o que foi feito em campo já chegou à equipe."
							: `${ops.length} ${ops.length === 1 ? "item" : "itens"} na fila deste celular.`}
				</p>
			</header>
			<main className="flex flex-col gap-3 p-4">
				{ops.length > 0 && (
					<div className="flex items-center gap-2 rounded-xl border border-borda bg-cartao px-3 py-2.5 text-sm text-texto-2">
						{online ? (
							<Wifi className="size-4 shrink-0" aria-hidden />
						) : (
							<CloudOff className="size-4 shrink-0" aria-hidden />
						)}
						<span className="flex-1">
							{online
								? "Com internet: a fila sai em ordem, um item por vez."
								: "Sem internet: a fila sai sozinha quando o sinal voltar."}
						</span>
						{online && (
							<Button type="button" variant="outline" size="sm" onClick={() => void processar()}>
								<RefreshCw className="size-3.5" aria-hidden /> Enviar agora
							</Button>
						)}
					</div>
				)}
				{carregada && ops.length === 0 && (
					<div className="mt-6 flex flex-col items-center gap-2 text-center text-texto-3">
						<CheckCircle2 className="size-8 text-destaque" strokeWidth={1.6} aria-hidden />
						<p className="text-sm">Fila vazia</p>
					</div>
				)}
				<ul className="flex flex-col gap-2">
					{ops.map((o) => {
						const { icone: Icone, texto } = descrever(o);
						const subindo = enviando === o.id;
						return (
							<li key={o.id} className="rounded-xl border border-borda bg-cartao px-3 py-3" data-op={o.tipo}>
								<div className="flex items-start gap-3">
									<Icone className="mt-0.5 size-4 shrink-0 text-texto-3" aria-hidden />
									<div className="min-w-0 flex-1">
										<p className="truncate text-sm">{texto}</p>
										<p className="truncate text-texto-3 text-xs">{o.criativo}</p>
										{o.erro ? (
											<p className="mt-1 flex items-start gap-1 text-erro text-xs">
												<AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
												{o.erro}
											</p>
										) : (
											<p className="mt-1 text-texto-2 text-xs">
												{subindo
													? o.tipo === "arquivo"
														? `Enviando ${progresso[o.id] ?? 0}%`
														: "Enviando…"
													: esperandoWifi.includes(o.criativoId) && o.tipo === "arquivo"
														? "Esperando Wi-Fi"
														: "Na fila"}
											</p>
										)}
									</div>
								</div>
								{o.erro && (
									<div className="mt-2 flex justify-end gap-2">
										<Button type="button" variant="outline" size="sm" onClick={() => void descartar(o.id)}>
											Descartar
										</Button>
										<Button type="button" size="sm" onClick={() => void tentarDeNovo(o.id)}>
											Tentar de novo
										</Button>
									</div>
								)}
							</li>
						);
					})}
				</ul>
			</main>
		</>
	);
}
