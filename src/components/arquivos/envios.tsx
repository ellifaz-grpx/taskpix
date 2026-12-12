"use client";

import { CircleAlert, CircleCheck, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { DonoProducao } from "@/app/(app)/arquivos/acoes";
import * as acoes from "@/app/(app)/arquivos/acoes";
import { enviarArquivo, tamanhoLegivel } from "@/components/arquivos/enviar";
import { cn } from "@/lib/utils";

const LIMITE = 2 * 1024 ** 3;

type Envio = {
	id: string;
	nome: string;
	tamanho: number;
	onde: string;
	pct: number;
	estado: "enviando" | "pronto" | "erro";
	erro?: string;
	parar?: () => void;
};

type Contexto = {
	/** Envia em segundo plano: a pessoa pode sair da tela e o envio continua. Se um arquivo falha, os outros seguem. */
	enviar: (arquivos: File[], dono: DonoProducao, onde: string) => void;
	ativos: number;
};

const Ctx = createContext<Contexto | null>(null);

export function useEnvios() {
	const c = useContext(Ctx);
	if (!c) throw new Error("useEnvios fora do ProvedorDeEnvios");
	return c;
}

export function ProvedorDeEnvios({ children }: { children: React.ReactNode }) {
	const router = useRouter();
	const [envios, setEnvios] = useState<Envio[]>([]);
	const [aberto, setAberto] = useState(true);
	const seq = useRef(0);
	const ativos = envios.filter((e) => e.estado === "enviando").length;

	const mudar = useCallback((id: string, m: Partial<Envio>) => {
		setEnvios((l) => l.map((e) => (e.id === id ? { ...e, ...m } : e)));
	}, []);

	// Fechar a aba no meio de um envio perde o arquivo: o navegador pergunta antes.
	useEffect(() => {
		if (!ativos) return;
		const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener("beforeunload", aviso);
		return () => window.removeEventListener("beforeunload", aviso);
	}, [ativos]);

	const enviarUm = useCallback(
		async (f: File, dono: DonoProducao, onde: string) => {
			const id = `e${++seq.current}`;
			const controle = new AbortController();
			setEnvios((l) => [
				...l,
				{ id, nome: f.name, tamanho: f.size, onde, pct: 0, estado: "enviando", parar: () => controle.abort() },
			]);
			setAberto(true);
			if (f.size > LIMITE) {
				mudar(id, { estado: "erro", erro: "Passa de 2 GB. Coloque na pasta do Drive e cole o link." });
				return false;
			}
			const p = await acoes.prepararEnvio(dono, { nome: f.name, mime: f.type, tamanho: f.size });
			if (!p.ok) {
				mudar(id, { estado: "erro", erro: p.erro });
				return false;
			}
			try {
				const e = await enviarArquivo(f, p.dados, (pct) => mudar(id, { pct }), controle.signal);
				const r = await acoes.confirmarEnvio(dono, { ...e, nome: f.name, mime: f.type });
				if (!r.ok) throw new Error(r.erro);
				mudar(id, { estado: "pronto", pct: 100, parar: undefined });
				return true;
			} catch (e) {
				if (p.dados.modo === "partes")
					void acoes.cancelarEnvio(dono, { chave: p.dados.chave, envioId: p.dados.envioId });
				const cancelado = controle.signal.aborted;
				mudar(id, {
					estado: "erro",
					parar: undefined,
					erro: cancelado
						? "Envio cancelado."
						: e instanceof Error && e.message && !e.message.startsWith("HTTP") && e.message !== "rede"
							? e.message
							: "A conexão caiu. Tente de novo.",
				});
				return false;
			}
		},
		[mudar],
	);

	const enviar = useCallback(
		(arquivos: File[], dono: DonoProducao, onde: string) => {
			void Promise.all(arquivos.map((f) => enviarUm(f, dono, onde))).then((r) => {
				const ok = r.filter(Boolean).length;
				if (ok) {
					toast(ok === 1 ? "Arquivo enviado" : `${ok} arquivos enviados`);
					router.refresh();
				}
			});
		},
		[enviarUm, router],
	);

	const limpar = () => setEnvios((l) => l.filter((e) => e.estado === "enviando"));

	return (
		<Ctx.Provider value={{ enviar, ativos }}>
			{children}
			{envios.length > 0 && (
				<section
					aria-label="Envios de arquivos"
					className="fixed right-3 bottom-24 z-40 w-[min(360px,calc(100vw-24px))] rounded-2xl border border-borda bg-cartao shadow-lg lg:right-6 lg:bottom-6"
				>
					<header className="flex items-center gap-2 border-borda border-b px-4 py-3">
						<Upload className="size-4 text-suave" aria-hidden />
						<button
							type="button"
							onClick={() => setAberto((a) => !a)}
							className="flex-1 text-left font-semibold text-sm"
						>
							{ativos ? `Enviando ${ativos} ${ativos === 1 ? "arquivo" : "arquivos"}` : "Envios concluídos"}
						</button>
						{!ativos && (
							<button
								type="button"
								onClick={limpar}
								aria-label="Fechar lista de envios"
								className="rounded-md p-1 text-suave hover:bg-secondary"
							>
								<X className="size-4" />
							</button>
						)}
					</header>
					{aberto && (
						<ul className="flex max-h-72 flex-col gap-1 overflow-y-auto p-2">
							{envios.map((e) => (
								<li key={e.id} className="flex flex-col gap-1.5 rounded-lg px-2 py-2 text-sm">
									<span className="flex items-center gap-2">
										{e.estado === "pronto" && <CircleCheck className="size-4 shrink-0 text-destaque" aria-hidden />}
										{e.estado === "erro" && <CircleAlert className="size-4 shrink-0 text-erro" aria-hidden />}
										<span className="min-w-0 flex-1 truncate font-medium">{e.nome}</span>
										<span className="shrink-0 text-suave text-xs tabular-nums">
											{e.estado === "enviando" ? `${e.pct}%` : tamanhoLegivel(e.tamanho)}
										</span>
										{e.parar && (
											<button
												type="button"
												onClick={e.parar}
												aria-label={`Cancelar o envio de ${e.nome}`}
												className="rounded-md p-0.5 text-suave hover:bg-secondary"
											>
												<X className="size-3.5" />
											</button>
										)}
									</span>
									{e.estado === "enviando" && (
										<span className="h-1.5 overflow-hidden rounded-full bg-secondary">
											<span
												className="block h-full rounded-full bg-destaque transition-[width]"
												style={{ width: `${e.pct}%` }}
											/>
										</span>
									)}
									<span className={cn("text-xs", e.estado === "erro" ? "text-erro" : "text-suave")}>
										{e.estado === "erro" ? e.erro : e.onde}
									</span>
								</li>
							))}
						</ul>
					)}
				</section>
			)}
		</Ctx.Provider>
	);
}
