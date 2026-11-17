CREATE TABLE "uso_ia" (
	"usuario_id" uuid NOT NULL,
	"data" date NOT NULL,
	"chamadas" integer NOT NULL,
	CONSTRAINT "uso_ia_usuario_id_data_pk" PRIMARY KEY("usuario_id","data"),
	CONSTRAINT "uso_ia_chamadas" CHECK ("uso_ia"."chamadas" >= 0)
);
--> statement-breakpoint
ALTER TABLE "uso_ia" ADD CONSTRAINT "uso_ia_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "uso_ia_data_idx" ON "uso_ia" USING btree ("data");