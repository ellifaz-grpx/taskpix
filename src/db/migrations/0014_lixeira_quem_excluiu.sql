ALTER TABLE "arquivo" ADD COLUMN "excluido_por" uuid;--> statement-breakpoint
ALTER TABLE "cliente_contato" ADD COLUMN "excluido_por" uuid;--> statement-breakpoint
ALTER TABLE "comentario" ADD COLUMN "excluido_por" uuid;--> statement-breakpoint
ALTER TABLE "contrato" ADD COLUMN "excluido_por" uuid;--> statement-breakpoint
ALTER TABLE "projeto_acesso" ADD COLUMN "excluido_por" uuid;--> statement-breakpoint
ALTER TABLE "registro_horas" ADD COLUMN "excluido_por" uuid;--> statement-breakpoint
ALTER TABLE "arquivo" ADD CONSTRAINT "arquivo_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cliente_contato" ADD CONSTRAINT "cliente_contato_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato" ADD CONSTRAINT "contrato_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projeto_acesso" ADD CONSTRAINT "projeto_acesso_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registro_horas" ADD CONSTRAINT "registro_horas_excluido_por_membro_id_fk" FOREIGN KEY ("excluido_por") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;