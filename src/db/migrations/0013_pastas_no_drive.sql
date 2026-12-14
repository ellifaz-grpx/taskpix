CREATE TABLE "pasta_drive" (
	"nivel" text NOT NULL,
	"entidade_id" uuid NOT NULL,
	"folder_id" text NOT NULL,
	"nome" text NOT NULL,
	"propria" boolean DEFAULT true NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pasta_drive_nivel_entidade_id_pk" PRIMARY KEY("nivel","entidade_id")
);
