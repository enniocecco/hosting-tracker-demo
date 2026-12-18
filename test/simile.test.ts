import { describe, expect, it } from "vitest";

import type { Servizio } from "@/db/schema";
import { servizioSimile } from "@/lib/simile";

// Un servizio inventato con tutti i campi pieni.
const origine: Servizio = {
  id: 42,
  clienteId: 7,
  tipo: "hosting",
  nome: "esempio-prova.it",
  fornitoreId: 3,
  serverId: 2,
  voce1Password: "Hosting esempio-prova",
  registrarId: 5,
  nameserver: "ns1.esempio.net",
  dnsPresso: "Cloudflare",
  ipSito: "203.0.113.10",
  mx: "mx.esempio.net",
  postaPresso: "Google",
  utenteServer: "esempioprova",
  spazioUsatoMb: 850,
  quotaMb: 10240,
  php: "8.3",
  cms: "WordPress",
  cmsVersione: "6.7",
  databaseN: 2,
  caselle: 4,
  gestione: "altri",
  gestoreNome: "Studio Prova",
  intestatario: "cliente",
  intestatarioNome: null,
  account: "io",
  accountNome: null,
  pagaFornitore: "io",
  fatturazione: "compreso",
  compresoInId: 9,
  prossimaFattura: "2027-01-10",
  costoCentesimi: 1290,
  costoCiclo: "mensile",
  prezzoCentesimi: 24000,
  prezzoCiclo: "annuale",
  dataInizio: "2020-05-01",
  prossimoRinnovo: "2027-05-01",
  stato: "da_rinnovare",
  rinnovoAutomatico: true,
  fonte: "fattura",
  daVerificare: false,
  verificato: new Date("2026-11-01T10:00:00Z"),
  note: "Sito vetrina con modulo contatti.",
  chiaveImport: "fic:riga:123",
  creato: new Date("2020-05-01T10:00:00Z"),
  aggiornato: new Date("2026-11-01T10:00:00Z"),
};

describe("Crea simile", () => {
  const copia = servizioSimile(origine);

  it("copia cliente, tipo, fornitore e server, gestione e fatturazione, importi e note", () => {
    expect(copia).toMatchObject({
      tipo: "hosting",
      clienteId: 7,
      fornitoreId: 3,
      registrarId: 5,
      serverId: 2,
      gestione: "altri",
      gestoreNome: "Studio Prova",
      intestatario: "cliente",
      account: "io",
      pagaFornitore: "io",
      fatturazione: "compreso",
      compresoInId: 9,
      prezzoCentesimi: 24000,
      prezzoCiclo: "annuale",
      costoCentesimi: 1290,
      costoCiclo: "mensile",
      rinnovoAutomatico: true,
      note: "Sito vetrina con modulo contatti.",
    });
  });

  it("non copia nome, date, fatture, dati tecnici e accesso; parte da verificare", () => {
    expect(copia.nome).toBe("");
    expect(copia.daVerificare).toBe(true);
    expect(copia.stato).toBe("attivo");
    expect(copia.fonte).toBe("manuale");
    for (const campo of [
      "id",
      "prossimaFattura",
      "prossimoRinnovo",
      "dataInizio",
      "verificato",
      "chiaveImport",
      "voce1Password",
      "nameserver",
      "ipSito",
      "mx",
      "utenteServer",
      "spazioUsatoMb",
      "quotaMb",
      "cms",
      "caselle",
    ] as const) {
      expect(copia[campo as keyof typeof copia], campo).toBeUndefined();
    }
  });
});
