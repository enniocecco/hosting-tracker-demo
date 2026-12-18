CREATE TYPE "public"."ciclo" AS ENUM('mensile', 'trimestrale', 'semestrale', 'annuale', 'biennale', 'triennale', 'una_tantum');--> statement-breakpoint
CREATE TYPE "public"."fonte" AS ENUM('fattura', 'server', 'pubblica', 'manuale');--> statement-breakpoint
CREATE TYPE "public"."stato_server" AS ENUM('attivo', 'in_dismissione', 'dismesso');--> statement-breakpoint
CREATE TYPE "public"."stato_servizio" AS ENUM('attivo', 'da_rinnovare', 'scaduto', 'disdetto');--> statement-breakpoint
CREATE TYPE "public"."tipo_server" AS ENUM('dedicato', 'vps', 'condiviso', 'cloud', 'altro');--> statement-breakpoint
CREATE TYPE "public"."tipo_servizio" AS ENUM('dominio', 'hosting', 'email', 'ssl', 'backup', 'manutenzione', 'licenza', 'dns', 'altro');--> statement-breakpoint
CREATE TABLE "clienti" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"partita_iva" text,
	"codice_fiscale" text,
	"email" text,
	"telefono" text,
	"referente" text,
	"indirizzo" text,
	"note" text,
	"fic_id" text,
	"da_verificare" boolean DEFAULT false NOT NULL,
	"creato" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fatture" (
	"id" serial PRIMARY KEY NOT NULL,
	"fic_id" text NOT NULL,
	"numero" text,
	"data" date NOT NULL,
	"cliente_id" integer,
	"fic_cliente_id" text,
	"nome_cliente" text,
	"totale_netto_centesimi" integer DEFAULT 0 NOT NULL,
	"totale_lordo_centesimi" integer DEFAULT 0 NOT NULL,
	"incassata" boolean DEFAULT false NOT NULL,
	"data_incasso" date,
	"creato" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fornitori" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"categoria" text,
	"pannello" text,
	"voce_1password" text,
	"note" text,
	"creato" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "importazioni" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo" text NOT NULL,
	"iniziata" timestamp with time zone DEFAULT now() NOT NULL,
	"finita" timestamp with time zone,
	"esito" text,
	"conteggi" jsonb
);
--> statement-breakpoint
CREATE TABLE "righe_fattura" (
	"id" serial PRIMARY KEY NOT NULL,
	"fattura_id" integer NOT NULL,
	"posizione" integer NOT NULL,
	"descrizione" text DEFAULT '' NOT NULL,
	"quantita" numeric(12, 3) DEFAULT 1 NOT NULL,
	"prezzo_unitario_centesimi" integer DEFAULT 0 NOT NULL,
	"importo_netto_centesimi" integer DEFAULT 0 NOT NULL,
	"servizio_id" integer,
	"creato" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scarti" (
	"chiave" text PRIMARY KEY NOT NULL,
	"quando" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "server" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"fornitore_id" integer,
	"cliente_id" integer,
	"tipo" "tipo_server" DEFAULT 'vps' NOT NULL,
	"stato" "stato_server" DEFAULT 'attivo' NOT NULL,
	"ip" text,
	"hostname" text,
	"datacenter" text,
	"sistema" text,
	"pannello" text,
	"voce_1password" text,
	"disco_gb" integer,
	"costo_centesimi" integer,
	"costo_ciclo" "ciclo",
	"prossimo_rinnovo" date,
	"rinnovo_automatico" boolean DEFAULT true NOT NULL,
	"dismissione" date,
	"fonte" "fonte" DEFAULT 'manuale' NOT NULL,
	"da_verificare" boolean DEFAULT false NOT NULL,
	"note" text,
	"creato" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "servizi" (
	"id" serial PRIMARY KEY NOT NULL,
	"cliente_id" integer,
	"tipo" "tipo_servizio" NOT NULL,
	"nome" text NOT NULL,
	"fornitore_id" integer,
	"server_id" integer,
	"voce_1password" text,
	"registrar_id" integer,
	"nameserver" text,
	"dns_presso" text,
	"ip_sito" text,
	"mx" text,
	"posta_presso" text,
	"utente_server" text,
	"spazio_usato_mb" integer,
	"quota_mb" integer,
	"php" text,
	"cms" text,
	"cms_versione" text,
	"database_n" integer,
	"caselle" integer,
	"costo_centesimi" integer,
	"costo_ciclo" "ciclo",
	"prezzo_centesimi" integer,
	"prezzo_ciclo" "ciclo",
	"data_inizio" date,
	"prossimo_rinnovo" date,
	"stato" "stato_servizio" DEFAULT 'attivo' NOT NULL,
	"rinnovo_automatico" boolean DEFAULT false NOT NULL,
	"fonte" "fonte" DEFAULT 'manuale' NOT NULL,
	"da_verificare" boolean DEFAULT false NOT NULL,
	"note" text,
	"chiave_import" text,
	"creato" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tentativi_accesso" (
	"chi" text PRIMARY KEY NOT NULL,
	"quanti" integer NOT NULL,
	"scade" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fatture" ADD CONSTRAINT "fatture_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "righe_fattura" ADD CONSTRAINT "righe_fattura_fattura_id_fatture_id_fk" FOREIGN KEY ("fattura_id") REFERENCES "public"."fatture"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "righe_fattura" ADD CONSTRAINT "righe_fattura_servizio_id_servizi_id_fk" FOREIGN KEY ("servizio_id") REFERENCES "public"."servizi"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server" ADD CONSTRAINT "server_fornitore_id_fornitori_id_fk" FOREIGN KEY ("fornitore_id") REFERENCES "public"."fornitori"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server" ADD CONSTRAINT "server_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servizi" ADD CONSTRAINT "servizi_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servizi" ADD CONSTRAINT "servizi_fornitore_id_fornitori_id_fk" FOREIGN KEY ("fornitore_id") REFERENCES "public"."fornitori"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servizi" ADD CONSTRAINT "servizi_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servizi" ADD CONSTRAINT "servizi_registrar_id_fornitori_id_fk" FOREIGN KEY ("registrar_id") REFERENCES "public"."fornitori"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "clienti_fic_id" ON "clienti" USING btree ("fic_id");--> statement-breakpoint
CREATE INDEX "clienti_nome" ON "clienti" USING btree ("nome");--> statement-breakpoint
CREATE UNIQUE INDEX "fatture_fic_id" ON "fatture" USING btree ("fic_id");--> statement-breakpoint
CREATE INDEX "fatture_cliente" ON "fatture" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "fatture_data" ON "fatture" USING btree ("data");--> statement-breakpoint
CREATE UNIQUE INDEX "fornitori_nome" ON "fornitori" USING btree (lower("nome"));--> statement-breakpoint
CREATE UNIQUE INDEX "righe_fattura_posizione" ON "righe_fattura" USING btree ("fattura_id","posizione");--> statement-breakpoint
CREATE INDEX "righe_fattura_servizio" ON "righe_fattura" USING btree ("servizio_id");--> statement-breakpoint
CREATE UNIQUE INDEX "server_ip" ON "server" USING btree ("ip");--> statement-breakpoint
CREATE UNIQUE INDEX "servizi_chiave_import" ON "servizi" USING btree ("chiave_import");--> statement-breakpoint
CREATE INDEX "servizi_cliente" ON "servizi" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "servizi_server" ON "servizi" USING btree ("server_id");--> statement-breakpoint
CREATE INDEX "servizi_rinnovo" ON "servizi" USING btree ("prossimo_rinnovo");