ALTER TABLE "portal_link" ADD COLUMN "token_cifrado" text NOT NULL;--> statement-breakpoint
ALTER TABLE "portal_link" ADD COLUMN "enviado_em" timestamp with time zone DEFAULT now() NOT NULL;