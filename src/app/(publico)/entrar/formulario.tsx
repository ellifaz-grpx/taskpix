"use client";

import { Eye, EyeOff } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type EstadoEntrar, entrar } from "./acoes";

export function FormularioEntrar({ voltar }: { voltar?: string }) {
	const [estado, acao, enviando] = useActionState<EstadoEntrar, FormData>(entrar, {});
	const [senhaVisivel, setSenhaVisivel] = useState(false);
	return (
		<form action={acao} className="flex flex-col gap-4">
			{voltar && <input type="hidden" name="voltar" value={voltar} />}
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="email">E-mail</Label>
				<Input
					id="email"
					name="email"
					type="email"
					autoComplete="username"
					placeholder="voce@girapix.com.br"
					defaultValue={estado.email}
					required
					aria-invalid={!!estado.erro}
				/>
			</div>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="senha">Senha</Label>
				<div className="relative">
					<Input
						id="senha"
						name="senha"
						type={senhaVisivel ? "text" : "password"}
						autoComplete="current-password"
						placeholder="Sua senha"
						required
						aria-invalid={!!estado.erro}
						className="pr-12"
					/>
					<button
						type="button"
						onClick={() => setSenhaVisivel((v) => !v)}
						aria-label={senhaVisivel ? "Esconder senha" : "Mostrar senha"}
						aria-pressed={senhaVisivel}
						className="absolute top-1/2 right-1 flex size-[38px] -translate-y-1/2 items-center justify-center rounded-lg text-suave hover:bg-secondary"
					>
						{senhaVisivel ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
					</button>
				</div>
			</div>
			<label className="flex cursor-pointer items-center gap-2.5 text-sm text-texto-2">
				<input type="checkbox" name="manter" defaultChecked className="size-[18px] accent-destaque" />
				Manter conectado neste computador
			</label>
			{estado.erro && (
				<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
					{estado.erro}
				</p>
			)}
			<Button type="submit" size="lg" className="mt-1" disabled={enviando}>
				{enviando ? "Entrando…" : "Entrar"}
			</Button>
		</form>
	);
}
