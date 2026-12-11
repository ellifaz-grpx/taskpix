import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cliente, clienteStatusHistorico } from "@/db/schema";
import type { StatusCliente } from "@/lib/fluxo";
import { garantir } from "@/lib/permissoes";

/**
 * Só a Direção muda o status do cliente. Toda mudança vai para o histórico.
 * (A notificação a Direção e gestores entra na Etapa 5, pelo notificacao.fanout.)
 */
export async function mudarStatusCliente(
	ator: { membroId: string; perfil: "direcao" | "gestor" | "colaborador" },
	clienteId: string,
	para: StatusCliente,
	motivo?: string,
) {
	garantir(ator, "cliente.mudar_status", "Só a Direção muda o status do cliente.");
	return db.transaction(async (tx) => {
		const [atual] = await tx
			.select({ status: cliente.status })
			.from(cliente)
			.where(eq(cliente.id, clienteId))
			.for("update");
		if (!atual) throw new Error("Cliente não encontrado.");
		if (atual.status === para) return { mudou: false };
		await tx
			.update(cliente)
			.set({ status: para, inadimplenteDesde: para === "inadimplente" ? new Date().toISOString().slice(0, 10) : null })
			.where(eq(cliente.id, clienteId));
		await tx.insert(clienteStatusHistorico).values({ clienteId, de: atual.status, para, motivo, por: ator.membroId });
		return { mudou: true };
	});
}
