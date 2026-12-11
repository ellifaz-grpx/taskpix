"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type EstadoRedefinir, redefinirSenha } from "../entrar/acoes-email";

export function FormularioRedefinir({ token }: { token: string }) {
	const [estado, enviar, enviando] = useActionState<EstadoRedefinir, FormData>(redefinirSenha, {});
	if (estado.pronto) {
		return (
			<div className="flex flex-col gap-4">
				<p role="status" className="rounded-xl bg-destaque-bg px-4 py-3 text-[15px] text-destaque-escuro">
					Senha nova salva. Por segurança, saímos da sua conta nos outros aparelhos.
				</p>
				<Button asChild size="lg">
					<Link href="/entrar">Entrar</Link>
				</Button>
			</div>
		);
	}
	return (
		<form action={enviar} className="flex flex-col gap-4">
			<input type="hidden" name="token" value={token} />
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="senha">Senha nova</Label>
				<Input
					id="senha"
					name="senha"
					type="password"
					autoComplete="new-password"
					placeholder="Pelo menos 8 caracteres"
					required
				/>
			</div>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="repetir">Repita a senha</Label>
				<Input id="repetir" name="repetir" type="password" autoComplete="new-password" required />
			</div>
			<p className="text-[13px] text-suave">Pelo menos 8 caracteres, com uma letra e um número.</p>
			{estado.erro && (
				<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
					{estado.erro}
				</p>
			)}
			<Button type="submit" size="lg" disabled={enviando}>
				{enviando ? "Salvando…" : "Salvar senha nova"}
			</Button>
		</form>
	);
}
