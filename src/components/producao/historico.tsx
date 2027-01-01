import { rotuloDoStatus, type StatusCriativo } from "@/lib/fluxo";
import { dataCurta } from "@/lib/formato";

export type EventoHistorico = {
	id: string;
	em: string;
	por: string;
	texto: string;
	criativo?: string;
};

const VERBO: Record<string, string> = {
	criar: "criou",
	puxar: "puxou para si",
	avancar: "avançou",
	atalho: "usou o atalho",
	ajuste_cliente: "pediu ajuste",
	aprovado_cliente: "aprovou",
	reatribuir: "trocou o responsável",
	formato: "mudou o formato",
};

/** Frase de uma transição: "Carla puxou para si · Preparação → Captação". */
export function textoDaTransicao(t: {
	tipo: string;
	de: string | null;
	para: string;
	etapaDe?: string | null;
	etapaPara?: string | null;
}) {
	const verbo = VERBO[t.tipo] ?? t.tipo;
	if (t.tipo === "formato") return `${verbo} · ${t.etapaDe} → ${t.etapaPara}`;
	// Tarefa: as etapas têm nome próprio.
	if (t.etapaPara) {
		if (t.tipo === "criar") return `${verbo} a tarefa`;
		return `${verbo} · ${t.etapaDe ? `${t.etapaDe} → ` : ""}${t.etapaPara}`;
	}
	if (t.tipo === "criar") return `${verbo} o criativo`;
	if (t.tipo === "reatribuir")
		return t.de && t.de !== t.para
			? `atribuiu da bandeja · ${rotuloDoStatus(t.de as StatusCriativo)} → ${rotuloDoStatus(t.para as StatusCriativo)}`
			: verbo;
	return `${verbo} · ${t.de ? `${rotuloDoStatus(t.de as StatusCriativo)} → ` : ""}${rotuloDoStatus(t.para as StatusCriativo)}`;
}

const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export function Historico({
	eventos,
	vazio = "Nada no histórico ainda.",
}: {
	eventos: EventoHistorico[];
	vazio?: string;
}) {
	if (!eventos.length) return <p className="text-sm text-suave">{vazio}</p>;
	return (
		<ol className="flex flex-col">
			{eventos.map((e) => {
				const d = new Date(e.em);
				return (
					<li
						key={e.id}
						className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 border-borda border-b py-2.5 text-sm last:border-0"
					>
						<span className="text-suave text-xs tabular-nums leading-5">
							{dataCurta(d)} · {hora.format(d)}
						</span>
						<span className="text-texto-2">
							<strong className="font-semibold text-texto">{e.por}</strong> {e.texto}
							{e.criativo && <span className="text-suave"> · {e.criativo}</span>}
						</span>
					</li>
				);
			})}
		</ol>
	);
}
