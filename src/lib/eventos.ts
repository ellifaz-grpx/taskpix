/**
 * Eventos de notificação (docs/01-dominio.md → Notificações): quem recebe fica em cada regra,
 * aqui ficam o nome, o padrão de e-mail e se o evento é "para mim" (aba do sininho).
 */
export const EVENTOS = {
	mencao: { nome: "Menção em comentário", paraMim: true, email: true, sistema: true },
	bandeja: { nome: "Criativo chegou na sua bandeja", paraMim: true, email: false, sistema: true },
	criativo_atribuido: { nome: "Criativo passou para você", paraMim: true, email: false, sistema: true },
	ajuste_cliente: { nome: "Cliente pediu ajuste", paraMim: true, email: true, sistema: true },
	criativo_atrasado: { nome: "Criativo atrasado", paraMim: true, email: true, sistema: true },
	aprovado_cliente: { nome: "Cliente aprovou", paraMim: false, email: false, sistema: true },
	liberacao_pedido: { nome: "Pedido de liberação (Direção)", paraMim: true, email: true, sistema: true },
	liberacao_decidida: { nome: "Liberação decidida", paraMim: true, email: true, sistema: true },
	contrato_vencendo: { nome: "Contrato vencendo (Direção)", paraMim: false, email: true, sistema: true },
	cliente_status: { nome: "Cliente mudou de status", paraMim: false, email: false, sistema: true },
	novo_link_portal: { nome: "Cliente pediu novo link do portal", paraMim: true, email: true, sistema: true },
	resumo_dia: { nome: "Resumo do dia, às 8h", paraMim: false, email: false, sistema: false },
} as const;

export type Evento = keyof typeof EVENTOS;
export const ORDEM_EVENTOS = Object.keys(EVENTOS) as Evento[];
/** O resumo do dia só existe por e-mail. */
export const SO_EMAIL: Evento[] = ["resumo_dia"];
