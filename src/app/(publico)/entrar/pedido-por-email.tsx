"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EstadoPedido } from "./acoes-email";

/** Formulário de um campo (e-mail) usado em "Esqueci minha senha" e "Receber link de acesso". */
export function PedidoPorEmail({
	acao,
	botao,
	enviadoTexto,
}: {
	acao: (s: EstadoPedido, f: FormData) => Promise<EstadoPedido>;
	botao: string;
	enviadoTexto: string;
}) {
	const [estado, enviar, enviando] = useActionState(acao, {});
	if (estado.enviado) {
		return (
			<div className="flex flex-col gap-4">
				<p
					role="status"
					className="rounded-xl bg-destaque-bg px-4 py-3 text-[15px] text-destaque-escuro leading-relaxed"
				>
					{enviadoTexto}
				</p>
				<Button asChild variant="outline" size="lg">
					<Link href="/entrar">Voltar para o login</Link>
				</Button>
			</div>
		);
	}
	return (
		<form action={enviar} className="flex flex-col gap-4">
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="email">E-mail</Label>
				<Input
					id="email"
					name="email"
					type="email"
					autoComplete="username"
					placeholder="voce@girapix.com.br"
					required
				/>
			</div>
			{estado.erro && (
				<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
					{estado.erro}
				</p>
			)}
			<Button type="submit" size="lg" disabled={enviando}>
				{enviando ? "Enviando…" : botao}
			</Button>
			<Link href="/entrar" className="text-center font-medium text-destaque text-sm">
				Voltar para o login
			</Link>
		</form>
	);
}
