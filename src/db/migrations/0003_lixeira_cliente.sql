ALTER TABLE "cliente" ADD COLUMN "excluido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cliente" ADD COLUMN "excluido_por" uuid;--> statement-breakpoint
ALTER TABLE "cliente" ADD CONSTRAINT "cliente_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;