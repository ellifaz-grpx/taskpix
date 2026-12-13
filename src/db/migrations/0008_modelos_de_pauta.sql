CREATE TYPE "public"."recorrencia_modelo" AS ENUM('mensal', 'trimestral', 'sob_demanda');--> statement-breakpoint
CREATE TABLE "modelo_criativo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"modelo_id" uuid NOT NULL,
	"tipo" "tipo_criativo" NOT NULL,
	"tema" text NOT NULL,
	"editoria" text,
	"semana" integer DEFAULT 1 NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "modelo_pauta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"descricao" text,
	"recorrencia" "recorrencia_modelo" DEFAULT 'mensal' NOT NULL,
	"briefing" text,
	"checklist" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pauta" ADD COLUMN "checklist" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "pauta" ADD COLUMN "modelo_id" uuid;--> statement-breakpoint
ALTER TABLE "modelo_criativo" ADD CONSTRAINT "modelo_criativo_modelo_id_modelo_pauta_id_fk" FOREIGN KEY ("modelo_id") REFERENCES "public"."modelo_pauta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modelo_pauta" ADD CONSTRAINT "modelo_pauta_criado_por_membro_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "modelo_criativo_modelo_id_index" ON "modelo_criativo" USING btree ("modelo_id");--> statement-breakpoint
ALTER TABLE "pauta" ADD CONSTRAINT "pauta_modelo_id_modelo_pauta_id_fk" FOREIGN KEY ("modelo_id") REFERENCES "public"."modelo_pauta"("id") ON DELETE set null ON UPDATE no action;