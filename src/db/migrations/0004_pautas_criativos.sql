ALTER TABLE "criativo" ADD COLUMN "blocos" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "pauta" ADD COLUMN "legenda" text;