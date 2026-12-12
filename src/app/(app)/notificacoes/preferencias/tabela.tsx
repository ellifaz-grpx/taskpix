"use client";

import { useState } from "react";
import { toast } from "sonner";
import { EVENTOS, type Evento, SO_EMAIL } from "@/lib/eventos";
import { cn } from "@/lib/utils";
import { mudarPreferencia } from "../acoes";

type Pref = { evento: Evento; sistema: boolean; email: boolean };

function Chave({
	ligado,
	rotulo,
	onChange,
	desativado,
}: {
	ligado: boolean;
	rotulo: string;
	onChange: (v: boolean) => void;
	desativado?: boolean;
}) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={ligado}
			aria-label={rotulo}
			disabled={desativado}
			onClick={() => onChange(!ligado)}
			className={cn(
				"relative h-6 w-10 flex-none rounded-full transition-colors disabled:opacity-30",
				ligado ? "bg-destaque" : "bg-[#D6D3D1]",
			)}
		>
			<span
				aria-hidden
				className={cn(
					"absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform",
					ligado && "translate-x-4",
				)}
			/>
		</button>
	);
}

export function TabelaPreferencias({ prefs: iniciais }: { prefs: Pref[] }) {
	const [prefs, setPrefs] = useState(iniciais);
	async function mudar(evento: Evento, canal: "sistema" | "email", valor: boolean) {
		setPrefs((l) => l.map((p) => (p.evento === evento ? { ...p, [canal]: valor } : p)));
		const r = await mudarPreferencia(evento, canal, valor);
		if (!r.ok) {
			setPrefs((l) => l.map((p) => (p.evento === evento ? { ...p, [canal]: !valor } : p)));
			return void toast.error(r.erro);
		}
	}
	return (
		<section className="overflow-hidden rounded-2xl border border-borda bg-cartao">
			<div className="grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-3 border-borda border-b px-5 py-3 font-semibold text-texto-3 text-xs">
				<span>Evento</span>
				<span className="text-center">Sininho</span>
				<span className="text-center">E-mail</span>
			</div>
			<ul className="divide-y divide-borda">
				{prefs.map((p) => {
					const soEmail = SO_EMAIL.includes(p.evento);
					const nome = EVENTOS[p.evento].nome;
					return (
						<li key={p.evento} className="grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-3 px-5 py-3.5">
							<span className="text-sm">{nome}</span>
							<span className="flex justify-center">
								{soEmail ? (
									<span className="text-suave text-xs">—</span>
								) : (
									<Chave
										ligado={p.sistema}
										rotulo={`${nome} no sininho`}
										onChange={(v) => mudar(p.evento, "sistema", v)}
									/>
								)}
							</span>
							<span className="flex justify-center">
								<Chave ligado={p.email} rotulo={`${nome} por e-mail`} onChange={(v) => mudar(p.evento, "email", v)} />
							</span>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
