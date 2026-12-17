ALTER TYPE "public"."tipo_criativo" ADD VALUE 'tarefa';--> statement-breakpoint
ALTER TABLE "pauta" ADD COLUMN "interna" boolean DEFAULT false NOT NULL;