/** Catálogo das Configurações (design/Configuracoes): serve ao servidor e à tela. */

export type Regra = {
	nome: string;
	ajuda: string;
	unidade: string;
	padrao: number;
	min: number;
	max: number;
	/** Aceita meio (0,5)? */
	decimal?: boolean;
};

export const GRUPOS_DE_REGRAS: { nome: string; chaves: string[] }[] = [
	{
		nome: "Metas de qualidade",
		chaves: [
			"meta.pontualidade",
			"meta.refacao",
			"meta.atraso_medio_dias",
			"meta.aprovados_primeira",
			"meta.tempo_aprovacao_dias",
			"meta.entregues_mes",
		],
	},
	{ nome: "Saúde dos projetos", chaves: ["saude.risco_pontualidade", "saude.risco_atraso_dias"] },
	{
		nome: "Prazos e avisos",
		chaves: [
			"prazo.producao_dias_uteis",
			"aviso.contrato_dias",
			"portal.lembrete_dias",
			"portal.validade_dias",
			"convite.validade_dias",
			"lixeira.dias",
		],
	},
	{ nome: "Capacidade da equipe", chaves: ["capacidade.horas_padrao", "capacidade.alerta_pct"] },
];

export const REGRAS: Record<string, Regra> = {
	"meta.pontualidade": {
		nome: "Pontualidade mínima",
		ajuda: "Abaixo disso o indicador fica laranja",
		unidade: "%",
		padrao: 90,
		min: 1,
		max: 100,
	},
	"meta.refacao": {
		nome: "Refação máxima",
		ajuda: "Acima disso o indicador fica laranja",
		unidade: "%",
		padrao: 10,
		min: 0,
		max: 100,
	},
	"meta.atraso_medio_dias": {
		nome: "Atraso médio máximo",
		ajuda: "Usado nos indicadores",
		unidade: "dia",
		padrao: 1,
		min: 0,
		max: 30,
		decimal: true,
	},
	"meta.aprovados_primeira": {
		nome: "Aprovados de primeira",
		ajuda: "Criativos aprovados sem pedido de ajuste",
		unidade: "%",
		padrao: 75,
		min: 0,
		max: 100,
	},
	"meta.tempo_aprovacao_dias": {
		nome: "Tempo de aprovação máximo",
		ajuda: "Do envio ao portal até a resposta do cliente",
		unidade: "dias",
		padrao: 2,
		min: 0,
		max: 30,
		decimal: true,
	},
	"meta.entregues_mes": {
		nome: "Criativos entregues por mês",
		ajuda: "Enviados ao cliente no mês, somando a agência",
		unidade: "criativos",
		padrao: 60,
		min: 0,
		max: 2000,
	},
	"saude.risco_pontualidade": {
		nome: "Projeto em risco abaixo de",
		ajuda: "Pontualidade das pautas do projeto",
		unidade: "%",
		padrao: 70,
		min: 1,
		max: 100,
	},
	"saude.risco_atraso_dias": {
		nome: "Projeto em risco com atraso de",
		ajuda: "Alguma pauta atrasada há mais que isso",
		unidade: "dias",
		padrao: 3,
		min: 1,
		max: 60,
	},
	"prazo.producao_dias_uteis": {
		nome: "Prazo de produção antes da publicação",
		ajuda: "Usado ao gerar pautas pelos modelos",
		unidade: "dias úteis",
		padrao: 5,
		min: 0,
		max: 30,
	},
	"aviso.contrato_dias": {
		nome: "Avisar contratos que vencem em",
		ajuda: "Lista de clientes, cadastro e aviso à Direção",
		unidade: "dias",
		padrao: 60,
		min: 7,
		max: 180,
	},
	"portal.lembrete_dias": {
		nome: "Lembrar o cliente de aprovar após",
		ajuda: "Lembrete automático por e-mail",
		unidade: "dias",
		padrao: 2,
		min: 1,
		max: 30,
	},
	"portal.validade_dias": {
		nome: "Link do portal vale por",
		ajuda: "Depois disso o cliente pede um novo",
		unidade: "dias",
		padrao: 30,
		min: 1,
		max: 180,
	},
	"convite.validade_dias": {
		nome: "Convite da equipe vale por",
		ajuda: "Link para a pessoa criar a senha",
		unidade: "dias",
		padrao: 7,
		min: 1,
		max: 30,
	},
	"lixeira.dias": {
		nome: "Lixeira apaga de vez após",
		ajuda: "Clientes, projetos, pautas e criativos excluídos",
		unidade: "dias",
		padrao: 30,
		min: 7,
		max: 365,
	},
	"capacidade.horas_padrao": {
		nome: "Horas por semana por pessoa",
		ajuda: "Padrão para quem entra; ajuste por pessoa em Acessos",
		unidade: "horas",
		padrao: 40,
		min: 1,
		max: 80,
	},
	"capacidade.alerta_pct": {
		nome: "Alerta de sobrecarga acima de",
		ajuda: "Selo vermelho na Equipe",
		unidade: "%",
		padrao: 100,
		min: 50,
		max: 200,
	},
};

export const OPCOES_PORTAL: Record<string, { nome: string; ajuda: string; padrao: boolean }> = {
	"portal.exigir_motivo": {
		nome: "Pedir motivo ao solicitar ajuste",
		ajuda: "Alimenta “Por que refazemos” nos indicadores",
		padrao: true,
	},
	"portal.lembrete_ativo": {
		nome: "Lembrete automático de aprovação",
		ajuda: "Envia por e-mail após o prazo definido em Metas",
		padrao: true,
	},
	"portal.mostrar_contexto": {
		nome: "Mostrar editoria, objetivo e público",
		ajuda: "Ajuda o cliente a aprovar com contexto",
		padrao: true,
	},
	"portal.aprovar_todos": {
		nome: "Permitir aprovar todos de uma vez",
		ajuda: "Botão “Aprovar os restantes”",
		padrao: true,
	},
};

/** Regras do portal que não mudam (aparecem marcadas e travadas). */
export const PORTAL_FIXO = [
	{ nome: "Acesso por link seguro, sem login", ajuda: "O cliente informa só o nome na primeira vez" },
	{
		nome: "Bloquear portal para clientes bloqueados e arquivados",
		ajuda: "O link não abre enquanto o cliente estiver assim",
	},
];

export const TIPOS_DE_LISTA = {
	editoria: "Editorias",
	objetivo: "Objetivos da peça",
	motivo_refacao: "Motivos de refação",
	nicho: "Nichos de cliente",
} as const;
export type TipoLista = keyof typeof TIPOS_DE_LISTA;
