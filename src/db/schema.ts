/**
 * RASCUNHO do schema (Drizzle + Postgres). Ponto de partida, não é definitivo.
 * Decisões explicadas em docs/02-modelo-de-dados.md.
 *
 * - drizzle.config: casing "snake_case" (as chaves camelCase daqui viram snake_case no banco).
 * - As tabelas do better-auth (user, session, account, verification) são geradas pela CLI dele
 *   em ./auth-schema.ts. Aqui só referenciamos `user.id` (text).
 * - Soft delete: `excluidoEm` + `excluidoPor`. Um job purga depois de 30 dias.
 */
import { sql } from "drizzle-orm";
import {
	bigint,
	boolean,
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
export const statusClienteEnum = pgEnum("status_cliente", ["ativo", "inadimplente", "bloqueado", "alerta", "arquivado"]);
export const statusProjetoEnum = pgEnum("status_projeto", ["ativo", "pausado", "concluido"]);
export const statusPautaEnum = pgEnum("status_pauta", ["rascunho", "aguardando_direcao", "ativa", "concluida"]);
export const tipoCriativoEnum = pgEnum("tipo_criativo", ["reels", "post", "carrossel", "stories", "anuncio"]);
export const statusCriativoEnum = pgEnum("status_criativo", [
	"todo", "redacao",
	"preparacao", "captacao", "decupagem", "edicao",
	"organizacao", "design", "producao", "revisao",
	"aprovacao", "entrega", "agendamento",
	"concluido",
]);
export const tipoTransicaoEnum = pgEnum("tipo_transicao", ["criar", "puxar", "avancar", "atalho", "ajuste_cliente", "aprovado_cliente", "reatribuir"]);
export const statusConviteEnum = pgEnum("status_convite", ["pendente", "aceito", "cancelado"]);
export const decisaoEnum = pgEnum("decisao", ["aprovado", "ajuste"]);
export const decisaoLiberacaoEnum = pgEnum("decisao_liberacao", ["liberado", "negado"]);
export const origemArquivoEnum = pgEnum("origem_arquivo", ["sistema", "drive", "link"]);
export const categoriaArquivoEnum = pgEnum("categoria_arquivo", ["conteudo", "documento", "contrato", "aditivo", "peca_final", "previa", "referencia"]);

// ── Equipe ─────────────────────────────────────────────────────────────
/** Perfil de trabalho da pessoa. 1:1 com user do better-auth. */
export const membro = pgTable("membro", {
	id: id(),
	userId: text().notNull().unique().references(() => user.id),
	nome: text().notNull(),
	apelido: text(),
	fotoUrl: text(),
	whatsapp: text(),
	perfil: perfilEnum().notNull().default("colaborador"),
	areas: areaEnum().array().notNull().default(sql`'{}'`),
	horasSemana: integer().notNull().default(40),
	ativo: boolean().notNull().default(true),
	desativadoEm: quando(),
	desativadoPor: uuid(),
	criadoEm: criadoEm(),
	atualizadoEm: atualizadoEm(),
});

export const convite = pgTable("convite", {
	id: id(),
	email: text().notNull(),
	nome: text().notNull(),
	perfil: perfilEnum().notNull(),
	areas: areaEnum().array().notNull().default(sql`'{}'`),
	horasSemana: integer().notNull().default(40),
	projetoInicialId: uuid().references(() => projeto.id),
	tokenHash: text().notNull().unique(),
	expiraEm: quando().notNull(), // 7 dias
	status: statusConviteEnum().notNull().default("pendente"),
	convidadoPor: uuid().notNull().references(() => membro.id),
	criadoEm: criadoEm(),
});

// ── Clientes ───────────────────────────────────────────────────────────
export const cliente = pgTable("cliente", {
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
	endereco: jsonb().$type<{ cep?: string; logradouro?: string; numero?: string; complemento?: string; bairro?: string; cidade?: string; uf?: string }>(),
	telefone: text(),
	email: text(),
	site: text(),
	instagram: text(),
	linkedin: text(),
	status: statusClienteEnum().notNull().default("ativo"),
	/** Só Direção vê. Usado no aviso de liberação. */
	valorEmAberto: numeric({ precision: 12, scale: 2 }),
	inadimplenteDesde: date(),
	criadoEm: criadoEm(),
	atualizadoEm: atualizadoEm(),
}, (t) => [uniqueIndex().on(t.documento)]);

export const clienteContato = pgTable("cliente_contato", {
	id: id(),
	clienteId: uuid().notNull().references(() => cliente.id),
	nome: text().notNull(),
	cargo: text(),
	email: text(),
	telefone: text(),
	principal: boolean().notNull().default(false),
});

export const clienteStatusHistorico = pgTable("cliente_status_historico", {
	id: id(),
	clienteId: uuid().notNull().references(() => cliente.id),
	de: statusClienteEnum(),
	para: statusClienteEnum().notNull(),
	motivo: text(),
	por: uuid().notNull().references(() => membro.id),
	em: criadoEm(),
});

export const contrato = pgTable("contrato", {
	id: id(),
	clienteId: uuid().notNull().references(() => cliente.id),
	inicio: date().notNull(),
	fim: date().notNull(),
	valorMensal: numeric({ precision: 12, scale: 2 }),
	observacao: text(),
	criadoEm: criadoEm(),
});

// ── Projetos ───────────────────────────────────────────────────────────
export const projeto = pgTable("projeto", {
	id: id(),
	clienteId: uuid().notNull().references(() => cliente.id),
	nome: text().notNull(),
	descricao: text(),
	inicio: date(),
	prazo: date(),
	status: statusProjetoEnum().notNull().default("ativo"),
	gestorId: uuid().references(() => membro.id),
	driveFolderId: text(),
	excluidoEm: quando(),
	excluidoPor: uuid(),
	criadoEm: criadoEm(),
	atualizadoEm: atualizadoEm(),
}, (t) => [index().on(t.clienteId)]);

export const projetoMembro = pgTable("projeto_membro", {
	projetoId: uuid().notNull().references(() => projeto.id),
	membroId: uuid().notNull().references(() => membro.id),
}, (t) => [primaryKey({ columns: [t.projetoId, t.membroId] })]);

/** Senhas e acessos do cliente no projeto. `senhaCifrada` = AES-GCM (chave em env). */
export const projetoAcesso = pgTable("projeto_acesso", {
	id: id(),
	projetoId: uuid().notNull().references(() => projeto.id),
	servico: text().notNull(),
	login: text(),
	senhaCifrada: text(),
	url: text(),
	nota: text(),
	criadoEm: criadoEm(),
});

export const acessoRevelado = pgTable("acesso_revelado", {
	id: id(),
	acessoId: uuid().notNull().references(() => projetoAcesso.id),
	por: uuid().notNull().references(() => membro.id),
	em: criadoEm(),
});

// ── Pautas e criativos ─────────────────────────────────────────────────
export const pauta = pgTable("pauta", {
	id: id(),
	projetoId: uuid().notNull().references(() => projeto.id),
	titulo: text().notNull(),
	briefing: text(),
	referencias: jsonb().$type<{ titulo: string; url: string }[]>().default([]),
	roteiro: text(),
	prazo: date(),
	status: statusPautaEnum().notNull().default("ativa"),
	modeloId: uuid(),
	criadoPor: uuid().notNull().references(() => membro.id),
	excluidoEm: quando(),
	excluidoPor: uuid(),
	criadoEm: criadoEm(),
	atualizadoEm: atualizadoEm(),
}, (t) => [index().on(t.projetoId)]);

/** Pedido de ok da Direção para pauta de cliente Inadimplente. */
export const liberacao = pgTable("liberacao", {
	id: id(),
	pautaId: uuid().notNull().references(() => pauta.id),
	pedidoPor: uuid().notNull().references(() => membro.id),
	motivo: text(),
	decisao: decisaoLiberacaoEnum(),
	decididoPor: uuid().references(() => membro.id),
	recado: text(),
	pedidoEm: criadoEm(),
	decididoEm: quando(),
});

export const criativo = pgTable("criativo", {
	id: id(),
	pautaId: uuid().notNull().references(() => pauta.id),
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
	checklist: jsonb().$type<{ item: string; feito: boolean }[]>().default([]),
	ordem: integer().notNull().default(0),
	excluidoEm: quando(),
	excluidoPor: uuid(),
	criadoEm: criadoEm(),
	atualizadoEm: atualizadoEm(),
}, (t) => [index().on(t.pautaId), index().on(t.status), index().on(t.responsavelId)]);

/** Histórico de passos. Base de pontualidade, refação e do Histórico da tela. */
export const criativoTransicao = pgTable("criativo_transicao", {
	id: id(),
	criativoId: uuid().notNull().references(() => criativo.id),
	de: statusCriativoEnum(),
	para: statusCriativoEnum().notNull(),
	tipo: tipoTransicaoEnum().notNull(),
	por: uuid().references(() => membro.id), // null = cliente pelo portal
	em: criadoEm(),
}, (t) => [index().on(t.criativoId)]);

export const versao = pgTable("versao", {
	id: id(),
	criativoId: uuid().notNull().references(() => criativo.id),
	numero: integer().notNull(),
	oQueMudou: text(),
	enviadaPor: uuid().references(() => membro.id),
	enviadaEm: criadoEm(),
}, (t) => [uniqueIndex().on(t.criativoId, t.numero)]);

/** Arquivos de qualquer dono. Bruto = Drive (só link); final/prévia = storage S3. */
export const arquivo = pgTable("arquivo", {
	id: id(),
	clienteId: uuid().references(() => cliente.id),
	contratoId: uuid().references(() => contrato.id),
	projetoId: uuid().references(() => projeto.id),
	pautaId: uuid().references(() => pauta.id),
	criativoId: uuid().references(() => criativo.id),
	versaoId: uuid().references(() => versao.id),
	categoria: categoriaArquivoEnum().notNull(),
	origem: origemArquivoEnum().notNull(),
	nome: text().notNull(),
	mime: text(),
	tamanhoBytes: bigint({ mode: "number" }),
	storageKey: text(), // origem = sistema
	url: text(), // origem = drive | link
	ordem: integer().notNull().default(0), // telas do carrossel, grade de conteúdo
	enviadoPor: uuid().references(() => membro.id),
	criadoEm: criadoEm(),
});

/** Comentário interno ou do cliente. Âncora: tempo do vídeo, pino na arte ou tela do carrossel. */
export const comentario = pgTable("comentario", {
	id: id(),
	pautaId: uuid().references(() => pauta.id),
	criativoId: uuid().references(() => criativo.id),
	versaoId: uuid().references(() => versao.id),
	autorId: uuid().references(() => membro.id),
	autorCliente: text(), // nome informado no portal
	texto: text().notNull(),
	ancora: jsonb().$type<{ segundo?: number; x?: number; y?: number; tela?: number; legenda?: boolean }>(),
	mencoes: uuid().array().default(sql`'{}'`),
	resolvido: boolean().notNull().default(false),
	criadoEm: criadoEm(),
});

export const registroHoras = pgTable("registro_horas", {
	id: id(),
	criativoId: uuid().notNull().references(() => criativo.id),
	membroId: uuid().notNull().references(() => membro.id),
	passo: statusCriativoEnum().notNull(),
	minutos: integer().notNull(),
	dia: date().notNull(),
	criadoEm: criadoEm(),
});

// ── Portal ─────────────────────────────────────────────────────────────
export const portalLink = pgTable("portal_link", {
	id: id(),
	pautaId: uuid().notNull().references(() => pauta.id),
	tokenHash: text().notNull().unique(),
	expiraEm: quando().notNull(), // 30 dias
	criadoPor: uuid().notNull().references(() => membro.id),
	revogadoEm: quando(),
	ultimoLembreteEm: quando(),
	criadoEm: criadoEm(),
});

export const portalDecisao = pgTable("portal_decisao", {
	id: id(),
	portalLinkId: uuid().notNull().references(() => portalLink.id),
	versaoId: uuid().notNull().references(() => versao.id),
	nomeCliente: text().notNull(),
	decisao: decisaoEnum().notNull(),
	motivoRefacao: text(),
	ip: text(),
	em: criadoEm(),
});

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

export const horasEstimadas = pgTable("horas_estimadas", {
	passo: statusCriativoEnum().notNull(),
	tipo: tipoCriativoEnum().notNull(),
	horas: numeric({ precision: 5, scale: 2, mode: "number" }).notNull(),
}, (t) => [primaryKey({ columns: [t.passo, t.tipo] })]);

// ── Notificações ───────────────────────────────────────────────────────
export const notificacao = pgTable("notificacao", {
	id: id(),
	membroId: uuid().notNull().references(() => membro.id),
	evento: text().notNull(), // ex.: "mencao", "bandeja", "ajuste_cliente"
	titulo: text().notNull(),
	href: text(),
	dados: jsonb(),
	lidaEm: quando(),
	criadoEm: criadoEm(),
}, (t) => [index().on(t.membroId, t.lidaEm)]);

export const preferenciaNotificacao = pgTable("preferencia_notificacao", {
	membroId: uuid().notNull().references(() => membro.id),
	evento: text().notNull(),
	sistema: boolean().notNull().default(true),
	email: boolean().notNull().default(false),
}, (t) => [primaryKey({ columns: [t.membroId, t.evento] })]);

// ── Auditoria genérica ─────────────────────────────────────────────────
export const auditoria = pgTable("auditoria", {
	id: id(),
	membroId: uuid().references(() => membro.id),
	entidade: text().notNull(),
	entidadeId: uuid().notNull(),
	acao: text().notNull(),
	dados: jsonb(),
	em: criadoEm(),
}, (t) => [index().on(t.entidade, t.entidadeId)]);

// Etapa 2: modelo_pauta, modelo_criativo (Modelos de pauta).
