"use client";

import { Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import * as acoes from "@/app/(app)/pautas/acoes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { plural } from "@/lib/formato";

/**
 * Copia um texto que ainda está vindo do servidor. O Safari só deixa copiar durante o clique,
 * então a cópia começa na hora e recebe a promessa.
 */
async function copiarQuandoChegar(texto: Promise<string>) {
	if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
		const blob = texto.then((t) => new Blob([t], { type: "text/plain" }));
		await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
	} else {
		await navigator.clipboard.writeText(await texto);
	}
}

/**
 * Copia o link do portal para a pessoa mandar ao cliente por onde quiser. Nada é enviado pelo sistema.
 * `pronto` = link que já tem tudo; sem ele, o servidor cria (ou completa) o link da pauta antes de copiar.
 */
export function CopiarLinkDoCliente({
	pautaId,
	criativoId,
	pronto = null,
}: {
	pautaId: string;
	criativoId?: string;
	pronto?: string | null;
}) {
	const router = useRouter();
	const campo = useId();
	const [copiando, iniciar] = useTransition();
	/** O navegador recusou a cópia: o link fica na tela para copiar à mão. */
	const [aMao, setAMao] = useState<string | null>(null);

	function copiar() {
		iniciar(async () => {
			const pedido = pronto ? null : acoes.enviarAoPortal(pautaId, criativoId);
			const url = pedido
				? pedido.then((r) => {
						if (!r.ok) throw new Error(r.erro);
						return r.dados.url;
					})
				: Promise.resolve(pronto as string);
			const copiou = await copiarQuandoChegar(url).then(
				() => true,
				() => false,
			);
			const r = await pedido?.catch(() => null);
			if (r === null) return void toast.error("Não deu para gerar o link. Tente de novo.");
			if (r && !r.ok) return void toast.error(r.erro);
			const link = await url;
			const fora = r?.dados.pulados ?? [];
			setAMao(copiou ? null : link);
			if (copiou) {
				toast("Link copiado. Agora é só mandar para o cliente.", {
					description: fora.length
						? `${plural(fora.length, "ficou", "ficaram")} de fora: ${fora.map((p) => p.nome).join(", ")}.`
						: undefined,
				});
			}
			if (r) router.refresh();
		});
	}

	return (
		<>
			<Button onClick={copiar} disabled={copiando}>
				<Copy className="size-4" aria-hidden />
				{copiando ? "Copiando…" : "Copiar link para o cliente"}
			</Button>
			{aMao && (
				<div role="alert" className="flex w-full flex-col gap-1.5 text-[13px] text-texto-2">
					<label htmlFor={campo}>O navegador não deixou copiar. Selecione o link e copie à mão:</label>
					<Input id={campo} readOnly autoFocus value={aMao} onFocus={(e) => e.target.select()} />
				</div>
			)}
		</>
	);
}
