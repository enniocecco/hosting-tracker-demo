CREATE TABLE "attivita" (
	"id" serial PRIMARY KEY NOT NULL,
	"pacchetto_id" integer NOT NULL,
	"data" date NOT NULL,
	"descrizione" text NOT NULL,
	"minuti" integer NOT NULL,
	"servizio_id" integer,
	"creato" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pacchetti_ore" (
	"id" serial PRIMARY KEY NOT NULL,
	"cliente_id" integer NOT NULL,
	"minuti" integer NOT NULL,
	"prezzo_centesimi" integer,
	"acquistato" date NOT NULL,
	"scadenza" date,
	"fattura_id" integer,
	"riga_fattura_id" integer,
	"chiuso" date,
	"note" text,
	"creato" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attivita" ADD CONSTRAINT "attivita_pacchetto_id_pacchetti_ore_id_fk" FOREIGN KEY ("pacchetto_id") REFERENCES "public"."pacchetti_ore"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attivita" ADD CONSTRAINT "attivita_servizio_id_servizi_id_fk" FOREIGN KEY ("servizio_id") REFERENCES "public"."servizi"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pacchetti_ore" ADD CONSTRAINT "pacchetti_ore_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pacchetti_ore" ADD CONSTRAINT "pacchetti_ore_fattura_id_fatture_id_fk" FOREIGN KEY ("fattura_id") REFERENCES "public"."fatture"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pacchetti_ore" ADD CONSTRAINT "pacchetti_ore_riga_fattura_id_righe_fattura_id_fk" FOREIGN KEY ("riga_fattura_id") REFERENCES "public"."righe_fattura"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attivita_pacchetto" ON "attivita" USING btree ("pacchetto_id");--> statement-breakpoint
CREATE INDEX "attivita_data" ON "attivita" USING btree ("data");--> statement-breakpoint
CREATE INDEX "pacchetti_ore_cliente" ON "pacchetti_ore" USING btree ("cliente_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pacchetti_ore_riga" ON "pacchetti_ore" USING btree ("riga_fattura_id");