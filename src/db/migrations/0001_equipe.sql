ALTER TABLE "convite" ADD COLUMN "token_cifrado" text NOT NULL;--> statement-breakpoint
ALTER TABLE "convite" ADD COLUMN "enviado_em" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "convite" ADD COLUMN "aceito_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "convite" ADD COLUMN "membro_id" uuid;--> statement-breakpoint
ALTER TABLE "membro" ADD COLUMN "ultimo_acesso_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "convite" ADD CONSTRAINT "convite_membro_id_membro_id_fk" FOREIGN KEY ("membro_id") REFERENCES "public"."membro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "convite_email_index" ON "convite" USING btree ("email");