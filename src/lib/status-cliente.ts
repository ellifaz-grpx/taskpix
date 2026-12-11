/** Rótulos e textos do status do cliente (design Cliente → Status). Sem dependências de servidor. */
import type { StatusCliente } from "./fluxo";

/** Contrato que vence em até 60 dias entra no aviso. */
export const DIAS_AVISO_CONTRATO = 60;

export const ROTULO_STATUS_CLIENTE: Record<StatusCliente, string> = {
	ativo: "Ativo",
	inadimplente: "Inadimplente",
	bloqueado: "Bloqueado",
	alerta: "Alerta",
	arquivado: "Arquivado",
};

export const DICA_STATUS_CLIENTE: Record<StatusCliente, string> = {
	ativo: "Contrato vigente e pautas em andamento.",
	inadimplente: "Pagamento em atraso. Criar pauta ou enviar ao portal pede o ok da Direção, pauta a pauta.",
	bloqueado: "Sem novas pautas, portal ou agendamento. O que já está em produção pode avançar.",
	alerta: "Pede atenção: insatisfação, pendência ou risco de saída.",
	arquivado: "Relação encerrada. Some das listas, mas o histórico fica guardado.",
};

/** Aviso no topo do projeto (design Projeto). */
export const AVISO_PROJETO: Partial<Record<StatusCliente, string>> = {
	alerta: "Atenção redobrada com prazos e aprovações deste cliente.",
	inadimplente: DICA_STATUS_CLIENTE.inadimplente,
	bloqueado: DICA_STATUS_CLIENTE.bloqueado,
	arquivado: "Cliente arquivado: projeto apenas para consulta.",
};

/** Por que não dá para criar pauta (null = pode, talvez pedindo o ok da Direção). */
export function motivoSemNovaPauta(status: StatusCliente): string | null {
	if (status === "bloqueado") return "Cliente bloqueado: sem novas pautas até a Direção liberar o cliente.";
	if (status === "arquivado") return "Cliente arquivado: projeto apenas para consulta.";
	return null;
}
