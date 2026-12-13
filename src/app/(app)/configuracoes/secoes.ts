export const SECOES = [
	{
		id: "empresa",
		nome: "Empresa",
		sub: "Dados da agência",
		descricao: "Dados da agência usados no portal e nos e-mails.",
	},
	{
		id: "equipe",
		nome: "Equipe e permissões",
		sub: "Perfis e acessos",
		descricao: "Quem faz parte da equipe e o que cada perfil pode fazer.",
	},
	{
		id: "fluxo",
		nome: "Fluxo e etapas",
		sub: "Fases e passos dos criativos",
		descricao: "As 4 fases da pauta e os passos de cada criativo.",
	},
	{
		id: "horas",
		nome: "Horas estimadas",
		sub: "Por passo e por formato",
		descricao:
			"Quanto tempo cada passo leva em cada formato. Alimenta a carga da Equipe, os modelos de pauta e os prazos. Ajuste conforme a realidade.",
	},
	{
		id: "tipos",
		nome: "Tipos e editorias",
		sub: "Editorias, objetivos, motivos",
		descricao: "As listas usadas ao criar clientes e criativos, para manter os nomes padronizados.",
	},
	{
		id: "metas",
		nome: "Metas e regras",
		sub: "Prazos, alertas e capacidade",
		descricao: "Os números que alimentam a saúde dos projetos, os avisos e os indicadores.",
	},
	{
		id: "notificacoes",
		nome: "Notificações",
		sub: "Padrão da equipe",
		descricao: "O que cada pessoa recebe no sistema e por e-mail, até ela mudar nas próprias preferências.",
	},
	{
		id: "portal",
		nome: "Portal do cliente",
		sub: "Aprovação e lembretes",
		descricao: "Como o portal de aprovação funciona para os clientes.",
	},
	{
		id: "integracoes",
		nome: "Integrações",
		sub: "Drive, Instagram e outros",
		descricao: "Serviços conectados ao sistema.",
	},
] as const;
export type Secao = (typeof SECOES)[number]["id"];
