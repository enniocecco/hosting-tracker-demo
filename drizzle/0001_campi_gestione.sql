CREATE TYPE "public"."fatturazione" AS ENUM('si', 'no', 'compreso');--> statement-breakpoint
CREATE TYPE "public"."pagatore" AS ENUM('io', 'cliente', 'nessuno');--> statement-breakpoint
CREATE TYPE "public"."parte" AS ENUM('io', 'cliente', 'altri');--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "interno" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fornitori" ADD COLUMN "mio_account" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "server" ADD COLUMN "paga_fornitore" "pagatore";--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "gestione" "parte";--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "gestore_nome" text;--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "intestatario" "parte";--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "intestatario_nome" text;--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "account" "parte";--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "account_nome" text;--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "paga_fornitore" "pagatore";--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "fatturazione" "fatturazione";--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "compreso_in_id" integer;--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "prossima_fattura" date;--> statement-breakpoint
ALTER TABLE "servizi" ADD COLUMN "verificato" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "servizi" ADD CONSTRAINT "servizi_compreso_in_id_servizi_id_fk" FOREIGN KEY ("compreso_in_id") REFERENCES "public"."servizi"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "servizi_prossima_fattura" ON "servizi" USING btree ("prossima_fattura");--> statement-breakpoint
/*
 * Riempimento dei campi nuovi, solo nei casi sicuri. Tutto resta «da verificare»
 * finché l'utente non conferma; quello che non è sicuro resta vuoto (= da verificare).
 */

-- Ricavati dalle fatture: la data calcolata dall'ultima fattura è la prossima fattura.
-- Per hosting, email, manutenzione e altro non è una scadenza presso il fornitore, quindi
-- passa di campo; per i domini resta anche come scadenza.
UPDATE "servizi" SET
  "prossima_fattura" = "prossimo_rinnovo",
  "prossimo_rinnovo" = CASE WHEN "tipo" = 'dominio' THEN "prossimo_rinnovo" ELSE NULL END
WHERE "fonte" = 'fattura' AND "da_verificare" AND "prossima_fattura" IS NULL AND "prossimo_rinnovo" IS NOT NULL;--> statement-breakpoint

-- Attivo e con fatture collegate: l'utente lo fattura e lo gestisce.
UPDATE "servizi" s SET
  "fatturazione" = 'si',
  "gestione" = coalesce(s."gestione", 'io')
WHERE s."fatturazione" IS NULL AND s."stato" <> 'disdetto'
  AND EXISTS (SELECT 1 FROM "righe_fattura" r WHERE r."servizio_id" = s."id");--> statement-breakpoint

-- Un sito su un server dell'utente (un server senza cliente): lo gestisce lui, sul suo account, e paga lui.
UPDATE "servizi" s SET
  "gestione" = coalesce(s."gestione", 'io'),
  "account" = coalesce(s."account", 'io'),
  "paga_fornitore" = coalesce(s."paga_fornitore", 'io')
FROM "server" v
WHERE v."id" = s."server_id" AND v."cliente_id" IS NULL AND s."tipo" = 'hosting';--> statement-breakpoint

-- Il dominio scritto nella riga di fattura dell'hosting («hosting e dominio»): compreso nell'hosting.
UPDATE "servizi" d SET
  "fatturazione" = 'compreso',
  "compreso_in_id" = h."id",
  "gestione" = coalesce(d."gestione", 'io')
FROM "servizi" h
WHERE d."tipo" = 'dominio' AND d."fatturazione" IS NULL AND d."stato" <> 'disdetto'
  AND h."tipo" = 'hosting' AND h."stato" <> 'disdetto' AND h."fatturazione" = 'si'
  AND h."cliente_id" = d."cliente_id" AND lower(h."nome") = lower(d."nome")
  AND h."note" ~ 'comprende anche: [^.]*dominio';--> statement-breakpoint

-- I server dell'utente (senza cliente) li paga lui.
UPDATE "server" SET "paga_fornitore" = 'io' WHERE "cliente_id" IS NULL AND "paga_fornitore" IS NULL;--> statement-breakpoint

-- Il fornitore dei server dell'utente: lì l'utente ha un account suo.
UPDATE "fornitori" f SET "mio_account" = true
WHERE EXISTS (SELECT 1 FROM "server" v WHERE v."fornitore_id" = f."id" AND v."cliente_id" IS NULL);
