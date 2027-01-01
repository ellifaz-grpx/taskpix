/**
 * RASCUNHO do schema (Drizzle + Postgres). Ponto de partida, não é definitivo.
 * Decisões explicadas em docs/02-modelo-de-dados.md.
 *
 * - drizzle.config: casing "snake_case" (as chaves camelCase daqui viram snake_case no banco).
 * - As tabelas do better-auth (user, session, account, verification) são geradas pela CLI dele
 *   em ./auth-schema.ts. Aqui só referenciamos `user.id` (text).
 * - Soft delete: `excluidoEm` + `excluidoPor`. Um job purga depois de 30 dias.
 * - onDelete: só projeto, pauta e criativo são apagados de verdade (pelo job da lixeira), então os
 *   filhos deles usam "cascade". Cliente e membro nunca são apagados: as FKs para eles ficam no padrão
 *   (no action), o que impede apagar por engano.
 * - Ajustes da Etapa 0 registrados em docs/decisoes.md.
 */
import { isNotNull, sql } from "drizzle-orm";
import {
	type AnyPgColumn,
	bigint,
	boolean,
	check,
	date,
	index,
	integer,
	jsonb,
	numeric,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

const id = () => uuid().primaryKey().defaultRandom();
const criadoEm = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const atualizadoEm = () =>
	timestamp({ withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date());
const quando = () => timestamp({ withTimezone: true });

// ── Enums ──────────────────────────────────────────────────────────────
export const perfilEnum = pgEnum("perfil", ["direcao", "gestor", "colaborador"]);
export const areaEnum = pgEnum("area", ["planejamento", "captacao", "criacao", "atendimento", "trafego"]);
export const statusClienteEnum = pgEnum("status_cliente", [
	"ativo",
	"inadimplente",
	"bloqueado",
	"alerta",
	"arquivado",
]);
export const statusProjetoEnum = pgEnum("status_projeto", ["ativo", "pausado", "concluido"]);
/** Pauta de cliente Inadimplente nasce em "aguardando_direcao" (sem o antigo "rascunho"). */
export const statusPautaEnum = pgEnum("status_pauta", ["aguardando_direcao", "ativa", "concluida"]);
export const tipoCriativoEnum = pgEnum("tipo_criativo", ["reels", "post", "carrossel", "stories", "anuncio", "tarefa"]);
export const statusCriativoEnum = pgEnum("status_criativo", [
	"todo",
	"redacao",
	"preparacao",
	"captacao",
	"decupagem",
	"edicao",
	"organizacao",
	"design",
	"producao",
	"revisao",
	"aprovacao",
	"entrega",
	"agendamento",
	"concluido",
]);
export const tipoTransicaoEnum = pgEnum("tipo_transicao", [
	"criar",
	"puxar",
	"avancar",
	"atalho",
	"ajuste_cliente",
	"aprovado_cliente",
	"reatribuir",
	"formato",
]);
export const statusConviteEnum = pgEnum("status_convite", ["pendente", "aceito", "cancelado"]);
export const decisaoEnum = pgEnum("decisao", ["aprovado", "ajuste"]);
export const recorrenciaModeloEnum = pgEnum("recorrencia_modelo", ["mensal", "trimestral", "sob_demanda"]);
export const decisaoLiberacaoEnum = pgEnum("decisao_liberacao", ["liberado", "negado"]);
export const origemArquivoEnum = pgEnum("origem_arquivo", ["sistema", "drive", "link"]);
export const categoriaArquivoEnum = pgEnum("categoria_arquivo", [
	"conteudo",
	"documento",
	"contrato",
	"aditivo",
	"peca_final",
	"previa",
	"referencia",
]);

// ── Equipe ─────────────────────────────────────────────────────────────
/** Perfil de trabalho da pessoa. 1:1 com user do better-auth. */
export const membro = pgTable("membro", {
	id: id(),
	userId: text()
		.notNull()
		.unique()
		.references(() => user.id),
	nome: text().notNull(),
	apelido: text(),
	fotoUrl: text(),
	whatsapp: text(),
	perfil: perfilEnum().notNull().default("colaborador"),
	areas: areaEnum().array().notNull().default(sql`'{}'`),
	horasSemana: integer().notNull().default(40),
	ativo: boolean().notNull().default(true),
	/** Atualizado a cada login (hook de sessão do better-auth). */
	ultimoAcessoEm: quando(),
	desativadoEm: quando(),
	desativadoPor: uuid().references((): AnyPgColumn => membro.id),
	criadoEm: criadoEm(),
	atualizadoEm: atualizadoEm(),
});

export const convite = pgTable(
	"convite",
	{
		id: id(),
		email: text().notNull(),
		nome: text().notNull(),
		perfil: perfilEnum().notNull(),
		areas: areaEnum().array().notNull().default(sql`'{}'`),
		horasSemana: integer().notNull().default(40),
		projetoInicialId: uuid().references(() => projeto.id, { onDelete: "set null" }),
		tokenHash: text().notNull().unique(),
		/** Token cifrado (AES-GCM, ACESSOS_CHAVE) para "Copiar link do convite". A busca é sempre pelo hash. */
		tokenCifrado: text().notNull(),
		expiraEm: quando().notNull(), // 7 dias. "Convite expirado" é derivado daqui.
		status: statusConviteEnum().notNull().default("pendente"),
		convidadoPor: uuid()
			.notNull()
			.references(() => membro.id),
		enviadoEm: quando().notNull().defaultNow(),
		aceitoEm: quando(),
		/** Quem nasceu deste convite. */
		membroId: uuid().references(() => membro.id),
		criadoEm: criadoEm(),
	},
	(t) => [index().on(t.email)],
);

// ── Clientes ───────────────────────────────────────────────────────────
export const cliente = pgTable(
	"cliente",
	{
		id: id(),
		nome: text().notNull(),
		razaoSocial: text(),
		tipoDocumento: text({ enum: ["cnpj", "cpf"] }),
		documento: text(),
		inscricaoMunicipal: text(),
		nicho: text(),
		tamanho: text(),
		logoUrl: text(),
		capaUrl: text(),
		endereco: jsonb().$type<{
			cep?: string;
			logradouro?: string;
			numero?: string;
			complemento?: string;
			bairro?: string;
			cidade?: string;
			uf?: string;
		}>(),
		telefone: text(),
		email: text(),
		site: text(),
		instagram: text(),
		linkedin: text(),
		status: statusClienteEnum().notNull().default("ativo"),
		/** Quem atende o cliente na agência (coluna Responsável). */
		responsavelId: uuid().references(() => membro.id),
		/** Só Direção vê. Usado no aviso de liberação. */
		valorEmAberto: numeric({ precision: 12, scale: 2 }),
		inadimplenteDesde: date(),
		/** Link da pasta do cliente no Drive; projetos sem link próprio usam esta. */
		driveUrl: text(),
		/** Lixeira (30 dias). Excluir o cliente leva junto os projetos dele, com o mesmo horário. */
		excluidoEm: quando(),
		excluidoPor: uuid().references((): AnyPgColumn => membro.id),
		criadoEm: criadoEm(),
		atualizadoEm: atualizadoEm(),
	},
	(t) => [
		uniqueIndex().on(t.documento).where(isNotNull(t.documento)),
		// Documento guardado só com números: CNPJ 14 dígitos, CPF 11.
		check("cliente_documento_digitos", sql`${t.documento} ~ '^([0-9]{11}|[0-9]{14})$'`),
	],
);

export const clienteContato = pgTable(
	"cliente_contato",
	{
		id: id(),
		clienteId: uuid()
			.notNull()
			.references(() => cliente.id),
		nome: text().notNull(),
		cargo: text(),
		email: text(),
		telefone: text(),
		principal: boolean().notNull().default(false),
		excluidoEm: quando(),
		excluidoPor: uuid().references(() => membro.id),
	},
	(t) => [index().on(t.clienteId)],
);

export const clienteStatusHistorico = pgTable("cliente_status_historico", {
	id: id(),
	clienteId: uuid()
		.notNull()
		.references(() => cliente.id),
	de: statusClienteEnum(),
	para: statusClienteEnum().notNull(),
	motivo: text(),
	por: uuid()
		.notNull()
		.references(() => membro.id),
	em: criadoEm(),
});

export const contrato = pgTable(
	"contrato",
	{
		id: id(),
		clienteId: uuid()
			.notNull()
			.references(() => cliente.id),
		inicio: date().notNull(),
		fim: date().notNull(),
		valorMensal: numeric({ precision: 12, scale: 2 }),
		observacao: text(),
		excluidoEm: quando(),
		excluidoPor: uuid().references(() => membro.id),
		criadoEm: criadoEm(),
	},
	(t) => [index().on(t.clienteId), index().on(t.fim)],
);

// ── Projetos ───────────────────────────────────────────────────────────
export const projeto = pgTable(
	"projeto",
	{
		id: id(),
		clienteId: uuid()
			.notNull()
			.references(() => cliente.id),
		nome: text().notNull(),
		descricao: text(),
		inicio: date(),
		prazo: date(),
		status: statusProjetoEnum().notNull().default("ativo"),
		gestorId: uuid().references(() => membro.id),
		/** Aba Briefing do projeto. */
		briefing: jsonb().$type<{ objetivo?: string; publico?: string; entregaveis?: string; aprendizados?: string }>(),
		driveFolderId: text(),
		/** Link da pasta no Google Drive (ou outro lugar). Pauta e criativo sem link usam o do nível de cima. */
		driveUrl: text(),
		excluidoEm: quando(),
		excluidoPor: uuid().references(() => membro.id),
		criadoEm: criadoEm(),
		atualizadoEm: atualizadoEm(),
	},
	(t) => [index().on(t.clienteId)],
);

export const projetoMembro = pgTable(
	"projeto_membro",
	{
		projetoId: uuid()
			.notNull()
			.references(() => projeto.id, { onDelete: "cascade" }),
		membroId: uuid()
			.notNull()
			.references(() => membro.id),
	},
	(t) => [primaryKey({ columns: [t.projetoId, t.membroId] })],
);

/** Senhas e acessos do cliente no projeto. `senhaCifrada` = AES-GCM (chave em env). */
export const projetoAcesso = pgTable(
	"projeto_acesso",
	{
		id: id(),
		projetoId: uuid()
			.notNull()
			.references(() => projeto.id, { onDelete: "cascade" }),
		servico: text().notNull(),
		login: text(),
		senhaCifrada: text(),
		url: text(),
		nota: text(),
		criadoPor: uuid().references(() => membro.id),
		excluidoEm: quando(),
		excluidoPor: uuid().references(() => membro.id),
		criadoEm: criadoEm(),
	},
	(t) => [index().on(t.projetoId)],
);

export const acessoRevelado = pgTable("acesso_revelado", {
	id: id(),
	acessoId: uuid()
		.notNull()
		.references(() => projetoAcesso.id, { onDelete: "cascade" }),
	por: uuid()
		.notNull()
		.references(() => membro.id),
	em: criadoEm(),
});

// ── Pautas e criativos ─────────────────────────────────────────────────
export const pauta = pgTable(
	"pauta",
	{
		id: id(),
		projetoId: uuid()
			.notNull()
			.references(() => projeto.id, { onDelete: "cascade" }),
		titulo: text().notNull(),
		briefing: text(),
		referencias: jsonb().$type<{ titulo: string; url: string }[]>().default([]),
		roteiro: text(),
		/** Legenda-base da pauta (a aba Legenda ao lado do Roteiro, design/Painel). */
		legenda: text(),
		/** Checklist da pauta (vem do modelo de pauta; editável na Visão geral). */
		checklist: jsonb().$type<{ item: string; feito: boolean }[]>().default([]),
		/** Modelo de pauta que gerou esta pauta (contagem "Usado N vezes"). */
		modeloId: uuid().references((): AnyPgColumn => modeloPauta.id, { onDelete: "set null" }),
		/** Link da pasta da pauta no Drive; vazio = usa a do projeto. */
		driveUrl: text(),
		/** "Tarefas do projeto": pauta escondida que guarda as tarefas criadas direto no projeto. Uma por projeto. */
		interna: boolean().notNull().default(false),
		prazo: date(),
		status: statusPautaEnum().notNull().default("ativa"),
		/** Ok da Direção para cliente Inadimplente (pedido aprovado ou criada pela própria Direção). */
		liberadaEm: quando(),
		/** Base da pontualidade: entregue até o prazo? */
		concluidaEm: quando(),
		criadoPor: uuid()
			.notNull()
			.references(() => membro.id),
		excluidoEm: quando(),
		excluidoPor: uuid().references(() => membro.id),
		criadoEm: criadoEm(),
		atualizadoEm: atualizadoEm(),
	},
	(t) => [index().on(t.projetoId)],
);

/** Pedido de ok da Direção para pauta de cliente Inadimplente. */
export const liberacao = pgTable(
	"liberacao",
	{
		id: id(),
		pautaId: uuid()
			.notNull()
			.references(() => pauta.id, { onDelete: "cascade" }),
		pedidoPor: uuid()
			.notNull()
			.references(() => membro.id),
		motivo: text(),
		decisao: decisaoLiberacaoEnum(),
		decididoPor: uuid().references(() => membro.id),
		recado: text(),
		pedidoEm: criadoEm(),
		decididoEm: quando(),
	},
	(t) => [index().on(t.pautaId)],
);

export const criativo = pgTable(
	"criativo",
	{
		id: id(),
		pautaId: uuid()
			.notNull()
			.references(() => pauta.id, { onDelete: "cascade" }),
		tipo: tipoCriativoEnum().notNull(),
		tema: text().notNull(),
		nome: text().notNull(), // Tipo + Tema, montado por nomeDoCriativo()
		status: statusCriativoEnum().notNull().default("todo"),
		responsavelId: uuid().references(() => membro.id),
		prazo: date(),
		publicacaoEm: quando(),
		editoria: text(),
		objetivo: text(),
		publicoAlvo: text(),
		legenda: text(),
		roteiro: text(),
		/** Roteiro em blocos: cenas do Reels (0:00–0:03), telas do carrossel ou textos da arte. */
		/** `gravado`: cena marcada em campo (Captação no celular). */
		blocos: jsonb().$type<{ rotulo: string; texto: string; nota: string; gravado?: boolean }[]>().default([]),
		checklist: jsonb().$type<{ item: string; feito: boolean }[]>().default([]),
		/** Só tarefa: as etapas de trabalho dela (editáveis) e em qual está (índice; = tamanho → concluída). */
		etapas: jsonb().$type<{ id: string; nome: string; aprovacao: boolean }[]>(),
		etapa: integer().notNull().default(0),
		/** Captação em campo: quando, onde e com quem falar no local. */
		captacaoEm: quando(),
		captacaoLocal: text(),
		captacaoContato: text(),
		/** Link da pasta do criativo no Drive; vazio = usa a da pauta ou do projeto. */
		driveUrl: text(),
		ordem: integer().notNull().default(0),
		excluidoEm: quando(),
		excluidoPor: uuid().references(() => membro.id),
		criadoEm: criadoEm(),
		atualizadoEm: atualizadoEm(),
	},
	(t) => [index().on(t.pautaId), index().on(t.status), index().on(t.responsavelId)],
);

/** Histórico de passos. Base de pontualidade, refação e do Histórico da tela. */
export const criativoTransicao = pgTable(
	"criativo_transicao",
	{
		id: id(),
		criativoId: uuid()
			.notNull()
			.references(() => criativo.id, { onDelete: "cascade" }),
		de: statusCriativoEnum(),
		para: statusCriativoEnum().notNull(),
		tipo: tipoTransicaoEnum().notNull(),
		/** Tarefa: nomes das etapas (o status sozinho não diz "Fazendo → Revisão"). Tipo "formato": o formato antigo e o novo. */
		etapaDe: text(),
		etapaPara: text(),
		por: uuid().references(() => membro.id), // null = cliente pelo portal
		em: criadoEm(),
	},
	(t) => [index().on(t.criativoId)],
);

export const versao = pgTable(
	"versao",
	{
		id: id(),
		criativoId: uuid()
			.notNull()
			.references(() => criativo.id, { onDelete: "cascade" }),
		numero: integer().notNull(),
		oQueMudou: text(),
		enviadaPor: uuid().references(() => membro.id),
		enviadaEm: criadoEm(),
	},
	(t) => [uniqueIndex().on(t.criativoId, t.numero)],
);

/** Arquivos de qualquer dono. Bruto = Drive (só link); final/prévia = storage S3. */
export const arquivo = pgTable(
	"arquivo",
	{
		id: id(),
		clienteId: uuid().references(() => cliente.id),
		contratoId: uuid().references(() => contrato.id, { onDelete: "cascade" }),
		projetoId: uuid().references(() => projeto.id, { onDelete: "cascade" }),
		pautaId: uuid().references(() => pauta.id, { onDelete: "cascade" }),
		criativoId: uuid().references(() => criativo.id, { onDelete: "cascade" }),
		versaoId: uuid().references(() => versao.id, { onDelete: "cascade" }),
		categoria: categoriaArquivoEnum().notNull(),
		origem: origemArquivoEnum().notNull(),
		nome: text().notNull(),
		mime: text(),
		tamanhoBytes: bigint({ mode: "number" }),
		storageKey: text(), // origem = sistema
		url: text(), // origem = drive | link
		ordem: integer().notNull().default(0), // telas do carrossel, grade de conteúdo
		enviadoPor: uuid().references(() => membro.id),
		excluidoEm: quando(),
		excluidoPor: uuid().references(() => membro.id),
		criadoEm: criadoEm(),
	},
	(t) => [
		index().on(t.clienteId),
		index().on(t.contratoId),
		index().on(t.projetoId),
		index().on(t.pautaId),
		index().on(t.criativoId),
		index().on(t.versaoId),
		check(
			"arquivo_um_dono",
			sql`num_nonnulls(${t.clienteId}, ${t.contratoId}, ${t.projetoId}, ${t.pautaId}, ${t.criativoId}, ${t.versaoId}) = 1`,
		),
		check(
			"arquivo_origem",
			sql`(${t.origem} = 'sistema' and ${t.storageKey} is not null) or (${t.origem} <> 'sistema' and ${t.url} is not null)`,
		),
	],
);

/** Comentário interno ou do cliente. Âncora: tempo do vídeo, pino na arte ou tela do carrossel. */
export const comentario = pgTable(
	"comentario",
	{
		id: id(),
		pautaId: uuid().references(() => pauta.id, { onDelete: "cascade" }),
		criativoId: uuid().references(() => criativo.id, { onDelete: "cascade" }),
		versaoId: uuid().references(() => versao.id, { onDelete: "cascade" }),
		autorId: uuid().references(() => membro.id),
		autorCliente: text(), // nome informado no portal
		texto: text().notNull(),
		ancora: jsonb().$type<{ segundo?: number; x?: number; y?: number; tela?: number; legenda?: boolean }>(),
		mencoes: uuid().array().default(sql`'{}'`),
		resolvido: boolean().notNull().default(false),
		editadoEm: quando(),
		excluidoEm: quando(),
		excluidoPor: uuid().references(() => membro.id),
		criadoEm: criadoEm(),
	},
	(t) => [
		index().on(t.pautaId),
		index().on(t.criativoId),
		check("comentario_alvo", sql`${t.pautaId} is not null or ${t.criativoId} is not null`),
		check("comentario_autor", sql`num_nonnulls(${t.autorId}, ${t.autorCliente}) = 1`),
	],
);

export const registroHoras = pgTable(
	"registro_horas",
	{
		id: id(),
		criativoId: uuid()
			.notNull()
			.references(() => criativo.id, { onDelete: "cascade" }),
		membroId: uuid()
			.notNull()
			.references(() => membro.id),
		passo: statusCriativoEnum().notNull(),
		minutos: integer().notNull(),
		dia: date().notNull(),
		excluidoEm: quando(),
		excluidoPor: uuid().references(() => membro.id),
		criadoEm: criadoEm(),
	},
	(t) => [index().on(t.criativoId), index().on(t.membroId, t.dia)],
);

// ── Portal ─────────────────────────────────────────────────────────────
export const portalLink = pgTable(
	"portal_link",
	{
		id: id(),
		pautaId: uuid()
			.notNull()
			.references(() => pauta.id, { onDelete: "cascade" }),
		tokenHash: text().notNull().unique(),
		/** Token cifrado (AES-GCM, ACESSOS_CHAVE) para "Copiar link" e para o lembrete. A busca é sempre pelo hash. */
		tokenCifrado: text().notNull(),
		/** Último envio (criação ou reenvio com criativos novos). O link vale 30 dias a partir daqui. */
		enviadoEm: quando().notNull().defaultNow(),
		expiraEm: quando().notNull(), // 30 dias
		criadoPor: uuid()
			.notNull()
			.references(() => membro.id),
		revogadoEm: quando(),
		ultimoLembreteEm: quando(),
		criadoEm: criadoEm(),
	},
	(t) => [index().on(t.pautaId)],
);

export const portalDecisao = pgTable(
	"portal_decisao",
	{
		id: id(),
		portalLinkId: uuid()
			.notNull()
			.references(() => portalLink.id, { onDelete: "cascade" }),
		versaoId: uuid()
			.notNull()
			.references(() => versao.id, { onDelete: "cascade" }),
		nomeCliente: text().notNull(),
		decisao: decisaoEnum().notNull(),
		/** Lista "motivo_refacao" (editável em Configurações). Obrigatório quando decisao = ajuste. */
		motivoRefacaoId: uuid().references(() => lista.id),
		ip: text(),
		em: criadoEm(),
	},
	// O motivo do ajuste é obrigatório por padrão, mas a Direção pode desligar (Configurações → Portal).
	(t) => [index().on(t.versaoId)],
);

/** Quais versões foram enviadas em cada link (um link por pauta, vários criativos). */
export const portalLinkVersao = pgTable(
	"portal_link_versao",
	{
		portalLinkId: uuid()
			.notNull()
			.references(() => portalLink.id, { onDelete: "cascade" }),
		versaoId: uuid()
			.notNull()
			.references(() => versao.id, { onDelete: "cascade" }),
	},
	(t) => [primaryKey({ columns: [t.portalLinkId, t.versaoId] })],
);

// ── Configuração ───────────────────────────────────────────────────────
/** Listas editáveis: editorias, objetivos, motivos de refação, nichos. */
export const lista = pgTable("lista", {
	id: id(),
	tipo: text({ enum: ["editoria", "objetivo", "motivo_refacao", "nicho"] }).notNull(),
	valor: text().notNull(),
	ordem: integer().notNull().default(0),
	ativo: boolean().notNull().default(true),
});

/** Metas e regras numéricas (chave → valor). Seed com os valores de docs/01-dominio.md. */
export const configuracao = pgTable("configuracao", {
	chave: text().primaryKey(),
	valor: jsonb().notNull(),
	atualizadoPor: uuid().references(() => membro.id),
	atualizadoEm: atualizadoEm(),
});

export const horasEstimadas = pgTable(
	"horas_estimadas",
	{
		passo: statusCriativoEnum().notNull(),
		tipo: tipoCriativoEnum().notNull(),
		horas: numeric({ precision: 5, scale: 2, mode: "number" }).notNull(),
	},
	(t) => [primaryKey({ columns: [t.passo, t.tipo] })],
);

// ── Notificações ───────────────────────────────────────────────────────
export const notificacao = pgTable(
	"notificacao",
	{
		id: id(),
		membroId: uuid()
			.notNull()
			.references(() => membro.id),
		evento: text().notNull(), // ex.: "mencao", "bandeja", "ajuste_cliente"
		titulo: text().notNull(),
		href: text(),
		dados: jsonb(),
		lidaEm: quando(),
		criadoEm: criadoEm(),
	},
	(t) => [index().on(t.membroId, t.lidaEm)],
);

export const preferenciaNotificacao = pgTable(
	"preferencia_notificacao",
	{
		membroId: uuid()
			.notNull()
			.references(() => membro.id),
		evento: text().notNull(),
		sistema: boolean().notNull().default(true),
		email: boolean().notNull().default(false),
	},
	(t) => [primaryKey({ columns: [t.membroId, t.evento] })],
);

// ── Auditoria genérica ─────────────────────────────────────────────────
export const auditoria = pgTable(
	"auditoria",
	{
		id: id(),
		membroId: uuid().references(() => membro.id),
		entidade: text().notNull(),
		entidadeId: uuid().notNull(),
		acao: text().notNull(),
		dados: jsonb(),
		em: criadoEm(),
	},
	(t) => [index().on(t.entidade, t.entidadeId)],
);

// ── Modelos de pauta (Etapa 6.4) ───────────────────────────────────────

export const modeloPauta = pgTable("modelo_pauta", {
	id: id(),
	nome: text().notNull(),
	descricao: text(),
	recorrencia: recorrenciaModeloEnum().notNull().default("mensal"),
	/** Texto com [colchetes] preenchidos em cada pauta; [MÊS] vira o mês escolhido. */
	briefing: text(),
	checklist: jsonb().$type<string[]>().notNull().default([]),
	criadoPor: uuid().references(() => membro.id),
	criadoEm: criadoEm(),
	atualizadoEm: atualizadoEm(),
});

export const modeloCriativo = pgTable(
	"modelo_criativo",
	{
		id: id(),
		modeloId: uuid()
			.notNull()
			.references(() => modeloPauta.id, { onDelete: "cascade" }),
		tipo: tipoCriativoEnum().notNull(),
		/** Tema padrão, ex.: "Venda · [produto]" → "Post de Venda · [produto]". */
		tema: text().notNull(),
		editoria: text(),
		/** Semana do mês em que publica (1 a 5). */
		semana: integer().notNull().default(1),
		ordem: integer().notNull().default(0),
	},
	(t) => [index().on(t.modeloId)],
);

// ── Google Drive ───────────────────────────────────────────────────────
/**
 * Pasta no Drive compartilhado de cada cliente, projeto, pauta e criativo (lib/drive-sincronizar.ts).
 * `propria`: criada pelo sistema (acompanha o nome); falso quando foi adotada de um link colado à mão.
 */
export const pastaDrive = pgTable(
	"pasta_drive",
	{
		nivel: text({ enum: ["cliente", "projeto", "pauta", "criativo"] }).notNull(),
		entidadeId: uuid().notNull(),
		folderId: text().notNull(),
		nome: text().notNull(),
		propria: boolean().notNull().default(true),
		atualizadoEm: atualizadoEm(),
	},
	(t) => [primaryKey({ columns: [t.nivel, t.entidadeId] })],
);
