ALTER TABLE "comentario" ADD COLUMN "editado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "comentario" ADD COLUMN "excluido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "contrato" ADD COLUMN "excluido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "registro_horas" ADD COLUMN "excluido_em" timestamp with time zone;