ALTER TABLE "criativo" ADD COLUMN "etapas" jsonb;--> statement-breakpoint
ALTER TABLE "criativo" ADD COLUMN "etapa" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "criativo_transicao" ADD COLUMN "etapa_de" text;--> statement-breakpoint
ALTER TABLE "criativo_transicao" ADD COLUMN "etapa_para" text;