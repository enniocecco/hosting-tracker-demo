import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { panoramica } from "@/db/dati";
import { fornitori, servizi } from "@/db/schema";
import { creaDemo, preparaDemo, type Demo } from "@/demo";
import { aggiungiGiorni } from "@/lib/date";
import { messaggioPrevisto } from "@/lib/errori";
import { aggiornaDaFic } from "@/lib/fic/aggiorna";
import { modalitaDemo } from "@/lib/modalita";

/** La Panoramica come la vede chi avvia la demo a mezzogiorno di quel giorno. */
async function racconto(giorno: string) {
  vi.setSystemTime(`${giorno}T12:00:00+01:00`);
  delete (globalThis as { demo?: Demo }).demo; // Un riavvio.
  await preparaDemo();
  const p = await panoramica();
  const conta = (valori: (string | null)[]) =>
    Object.fromEntries([...new Set(valori)].sort().map((v) => [String(v), valori.filter((x) => x === v).length]));
  return {
    stati: conta(p.servizi.map((s) => s.statoVero)),
    fatture: conta(p.servizi.map((s) => s.fattura)),
    daVerificare: p.servizi.filter((s) => s.daVerificare).map((s) => s.nome),
    ore: p.pacchetti.map((x) => `${x.nomeCliente}: ${x.saldo.stato}`),
    pacchettiDaConfermare: p.pacchettiDaConfermare,
    fattureNelFuturo: p.servizi.filter((s) => s.ultimaFattura && s.ultimaFattura > p.oggi).length,
  };
}

describe("la demo", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("racconta la stessa storia in qualunque giorno si apra", async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.useFakeTimers({ toFake: ["Date"] });
    const atteso = await racconto("2026-12-18");
    expect(atteso).toMatchInlineSnapshot(`
      {
        "daVerificare": [
          "falegnameriatruciolo.it",
          "gelateriapolonord.com",
          "libreriasegnalibroblu.it",
          "vecchiocatalogo.it",
        ],
        "fatture": {
          "da_fatturare": 3,
          "fermo": 1,
          "null": 16,
          "ok": 6,
          "presto": 8,
        },
        "fattureNelFuturo": 0,
        "ore": [
          "Cantina Colle Ventoso: finito",
          "Hotel Belvedere al Lago: in_esaurimento",
          "Palestra Baricentro: scaduto",
          "Studio Tecnico Valmorin: chiuso",
          "Studio Tecnico Valmorin: attivo",
        ],
        "pacchettiDaConfermare": 1,
        "stati": {
          "attivo": 22,
          "da_rinnovare": 9,
          "disdetto": 1,
          "scaduto": 2,
        },
      }
    `);
    // Fine mese, anno nuovo, anno bisestile.
    for (const giorno of ["2026-12-31", "2027-01-01", "2027-03-28", "2027-08-31", "2028-02-29", "2029-05-15"]) {
      expect(await racconto(giorno), giorno).toEqual(atteso);
    }
  });

  it("l'aggiornamento porta un rinnovo e un cliente nuovo, una volta sola", async () => {
    const oggi = "2026-12-18";
    const { db, fonte } = await creaDemo(oggi);
    const cantina = () =>
      db.select().from(servizi).where(eq(servizi.chiaveImport, "fattura:102:hosting:cantinacolleventoso.it"));
    expect((await cantina())[0].prossimaFattura).toBe(aggiungiGiorni(oggi, -9));

    expect(await aggiornaDaFic(db, fonte, oggi)).toMatchObject({ clientiNuovi: 1, fattureNuove: 2, serviziNuovi: 1 });
    expect((await cantina())[0].prossimaFattura).toBe("2027-12-17");

    expect(await aggiornaDaFic(db, fonte, oggi)).toMatchObject({ clientiNuovi: 0, fattureNuove: 0, serviziNuovi: 0 });
  });

  it("una voce doppia si spiega, un guasto no", async () => {
    const { db } = await creaDemo("2026-12-18");
    const doppia = await db.insert(fornitori).values({ nome: "ARUBA" }).catch((e: unknown) => e);
    expect(messaggioPrevisto(doppia)).toMatch(/Esiste già/);
    expect(messaggioPrevisto(new Error("connessione caduta"))).toBeNull();
  });
});

describe("quando c'è la demo", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["in sviluppo, senza database", "", "development", true],
    ["con un database vero mai, quindi mai l'ingresso libero", "postgres://localhost/vero", "development", false],
    ["in produzione mai, anche se manca il database", "", "production", false],
  ])("%s", (_caso, url, ambiente, attesa) => {
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("NODE_ENV", ambiente);
    expect(modalitaDemo()).toBe(attesa);
  });
});
