ALTER TABLE "arquivo" ADD COLUMN "excluido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cliente" ADD COLUMN "responsavel_id" uuid;--> statement-breakpoint
ALTER TABLE "cliente_contato" ADD COLUMN "excluido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projeto" ADD COLUMN "briefing" jsonb;--> statement-breakpoint
ALTER TABLE "projeto_acesso" ADD COLUMN "criado_por" uuid;--> statement-breakpoint
ALTER TABLE "projeto_acesso" ADD COLUMN "excluido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cliente" ADD CONSTRAINT "cliente_responsavel_id_membro_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projeto_acesso" ADD CONSTRAINT "projeto_acesso_criado_por_membro_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "arquivo_cliente_id_index" ON "arquivo" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "arquivo_contrato_id_index" ON "arquivo" USING btree ("contrato_id");--> statement-breakpoint
CREATE INDEX "arquivo_projeto_id_index" ON "arquivo" USING btree ("projeto_id");