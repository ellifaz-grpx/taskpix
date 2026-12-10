CREATE TYPE "public"."area" AS ENUM('planejamento', 'captacao', 'criacao', 'atendimento', 'trafego');--> statement-breakpoint
CREATE TYPE "public"."categoria_arquivo" AS ENUM('conteudo', 'documento', 'contrato', 'aditivo', 'peca_final', 'previa', 'referencia');--> statement-breakpoint
CREATE TYPE "public"."decisao" AS ENUM('aprovado', 'ajuste');--> statement-breakpoint
CREATE TYPE "public"."decisao_liberacao" AS ENUM('liberado', 'negado');--> statement-breakpoint
CREATE TYPE "public"."origem_arquivo" AS ENUM('sistema', 'drive', 'link');--> statement-breakpoint
CREATE TYPE "public"."perfil" AS ENUM('direcao', 'gestor', 'colaborador');--> statement-breakpoint
CREATE TYPE "public"."status_cliente" AS ENUM('ativo', 'inadimplente', 'bloqueado', 'alerta', 'arquivado');--> statement-breakpoint
CREATE TYPE "public"."status_convite" AS ENUM('pendente', 'aceito', 'cancelado');--> statement-breakpoint
CREATE TYPE "public"."status_criativo" AS ENUM('todo', 'redacao', 'preparacao', 'captacao', 'decupagem', 'edicao', 'organizacao', 'design', 'producao', 'revisao', 'aprovacao', 'entrega', 'agendamento', 'concluido');--> statement-breakpoint
CREATE TYPE "public"."status_pauta" AS ENUM('aguardando_direcao', 'ativa', 'concluida');--> statement-breakpoint
CREATE TYPE "public"."status_projeto" AS ENUM('ativo', 'pausado', 'concluido');--> statement-breakpoint
CREATE TYPE "public"."tipo_criativo" AS ENUM('reels', 'post', 'carrossel', 'stories', 'anuncio');--> statement-breakpoint
CREATE TYPE "public"."tipo_transicao" AS ENUM('criar', 'puxar', 'avancar', 'atalho', 'ajuste_cliente', 'aprovado_cliente', 'reatribuir');--> statement-breakpoint
CREATE TABLE "acesso_revelado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"acesso_id" uuid NOT NULL,
	"por" uuid NOT NULL,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "arquivo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cliente_id" uuid,
	"contrato_id" uuid,
	"projeto_id" uuid,
	"pauta_id" uuid,
	"criativo_id" uuid,
	"versao_id" uuid,
	"categoria" "categoria_arquivo" NOT NULL,
	"origem" "origem_arquivo" NOT NULL,
	"nome" text NOT NULL,
	"mime" text,
	"tamanho_bytes" bigint,
	"storage_key" text,
	"url" text,
	"ordem" integer DEFAULT 0 NOT NULL,
	"enviado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "arquivo_um_dono" CHECK (num_nonnulls("arquivo"."cliente_id", "arquivo"."contrato_id", "arquivo"."projeto_id", "arquivo"."pauta_id", "arquivo"."criativo_id", "arquivo"."versao_id") = 1),
	CONSTRAINT "arquivo_origem" CHECK (("arquivo"."origem" = 'sistema' and "arquivo"."storage_key" is not null) or ("arquivo"."origem" <> 'sistema' and "arquivo"."url" is not null))
);
--> statement-breakpoint
CREATE TABLE "auditoria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"membro_id" uuid,
	"entidade" text NOT NULL,
	"entidade_id" uuid NOT NULL,
	"acao" text NOT NULL,
	"dados" jsonb,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cliente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"razao_social" text,
	"tipo_documento" text,
	"documento" text,
	"inscricao_municipal" text,
	"nicho" text,
	"tamanho" text,
	"logo_url" text,
	"capa_url" text,
	"endereco" jsonb,
	"telefone" text,
	"email" text,
	"site" text,
	"instagram" text,
	"linkedin" text,
	"status" "status_cliente" DEFAULT 'ativo' NOT NULL,
	"valor_em_aberto" numeric(12, 2),
	"inadimplente_desde" date,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cliente_documento_digitos" CHECK ("cliente"."documento" ~ '^([0-9]{11}|[0-9]{14})$')
);
--> statement-breakpoint
CREATE TABLE "cliente_contato" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cliente_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"cargo" text,
	"email" text,
	"telefone" text,
	"principal" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cliente_status_historico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cliente_id" uuid NOT NULL,
	"de" "status_cliente",
	"para" "status_cliente" NOT NULL,
	"motivo" text,
	"por" uuid NOT NULL,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "comentario" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pauta_id" uuid,
	"criativo_id" uuid,
	"versao_id" uuid,
	"autor_id" uuid,
	"autor_cliente" text,
	"texto" text NOT NULL,
	"ancora" jsonb,
	"mencoes" uuid[] DEFAULT '{}',
	"resolvido" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comentario_alvo" CHECK ("comentario"."pauta_id" is not null or "comentario"."criativo_id" is not null),
	CONSTRAINT "comentario_autor" CHECK (num_nonnulls("comentario"."autor_id", "comentario"."autor_cliente") = 1)
);
--> statement-breakpoint
CREATE TABLE "configuracao" (
	"chave" text PRIMARY KEY NOT NULL,
	"valor" jsonb NOT NULL,
	"atualizado_por" uuid,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contrato" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cliente_id" uuid NOT NULL,
	"inicio" date NOT NULL,
	"fim" date NOT NULL,
	"valor_mensal" numeric(12, 2),
	"observacao" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "convite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"nome" text NOT NULL,
	"perfil" "perfil" NOT NULL,
	"areas" "area"[] DEFAULT '{}' NOT NULL,
	"horas_semana" integer DEFAULT 40 NOT NULL,
	"projeto_inicial_id" uuid,
	"token_hash" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"status" "status_convite" DEFAULT 'pendente' NOT NULL,
	"convidado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "convite_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "criativo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pauta_id" uuid NOT NULL,
	"tipo" "tipo_criativo" NOT NULL,
	"tema" text NOT NULL,
	"nome" text NOT NULL,
	"status" "status_criativo" DEFAULT 'todo' NOT NULL,
	"responsavel_id" uuid,
	"prazo" date,
	"publicacao_em" timestamp with time zone,
	"editoria" text,
	"objetivo" text,
	"publico_alvo" text,
	"legenda" text,
	"roteiro" text,
	"checklist" jsonb DEFAULT '[]'::jsonb,
	"ordem" integer DEFAULT 0 NOT NULL,
	"excluido_em" timestamp with time zone,
	"excluido_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "criativo_transicao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"criativo_id" uuid NOT NULL,
	"de" "status_criativo",
	"para" "status_criativo" NOT NULL,
	"tipo" "tipo_transicao" NOT NULL,
	"por" uuid,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "horas_estimadas" (
	"passo" "status_criativo" NOT NULL,
	"tipo" "tipo_criativo" NOT NULL,
	"horas" numeric(5, 2) NOT NULL,
	CONSTRAINT "horas_estimadas_passo_tipo_pk" PRIMARY KEY("passo","tipo")
);
--> statement-breakpoint
CREATE TABLE "liberacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pauta_id" uuid NOT NULL,
	"pedido_por" uuid NOT NULL,
	"motivo" text,
	"decisao" "decisao_liberacao",
	"decidido_por" uuid,
	"recado" text,
	"pedido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"decidido_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "lista" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" text NOT NULL,
	"valor" text NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "membro" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"nome" text NOT NULL,
	"apelido" text,
	"foto_url" text,
	"whatsapp" text,
	"perfil" "perfil" DEFAULT 'colaborador' NOT NULL,
	"areas" "area"[] DEFAULT '{}' NOT NULL,
	"horas_semana" integer DEFAULT 40 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"desativado_em" timestamp with time zone,
	"desativado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membro_userId_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "notificacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"membro_id" uuid NOT NULL,
	"evento" text NOT NULL,
	"titulo" text NOT NULL,
	"href" text,
	"dados" jsonb,
	"lida_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pauta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"projeto_id" uuid NOT NULL,
	"titulo" text NOT NULL,
	"briefing" text,
	"referencias" jsonb DEFAULT '[]'::jsonb,
	"roteiro" text,
	"prazo" date,
	"status" "status_pauta" DEFAULT 'ativa' NOT NULL,
	"liberada_em" timestamp with time zone,
	"concluida_em" timestamp with time zone,
	"criado_por" uuid NOT NULL,
	"excluido_em" timestamp with time zone,
	"excluido_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portal_decisao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portal_link_id" uuid NOT NULL,
	"versao_id" uuid NOT NULL,
	"nome_cliente" text NOT NULL,
	"decisao" "decisao" NOT NULL,
	"motivo_refacao_id" uuid,
	"ip" text,
	"em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_decisao_motivo" CHECK ("portal_decisao"."decisao" <> 'ajuste' or "portal_decisao"."motivo_refacao_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "portal_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pauta_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"criado_por" uuid NOT NULL,
	"revogado_em" timestamp with time zone,
	"ultimo_lembrete_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_link_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "portal_link_versao" (
	"portal_link_id" uuid NOT NULL,
	"versao_id" uuid NOT NULL,
	CONSTRAINT "portal_link_versao_portal_link_id_versao_id_pk" PRIMARY KEY("portal_link_id","versao_id")
);
--> statement-breakpoint
CREATE TABLE "preferencia_notificacao" (
	"membro_id" uuid NOT NULL,
	"evento" text NOT NULL,
	"sistema" boolean DEFAULT true NOT NULL,
	"email" boolean DEFAULT false NOT NULL,
	CONSTRAINT "preferencia_notificacao_membro_id_evento_pk" PRIMARY KEY("membro_id","evento")
);
--> statement-breakpoint
CREATE TABLE "projeto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cliente_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"descricao" text,
	"inicio" date,
	"prazo" date,
	"status" "status_projeto" DEFAULT 'ativo' NOT NULL,
	"gestor_id" uuid,
	"drive_folder_id" text,
	"excluido_em" timestamp with time zone,
	"excluido_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projeto_acesso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"projeto_id" uuid NOT NULL,
	"servico" text NOT NULL,
	"login" text,
	"senha_cifrada" text,
	"url" text,
	"nota" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projeto_membro" (
	"projeto_id" uuid NOT NULL,
	"membro_id" uuid NOT NULL,
	CONSTRAINT "projeto_membro_projeto_id_membro_id_pk" PRIMARY KEY("projeto_id","membro_id")
);
--> statement-breakpoint
CREATE TABLE "registro_horas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"criativo_id" uuid NOT NULL,
	"membro_id" uuid NOT NULL,
	"passo" "status_criativo" NOT NULL,
	"minutos" integer NOT NULL,
	"dia" date NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "versao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"criativo_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"o_que_mudou" text,
	"enviada_por" uuid,
	"enviada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "acesso_revelado" ADD CONSTRAINT "acesso_revelado_acesso_id_projeto_acesso_id_fk" FOREIGN KEY ("acesso_id") REFERENCES "public"."projeto_acesso"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acesso_revelado" ADD CONSTRAINT "acesso_revelado_por_membro_id_fk" FOREIGN KEY ("por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo" ADD CONSTRAINT "arquivo_cliente_id_cliente_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."cliente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo" ADD CONSTRAINT "arquivo_contrato_id_contrato_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contrato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo" ADD CONSTRAINT "arquivo_projeto_id_projeto_id_fk" FOREIGN KEY ("projeto_id") REFERENCES "public"."projeto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo" ADD CONSTRAINT "arquivo_pauta_id_pauta_id_fk" FOREIGN KEY ("pauta_id") REFERENCES "public"."pauta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo" ADD CONSTRAINT "arquivo_criativo_id_criativo_id_fk" FOREIGN KEY ("criativo_id") REFERENCES "public"."criativo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo" ADD CONSTRAINT "arquivo_versao_id_versao_id_fk" FOREIGN KEY ("versao_id") REFERENCES "public"."versao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo" ADD CONSTRAINT "arquivo_enviado_por_membro_id_fk" FOREIGN KEY ("enviado_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_membro_id_membro_id_fk" FOREIGN KEY ("membro_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cliente_contato" ADD CONSTRAINT "cliente_contato_cliente_id_cliente_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."cliente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cliente_status_historico" ADD CONSTRAINT "cliente_status_historico_cliente_id_cliente_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."cliente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cliente_status_historico" ADD CONSTRAINT "cliente_status_historico_por_membro_id_fk" FOREIGN KEY ("por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_pauta_id_pauta_id_fk" FOREIGN KEY ("pauta_id") REFERENCES "public"."pauta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_criativo_id_criativo_id_fk" FOREIGN KEY ("criativo_id") REFERENCES "public"."criativo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_versao_id_versao_id_fk" FOREIGN KEY ("versao_id") REFERENCES "public"."versao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_autor_id_membro_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuracao" ADD CONSTRAINT "configuracao_atualizado_por_membro_id_fk" FOREIGN KEY ("atualizado_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato" ADD CONSTRAINT "contrato_cliente_id_cliente_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."cliente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "convite" ADD CONSTRAINT "convite_projeto_inicial_id_projeto_id_fk" FOREIGN KEY ("projeto_inicial_id") REFERENCES "public"."projeto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "convite" ADD CONSTRAINT "convite_convidado_por_membro_id_fk" FOREIGN KEY ("convidado_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "criativo" ADD CONSTRAINT "criativo_pauta_id_pauta_id_fk" FOREIGN KEY ("pauta_id") REFERENCES "public"."pauta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "criativo" ADD CONSTRAINT "criativo_responsavel_id_membro_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "criativo" ADD CONSTRAINT "criativo_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "criativo_transicao" ADD CONSTRAINT "criativo_transicao_criativo_id_criativo_id_fk" FOREIGN KEY ("criativo_id") REFERENCES "public"."criativo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "criativo_transicao" ADD CONSTRAINT "criativo_transicao_por_membro_id_fk" FOREIGN KEY ("por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liberacao" ADD CONSTRAINT "liberacao_pauta_id_pauta_id_fk" FOREIGN KEY ("pauta_id") REFERENCES "public"."pauta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liberacao" ADD CONSTRAINT "liberacao_pedido_por_membro_id_fk" FOREIGN KEY ("pedido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liberacao" ADD CONSTRAINT "liberacao_decidido_por_membro_id_fk" FOREIGN KEY ("decidido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membro" ADD CONSTRAINT "membro_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membro" ADD CONSTRAINT "membro_desativado_por_membro_id_fk" FOREIGN KEY ("desativado_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notificacao" ADD CONSTRAINT "notificacao_membro_id_membro_id_fk" FOREIGN KEY ("membro_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pauta" ADD CONSTRAINT "pauta_projeto_id_projeto_id_fk" FOREIGN KEY ("projeto_id") REFERENCES "public"."projeto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pauta" ADD CONSTRAINT "pauta_criado_por_membro_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pauta" ADD CONSTRAINT "pauta_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_decisao" ADD CONSTRAINT "portal_decisao_portal_link_id_portal_link_id_fk" FOREIGN KEY ("portal_link_id") REFERENCES "public"."portal_link"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_decisao" ADD CONSTRAINT "portal_decisao_versao_id_versao_id_fk" FOREIGN KEY ("versao_id") REFERENCES "public"."versao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_decisao" ADD CONSTRAINT "portal_decisao_motivo_refacao_id_lista_id_fk" FOREIGN KEY ("motivo_refacao_id") REFERENCES "public"."lista"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_link" ADD CONSTRAINT "portal_link_pauta_id_pauta_id_fk" FOREIGN KEY ("pauta_id") REFERENCES "public"."pauta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_link" ADD CONSTRAINT "portal_link_criado_por_membro_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_link_versao" ADD CONSTRAINT "portal_link_versao_portal_link_id_portal_link_id_fk" FOREIGN KEY ("portal_link_id") REFERENCES "public"."portal_link"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_link_versao" ADD CONSTRAINT "portal_link_versao_versao_id_versao_id_fk" FOREIGN KEY ("versao_id") REFERENCES "public"."versao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preferencia_notificacao" ADD CONSTRAINT "preferencia_notificacao_membro_id_membro_id_fk" FOREIGN KEY ("membro_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projeto" ADD CONSTRAINT "projeto_cliente_id_cliente_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."cliente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projeto" ADD CONSTRAINT "projeto_gestor_id_membro_id_fk" FOREIGN KEY ("gestor_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projeto" ADD CONSTRAINT "projeto_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projeto_acesso" ADD CONSTRAINT "projeto_acesso_projeto_id_projeto_id_fk" FOREIGN KEY ("projeto_id") REFERENCES "public"."projeto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projeto_membro" ADD CONSTRAINT "projeto_membro_projeto_id_projeto_id_fk" FOREIGN KEY ("projeto_id") REFERENCES "public"."projeto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projeto_membro" ADD CONSTRAINT "projeto_membro_membro_id_membro_id_fk" FOREIGN KEY ("membro_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registro_horas" ADD CONSTRAINT "registro_horas_criativo_id_criativo_id_fk" FOREIGN KEY ("criativo_id") REFERENCES "public"."criativo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registro_horas" ADD CONSTRAINT "registro_horas_membro_id_membro_id_fk" FOREIGN KEY ("membro_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versao" ADD CONSTRAINT "versao_criativo_id_criativo_id_fk" FOREIGN KEY ("criativo_id") REFERENCES "public"."criativo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versao" ADD CONSTRAINT "versao_enviada_por_membro_id_fk" FOREIGN KEY ("enviada_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "arquivo_pauta_id_index" ON "arquivo" USING btree ("pauta_id");--> statement-breakpoint
CREATE INDEX "arquivo_criativo_id_index" ON "arquivo" USING btree ("criativo_id");--> statement-breakpoint
CREATE INDEX "arquivo_versao_id_index" ON "arquivo" USING btree ("versao_id");--> statement-breakpoint
CREATE INDEX "auditoria_entidade_entidade_id_index" ON "auditoria" USING btree ("entidade","entidade_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cliente_documento_index" ON "cliente" USING btree ("documento") WHERE "cliente"."documento" is not null;--> statement-breakpoint
CREATE INDEX "cliente_contato_cliente_id_index" ON "cliente_contato" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "comentario_pauta_id_index" ON "comentario" USING btree ("pauta_id");--> statement-breakpoint
CREATE INDEX "comentario_criativo_id_index" ON "comentario" USING btree ("criativo_id");--> statement-breakpoint
CREATE INDEX "contrato_cliente_id_index" ON "contrato" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "contrato_fim_index" ON "contrato" USING btree ("fim");--> statement-breakpoint
CREATE INDEX "criativo_pauta_id_index" ON "criativo" USING btree ("pauta_id");--> statement-breakpoint
CREATE INDEX "criativo_status_index" ON "criativo" USING btree ("status");--> statement-breakpoint
CREATE INDEX "criativo_responsavel_id_index" ON "criativo" USING btree ("responsavel_id");--> statement-breakpoint
CREATE INDEX "criativo_transicao_criativo_id_index" ON "criativo_transicao" USING btree ("criativo_id");--> statement-breakpoint
CREATE INDEX "liberacao_pauta_id_index" ON "liberacao" USING btree ("pauta_id");--> statement-breakpoint
CREATE INDEX "notificacao_membro_id_lida_em_index" ON "notificacao" USING btree ("membro_id","lida_em");--> statement-breakpoint
CREATE INDEX "pauta_projeto_id_index" ON "pauta" USING btree ("projeto_id");--> statement-breakpoint
CREATE INDEX "portal_decisao_versao_id_index" ON "portal_decisao" USING btree ("versao_id");--> statement-breakpoint
CREATE INDEX "portal_link_pauta_id_index" ON "portal_link" USING btree ("pauta_id");--> statement-breakpoint
CREATE INDEX "projeto_cliente_id_index" ON "projeto" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "projeto_acesso_projeto_id_index" ON "projeto_acesso" USING btree ("projeto_id");--> statement-breakpoint
CREATE INDEX "registro_horas_criativo_id_index" ON "registro_horas" USING btree ("criativo_id");--> statement-breakpoint
CREATE INDEX "registro_horas_membro_id_dia_index" ON "registro_horas" USING btree ("membro_id","dia");--> statement-breakpoint
CREATE UNIQUE INDEX "versao_criativo_id_numero_index" ON "versao" USING btree ("criativo_id","numero");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");