"use client";

import { AlertCircle, Check, FileVideo, Folder, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { tamanhoLegivel } from "@/components/arquivos/enviar";
import { Button } from "@/components/ui/button";
import type { CriativoDeCampo } from "@/lib/campo";
import { cn } from "@/lib/utils";
import { concluidaNoCelular, situacao } from "./estado";
import { enfileirar, guardarMarcas, lerMarcas, sabeTipoDeRede, useFila, useOnline, useSoWifi } from "./fila";
import { TopoDeCampo } from "./moldura";

type Local = { id: string; nome: string; mime: string; tamanho: number; url: string | null };

/** Miniatura de um arquivo do celular: o primeiro quadro do vídeo ou a foto. */
function Miniatura({ a }: { a: Local }) {
	const [duracao, setDuracao] = useState<string | null>(null);
	if (!a.url) return <FileVideo className="size-7 text-white/70" aria-hidden />;
	if (a.mime.startsWith("image/"))
		// biome-ignore lint/performance/noImgElement: arquivo local do celular (blob:), sem otimização do Next
		return <img src={a.url} alt="" className="absolute inset-0 size-full object-cover" />;
	if (a.mime.startsWith("video/"))
		return (
			<>
				<video
					src={`${a.url}#t=0.1`}
					muted
					playsInline
					preload="metadata"
					className="absolute inset-0 size-full object-cover"
					onLoadedMetadata={(e) => {
						const s = Math.round(e.currentTarget.duration);
						if (Number.isFinite(s)) setDuracao(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
					}}
				/>
				{duracao && (
					<span className="absolute top-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 font-medium text-[11px] text-white">
						{duracao}
					</span>
				)}
			</>
		);
	return <FileVideo className="size-7 text-white/70" aria-hidden />;
}

export function TelaEnvio({ c, geradoEm }: { c: CriativoDeCampo; geradoEm: number }) {
	const { ops, enviando, progresso, esperandoWifi } = useFila();
	const online = useOnline();
	const [soWifi, setSoWifi] = useSoWifi();
	const [tipoDeRede, setTipoDeRede] = useState(true);
	const [concluidaAqui, setConcluidaAqui] = useState(false);
	const [confirmarSemMaterial, setConfirmarSemMaterial] = useState(false);
	const entrada = useRef<HTMLInputElement>(null);
	/** Arquivos escolhidos neste celular (ficam na tela depois de enviados, com a marca de enviado). */
	const [locais, setLocais] = useState<Local[]>([]);

	useEffect(() => setTipoDeRede(sabeTipoDeRede()), []);
	useEffect(() => setConcluidaAqui(concluidaNoCelular(c, geradoEm, ops)), [c, geradoEm, ops]);

	// Arquivos que já estavam na fila quando a tela abriu (ex.: depois de recarregar sem internet).
	const urls = useRef(new Map<string, string>());
	useEffect(() => {
		setLocais((v) => {
			const conhecidos = new Set(v.map((a) => a.id));
			const novos: Local[] = [];
			for (const o of ops) {
				if (o.tipo !== "arquivo" || o.criativoId !== c.id || conhecidos.has(o.id)) continue;
				let url = urls.current.get(o.id) ?? null;
				if (!url && o.blob) {
					url = URL.createObjectURL(o.blob);
					urls.current.set(o.id, url);
				}
				novos.push({ id: o.id, nome: o.nome, mime: o.mime, tamanho: o.tamanho, url });
			}
			return novos.length ? [...v, ...novos] : v;
		});
	}, [ops, c.id]);
	useEffect(() => {
		const mapa = urls.current;
		return () => {
			for (const u of mapa.values()) URL.revokeObjectURL(u);
		};
	}, []);

	const { pode, aviso } = situacao(c, concluidaAqui);
	const naFila = new Map(ops.filter((o) => o.criativoId === c.id).map((o) => [o.id, o]));
	const pendentes = locais.filter((a) => naFila.has(a.id));
	// Depois de enviado, o arquivo volta do servidor na lista do material: mostra só a miniatura local.
	const enviadosAqui = new Set(locais.filter((a) => !naFila.has(a.id)).map((a) => a.nome));
	const material = c.material.filter((m) => !enviadosAqui.has(m.nome));
	const enviados = material.length + locais.length - pendentes.length;
	const total = material.length + locais.length;
	const bytes = material.reduce((s, m) => s + m.tamanhoBytes, 0) + locais.reduce((s, a) => s + a.tamanho, 0);
	const concluirNaFila = ops.some((o) => o.criativoId === c.id && o.tipo === "concluir");

	async function adicionar(arquivos: FileList | null) {
		if (!arquivos?.length) return;
		void navigator.storage?.persist?.().catch(() => {});
		for (const f of Array.from(arquivos)) {
			try {
				const op = await enfileirar(c.id, c.nome, {
					tipo: "arquivo",
					nome: f.name,
					mime: f.type || "application/octet-stream",
					tamanho: f.size,
					blob: f,
				});
				const url = URL.createObjectURL(f);
				urls.current.set(op.id, url);
				setLocais((v) =>
					v.some((a) => a.id === op.id) ? v : [...v, { id: op.id, nome: f.name, mime: f.type, tamanho: f.size, url }],
				);
			} catch {
				toast.error(`Não coube "${f.name}" no celular. Libere espaço ou envie pelo computador.`);
			}
		}
		if (entrada.current) entrada.current.value = "";
	}

	async function concluir() {
		if (!pode) return;
		if (total === 0 && !confirmarSemMaterial) {
			setConfirmarSemMaterial(true);
			return;
		}
		await enfileirar(c.id, c.nome, { tipo: "concluir" });
		guardarMarcas(c.id, { ...lerMarcas(c.id), concluidoEm: Date.now() });
		setConcluidaAqui(true);
	}

	return (
		<>
			<TopoDeCampo titulo="Enviar material" apoio={`${c.nome} · ${c.cliente}`} voltar={`/campo/${c.id}`} />
			<main className="flex flex-col gap-4 p-4 pb-48">
				{aviso && <p className="rounded-xl border border-borda bg-cartao px-3 py-2.5 text-sm text-texto-2">{aviso}</p>}
				<div className="flex items-center gap-3 rounded-xl border border-borda bg-cartao px-3 py-3 text-sm">
					<Folder className="size-5 shrink-0 text-texto-2" strokeWidth={1.8} aria-hidden />
					<span className="min-w-0 flex-1 text-texto-3">
						{c.noDrive ? "Vai direto para a pasta do criativo no Drive · " : "Vai para "}
						<span className="font-semibold text-texto">Material bruto · {c.nome}</span>
					</span>
					{c.pasta && (
						<a
							href={c.pasta.url}
							target="_blank"
							rel="noreferrer"
							className="shrink-0 font-medium text-destaque text-xs"
						>
							Pasta no Drive
						</a>
					)}
				</div>

				<ul className="grid grid-cols-3 gap-2.5" aria-label="Material">
					{material.map((m) => (
						<li
							key={m.id}
							className="relative flex aspect-[3/4] flex-col items-center justify-center gap-1 overflow-hidden rounded-xl bg-texto p-2 text-center"
						>
							<FileVideo className="size-7 text-white/70" aria-hidden />
							<span className="line-clamp-2 break-all text-[11px] text-white/80">{m.nome}</span>
							<span
								className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-destaque text-white"
								title="Enviado"
							>
								<Check className="size-3" strokeWidth={3} aria-label="Enviado" />
							</span>
						</li>
					))}
					{locais.map((a) => {
						const op = naFila.get(a.id);
						const erro = op?.erro;
						const subindo = enviando === a.id;
						const pct = progresso[a.id] ?? 0;
						return (
							<li
								key={a.id}
								data-arquivo={a.nome}
								data-estado={!op ? "enviado" : erro ? "erro" : subindo ? "enviando" : "fila"}
								className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-texto"
							>
								<Miniatura a={a} />
								{!op && (
									<span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-destaque text-white">
										<Check className="size-3" strokeWidth={3} aria-label="Enviado" />
									</span>
								)}
								{erro && (
									<span className="absolute inset-x-1.5 top-1.5 flex items-center gap-1 rounded bg-erro px-1.5 py-0.5 text-[10px] text-white">
										<AlertCircle className="size-3 shrink-0" aria-hidden /> Erro: veja em Envios
									</span>
								)}
								{op && !erro && (
									<span className="absolute inset-x-0 bottom-0 bg-black/55 px-2 pt-1 pb-1.5 text-[10px] text-white">
										{subindo
											? `Enviando ${pct}%`
											: esperandoWifi.includes(c.id)
												? "Esperando Wi-Fi"
												: online
													? "Na fila"
													: "Sem internet · na fila"}
										<span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/25">
											<span className="block h-full bg-white" style={{ width: `${subindo ? pct : 0}%` }} />
										</span>
									</span>
								)}
							</li>
						);
					})}
					{pode && (
						<li>
							<label className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-borda-forte border-dashed bg-cartao text-sm text-texto-2 active:bg-fundo">
								<Plus className="size-6" strokeWidth={1.8} aria-hidden />
								Adicionar
								<input
									ref={entrada}
									type="file"
									accept="video/*,image/*,audio/*"
									multiple
									className="sr-only"
									onChange={(e) => void adicionar(e.target.files)}
								/>
							</label>
						</li>
					)}
				</ul>

				<p className="text-sm text-texto-2" data-testid="resumo-envio">
					{total === 0
						? "Nenhum arquivo ainda. Toque em Adicionar para escolher da galeria ou gravar."
						: `${total} ${total === 1 ? "arquivo" : "arquivos"} · ${tamanhoLegivel(bytes)} · ${
								pendentes.length ? `${enviados} enviados, ${pendentes.length} na fila` : "tudo enviado"
							}`}
				</p>

				<label className="flex cursor-pointer items-start gap-3 rounded-xl border border-borda bg-cartao px-3 py-3 text-sm">
					<input
						type="checkbox"
						checked={soWifi}
						onChange={(e) => setSoWifi(e.target.checked)}
						className="mt-0.5 size-[18px] shrink-0 accent-destaque"
					/>
					<span>
						Enviar só no Wi-Fi
						{soWifi && !tipoDeRede && (
							<span className="mt-0.5 block text-texto-3 text-xs">
								Este celular não informa se está no Wi-Fi ou nos dados móveis; os arquivos sobem em qualquer conexão.
							</span>
						)}
					</span>
				</label>

				{concluidaAqui && (
					<div className="rounded-xl border border-destaque/30 bg-destaque-bg px-4 py-3" role="status">
						<p className="font-semibold text-destaque-escuro">Captação concluída</p>
						<p className="mt-0.5 text-destaque-escuro text-sm">
							{concluirNaFila ? (
								<>
									Fica na fila deste celular: quando a internet voltar, os arquivos terminam de subir e o criativo vai
									para <strong>Decupagem</strong>.
								</>
							) : (
								<>
									O criativo foi para <strong>Decupagem</strong> e continua com você.
								</>
							)}
						</p>
					</div>
				)}
			</main>
			<div className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-xl flex-col gap-2 border-borda border-t bg-cartao px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
				{!concluidaAqui && pode && (
					<>
						<Button type="button" size="lg" className="w-full" onClick={() => void concluir()}>
							{confirmarSemMaterial ? "Concluir mesmo sem material" : "Concluir captação"}
						</Button>
						<p className={cn("text-center text-xs", confirmarSemMaterial ? "text-erro" : "text-texto-3")}>
							{confirmarSemMaterial
								? "Nenhum arquivo foi adicionado. Toque de novo para concluir assim mesmo."
								: "O criativo avança para Decupagem"}
						</p>
					</>
				)}
				<Button variant="outline" size="lg" className="w-full" asChild>
					<a href="/campo">Voltar para hoje</a>
				</Button>
			</div>
		</>
	);
}
