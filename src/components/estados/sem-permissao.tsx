import { Lock } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Vazio } from "./vazio";

/** Tela que a pessoa não pode abrir: diz o motivo e o próximo passo. A checagem é sempre no servidor. */
export function SemPermissao({ titulo, descricao }: { titulo: string; descricao: string }) {
	return (
		<section className="rounded-2xl border border-borda bg-cartao">
			<Vazio
				icone={Lock}
				titulo={titulo}
				descricao={descricao}
				acao={
					<Button variant="outline" asChild>
						<Link href="/">Ir para o Início</Link>
					</Button>
				}
			/>
		</section>
	);
}
