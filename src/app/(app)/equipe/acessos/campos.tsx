"use client";

import { AREAS, type Area, type Perfil } from "@/lib/fluxo";
import { ROTULO_AREA } from "@/lib/formato";
import { PERFIS, ROTULO_PERFIL } from "@/lib/permissoes";
import { cn } from "@/lib/utils";

const DESCRICAO_PERFIL: Record<Perfil, string> = {
	direcao: "Tudo, inclusive status de clientes, contratos e configurações",
	gestor: "Cria projetos e pautas e atribui criativos",
	colaborador: "Produz e avança os criativos da sua área",
};

/** Perfil em cartões (design/Convite.dc.html). */
export function EscolherPerfil({ valor, mudar }: { valor: Perfil; mudar: (p: Perfil) => void }) {
	return (
		<fieldset className="flex flex-col gap-2">
			<legend className="mb-2 font-semibold text-[13px] text-texto-2">Perfil</legend>
			<div className="grid gap-2 sm:grid-cols-3">
				{PERFIS.map((p) => (
					<label
						key={p}
						className={cn(
							"flex cursor-pointer flex-col gap-1 rounded-xl p-3 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
							valor === p
								? "border-2 border-destaque bg-destaque-bg"
								: "border border-borda-forte bg-cartao hover:bg-secondary",
						)}
					>
						<input
							type="radio"
							name="perfil"
							value={p}
							checked={valor === p}
							onChange={() => mudar(p)}
							className="sr-only"
						/>
						<span className="font-semibold text-sm">{ROTULO_PERFIL[p]}</span>
						<span className="text-suave text-xs leading-snug">{DESCRICAO_PERFIL[p]}</span>
					</label>
				))}
			</div>
		</fieldset>
	);
}

/** Áreas como botões liga/desliga. */
export function EscolherAreas({ valor, mudar }: { valor: Area[]; mudar: (a: Area[]) => void }) {
	return (
		<fieldset className="flex flex-col gap-2">
			<legend className="mb-2 font-semibold text-[13px] text-texto-2">
				Áreas <span className="font-normal text-suave">· definem a bandeja da pessoa</span>
			</legend>
			<div className="flex flex-wrap gap-2">
				{AREAS.map((a) => {
					const on = valor.includes(a);
					return (
						<button
							key={a}
							type="button"
							aria-pressed={on}
							onClick={() => mudar(on ? valor.filter((x) => x !== a) : [...valor, a])}
							className={cn(
								"h-9 rounded-full border px-3.5 font-semibold text-[13px]",
								on
									? "border-texto bg-texto text-white"
									: "border-borda-forte bg-cartao text-texto-2 hover:bg-secondary",
							)}
						>
							{ROTULO_AREA[a]}
						</button>
					);
				})}
			</div>
		</fieldset>
	);
}

/** "Os criativos em Preparação vão aparecer na bandeja dele." */
export function textoDaBandeja(areas: Area[]) {
	const passos = [
		areas.includes("captacao") ? "Preparação" : null,
		areas.includes("criacao") ? "Organização" : null,
	].filter(Boolean);
	return passos.length
		? `Os criativos em ${passos.join(" e ")} vão aparecer na bandeja da pessoa.`
		: "A pessoa não terá bandeja de recebimento.";
}

export const campoSelect =
	"h-11 w-full rounded-lg border border-input bg-cartao px-3 text-[15px] text-texto outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";
