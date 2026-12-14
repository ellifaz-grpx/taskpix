"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import * as arquivos from "@/app/(app)/arquivos/acoes";
import { comentar } from "@/app/(app)/criativos/acoes";
import * as campo from "@/app/(campo)/campo/acoes";
import { enviarArquivo } from "@/components/arquivos/enviar";
import { enviarParaDrive } from "@/components/campo/drive-envio";

/**
 * Fila da captação em campo, guardada no IndexedDB do celular.
 * Tudo o que se faz em campo (marcar cena, observação, arquivo, concluir) entra aqui primeiro
 * e sai para o servidor quando há internet, na ordem em que foi feito.
 */

type Base = { id: string; criativoId: string; criativo: string; criadoEm: number; erro?: string };
export type Operacao = Base &
	(
		| { tipo: "cena"; indice: number; gravado: boolean }
		| { tipo: "observacao"; texto: string }
		| { tipo: "arquivo"; nome: string; mime: string; tamanho: number; blob: Blob }
		| { tipo: "concluir" }
	);
type SemBase<T> = T extends Base ? Omit<T, keyof Base> : never;
export type NovaOperacao = SemBase<Operacao>;

const BANCO = "girapix-campo";
const LOJA = "fila";

function abrir() {
	return new Promise<IDBDatabase>((resolve, reject) => {
		const r = indexedDB.open(BANCO, 1);
		r.onupgradeneeded = () => r.result.createObjectStore(LOJA, { keyPath: "id" });
		r.onsuccess = () => resolve(r.result);
		r.onerror = () => reject(r.error);
	});
}

async function naLoja<T>(modo: IDBTransactionMode, fazer: (loja: IDBObjectStore) => IDBRequest<T>) {
	const banco = await abrir();
	try {
		return await new Promise<T>((resolve, reject) => {
			const tx = banco.transaction(LOJA, modo);
			const req = fazer(tx.objectStore(LOJA));
			tx.oncomplete = () => resolve(req.result);
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		banco.close();
	}
}

const todas = () =>
	naLoja<Operacao[]>("readonly", (l) => l.getAll()).then((ops) => ops.sort((a, b) => a.criadoEm - b.criadoEm));
const gravar = (op: Operacao) => naLoja("readwrite", (l) => l.put(op));
const apagar = (id: string) => naLoja("readwrite", (l) => l.delete(id));

// ── Estado compartilhado entre as telas ─────────────────────────────────
export type EstadoFila = {
	ops: Operacao[];
	/** Progresso (0–100) do arquivo que está subindo agora. */
	progresso: Record<string, number>;
	enviando: string | null;
	/** Criativos com arquivo segurado porque o celular está em dados móveis e "Só no Wi-Fi" está ligado. */
	esperandoWifi: string[];
	carregada: boolean;
};
let estado: EstadoFila = { ops: [], progresso: {}, enviando: null, esperandoWifi: [], carregada: false };
const ouvintes = new Set<() => void>();
function mudar(parcial: Partial<EstadoFila>) {
	estado = { ...estado, ...parcial };
	for (const o of ouvintes) o();
}
async function recarregar() {
	mudar({ ops: await todas(), carregada: true });
}

const VAZIO = estado;
export function useFila() {
	useEffect(() => {
		if (!estado.carregada) void recarregar().then(processar);
	}, []);
	return useSyncExternalStore(
		(o) => {
			ouvintes.add(o);
			return () => ouvintes.delete(o);
		},
		() => estado,
		() => VAZIO,
	);
}

export function useOnline() {
	return useSyncExternalStore(
		(o) => {
			window.addEventListener("online", o);
			window.addEventListener("offline", o);
			return () => {
				window.removeEventListener("online", o);
				window.removeEventListener("offline", o);
			};
		},
		() => navigator.onLine,
		() => true,
	);
}

// ── Preferência "Enviar só no Wi-Fi" ────────────────────────────────────
const CHAVE_WIFI = "girapix-campo:so-wifi";
type Conexao = { type?: string; addEventListener?: (t: string, f: () => void) => void };
const conexao = () => (navigator as Navigator & { connection?: Conexao }).connection;
/** O navegador informa o tipo de rede? (Chrome no Android sim; Safari no iPhone não.) */
export const sabeTipoDeRede = () => typeof conexao()?.type === "string";
const emDadosMoveis = () => conexao()?.type === "cellular";

export function useSoWifi() {
	const [ligado, setLigado] = useState(false);
	useEffect(() => setLigado(localStorage.getItem(CHAVE_WIFI) === "1"), []);
	return [
		ligado,
		(v: boolean) => {
			localStorage.setItem(CHAVE_WIFI, v ? "1" : "0");
			setLigado(v);
			void processar();
		},
	] as const;
}

// ── Entrada na fila ─────────────────────────────────────────────────────
export async function enfileirar(criativoId: string, criativo: string, nova: NovaOperacao) {
	const op = { ...nova, id: crypto.randomUUID(), criativoId, criativo, criadoEm: Date.now() } as Operacao;
	await gravar(op);
	await recarregar();
	void processar();
	return op;
}

export async function descartar(id: string) {
	await apagar(id);
	await recarregar();
}

/** Volta uma operação com erro para a fila (ex.: depois de entrar de novo no sistema). */
export async function tentarDeNovo(id: string) {
	const op = estado.ops.find((o) => o.id === id);
	if (!op) return;
	await gravar({ ...op, erro: undefined });
	await recarregar();
	void processar();
}

// ── Envio ───────────────────────────────────────────────────────────────
/** Resultado de uma action: ok, recusada pelo servidor (fica com erro) ou sem rede (tenta mais tarde). */
class SemRede extends Error {}

async function enviarOperacao(op: Operacao): Promise<{ ok: true } | { ok: false; erro: string }> {
	const chamar = async <R extends { ok: boolean }>(f: () => Promise<R>) => {
		try {
			return await f();
		} catch {
			throw new SemRede();
		}
	};
	if (op.tipo === "cena") return chamar(() => campo.marcarCena(op.criativoId, op.indice, op.gravado));
	if (op.tipo === "observacao")
		return chamar(() => comentar(op.criativoId, { texto: `Em campo: ${op.texto}`, mencoes: [] }));
	if (op.tipo === "concluir") return chamar(() => campo.concluirCaptacao(op.criativoId));
	const novo = { nome: op.nome, mime: op.mime, tamanho: op.tamanho };
	const d = await chamar(() => campo.prepararEnvioDrive(op.criativoId, novo));
	if (!d.ok) return d;
	if (d.dados) {
		// Vai direto para a pasta do criativo no Drive.
		let fileId: string;
		try {
			fileId = await enviarParaDrive(d.dados.url, op.blob, (pct) =>
				mudar({ progresso: { ...estado.progresso, [op.id]: pct } }),
			);
		} catch {
			throw new SemRede();
		}
		return chamar(() => campo.confirmarEnvioDrive(op.criativoId, { fileId, nome: op.nome, mime: op.mime }));
	}
	const dono = { tipo: "criativo" as const, id: op.criativoId, categoria: "conteudo" as const };
	const p = await chamar(() => arquivos.prepararEnvio(dono, { nome: op.nome, mime: op.mime, tamanho: op.tamanho }));
	if (!p.ok) return p;
	const arquivo = new File([op.blob], op.nome, { type: op.mime });
	let enviado: Awaited<ReturnType<typeof enviarArquivo>>;
	try {
		enviado = await enviarArquivo(arquivo, p.dados, (pct) =>
			mudar({ progresso: { ...estado.progresso, [op.id]: pct } }),
		);
	} catch {
		if (p.dados.modo === "partes")
			void arquivos.cancelarEnvio(dono, { chave: p.dados.chave, envioId: p.dados.envioId }).catch(() => {});
		throw new SemRede();
	}
	return chamar(() => arquivos.confirmarEnvio(dono, { ...enviado, nome: op.nome, mime: op.mime }));
}

let rodando = false;
let nova = false;
let espera: ReturnType<typeof setTimeout> | undefined;

/** Manda a fila, uma operação por vez. Um erro ou um arquivo esperando Wi-Fi segura só o criativo dele. */
export async function processar(): Promise<void> {
	if (typeof window === "undefined") return;
	if (rodando) {
		nova = true;
		return;
	}
	rodando = true;
	clearTimeout(espera);
	try {
		do {
			nova = false;
			const ops = await todas();
			const segurados = new Set<string>();
			const wifi: string[] = [];
			const soWifi = localStorage.getItem(CHAVE_WIFI) === "1";
			for (const op of ops) {
				if (op.erro || segurados.has(op.criativoId)) {
					segurados.add(op.criativoId);
					continue;
				}
				if (!navigator.onLine) break;
				if (op.tipo === "arquivo" && soWifi && emDadosMoveis()) {
					segurados.add(op.criativoId);
					wifi.push(op.criativoId);
					continue;
				}
				mudar({ enviando: op.id });
				try {
					const r = await enviarOperacao(op);
					if (r.ok) await apagar(op.id);
					else await gravar({ ...op, erro: r.erro });
				} catch {
					// Sem rede no meio do caminho: para tudo e tenta de novo daqui a pouco.
					espera = setTimeout(() => void processar(), 15_000);
					nova = false;
					break;
				} finally {
					const { [op.id]: _, ...resto } = estado.progresso;
					mudar({ enviando: null, progresso: resto });
					await recarregar();
				}
			}
			mudar({ esperandoWifi: wifi });
		} while (nova);
	} finally {
		rodando = false;
	}
}

if (typeof window !== "undefined") {
	window.addEventListener("online", () => void processar());
	conexao()?.addEventListener?.("change", () => void processar());
}

// ── Marcas locais: o que foi feito no celular vale até o servidor mostrar algo mais novo ──
type Marcas = { cenas: Record<number, { gravado: boolean; em: number }>; concluidoEm?: number };
const chaveMarcas = (id: string) => `girapix-campo:marcas:${id}`;
export function lerMarcas(id: string): Marcas {
	try {
		return JSON.parse(localStorage.getItem(chaveMarcas(id)) ?? "") as Marcas;
	} catch {
		return { cenas: {} };
	}
}
export function guardarMarcas(id: string, m: Marcas) {
	localStorage.setItem(chaveMarcas(id), JSON.stringify(m));
}

/** Pede ao service worker para guardar estas telas e abrir sem internet depois. */
export function guardarParaSemInternet(urls: string[]) {
	if (!("serviceWorker" in navigator)) return;
	void navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ tipo: "guardar", urls }));
}
