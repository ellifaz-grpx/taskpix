"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ConfirmarExclusao } from "./confirmar-exclusao";

type Resultado = { ok: true } | { ok: false; erro: string };

/**
 * Ícone de lixeira com confirmação e "Desfazer". Excluir manda para a lixeira (30 dias), nunca apaga na hora.
 */
export function BotaoLixeira({
	rotulo,
	titulo,
	descricao,
	aviso,
	excluir,
	restaurar,
	depois,
	className,
	comTexto = false,
}: {
	rotulo: string;
	titulo: string;
	descricao: React.ReactNode;
	aviso: string;
	excluir: () => Promise<Resultado>;
	restaurar: () => Promise<Resultado>;
	/** Para onde ir depois de excluir (padrão: recarrega a tela). */
	depois?: string;
	className?: string;
	comTexto?: boolean;
}) {
	const router = useRouter();
	return (
		<ConfirmarExclusao
			gatilho={
				<button
					type="button"
					aria-label={rotulo}
					title={rotulo}
					onClick={(e) => e.stopPropagation()}
					className={cn(
						"inline-flex items-center gap-1.5 rounded-lg p-2 text-suave hover:bg-erro-bg hover:text-erro",
						comTexto && "h-10 border border-input px-3 font-semibold text-sm",
						className,
					)}
				>
					<Trash2 className="size-4" />
					{comTexto && "Excluir"}
				</button>
			}
			titulo={titulo}
			descricao={descricao}
			rotuloAcao="Mandar para a lixeira"
			aviso={aviso}
			excluir={async () => {
				const r = await excluir();
				if (!r.ok) {
					toast.error(r.erro);
					throw new Error(r.erro);
				}
				if (depois) router.push(depois);
				else router.refresh();
			}}
			desfazer={async () => {
				const r = await restaurar();
				if (!r.ok) return void toast.error(r.erro);
				router.refresh();
			}}
		/>
	);
}
