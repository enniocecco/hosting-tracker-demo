import { describe, expect, it } from "vitest";

import {
  daRivendere,
  durata,
  leggiOre,
  leggiTempo,
  nelPeriodo,
  ore,
  pacchettoDallaRiga,
  pacchettoPredefinito,
  saldo,
  tempoPerCampo,
  type PacchettoBase,
} from "@/lib/ore";

describe("lettura del tempo", () => {
  it("capisce i modi di scrivere più comuni", () => {
    expect(leggiTempo("1:30")).toBe(90);
    expect(leggiTempo("0:45")).toBe(45);
    expect(leggiTempo("1,5")).toBe(90);
    expect(leggiTempo("1.5")).toBe(90);
    expect(leggiTempo("0,25")).toBe(15);
    expect(leggiTempo("90m")).toBe(90);
    expect(leggiTempo("45 min")).toBe(45);
    expect(leggiTempo("45 minuti")).toBe(45);
    expect(leggiTempo("30'")).toBe(30);
    expect(leggiTempo("2h")).toBe(120);
    expect(leggiTempo("2 ore")).toBe(120);
    expect(leggiTempo("1 ora")).toBe(60);
    expect(leggiTempo("1h30")).toBe(90);
    expect(leggiTempo("1h 30m")).toBe(90);
    expect(leggiTempo("1 ora e 15")).toBe(75);
    expect(leggiTempo("2 ore 15 min")).toBe(135);
    expect(leggiTempo(" 1,5 H ")).toBe(90);
  });

  it("un numero intero da solo: fino a 12 sono ore, oltre minuti", () => {
    expect(leggiTempo("1")).toBe(60);
    expect(leggiTempo("8")).toBe(480);
    expect(leggiTempo("12")).toBe(720);
    expect(leggiTempo("20")).toBe(20);
    expect(leggiTempo("90")).toBe(90);
  });

  it("vuoto è null, il resto che non si capisce è NaN", () => {
    expect(leggiTempo("")).toBeNull();
    expect(leggiTempo("   ")).toBeNull();
    expect(leggiTempo(null)).toBeNull();
    expect(leggiTempo("un'ora")).toBeNaN();
    expect(leggiTempo("1:75")).toBeNaN();
    expect(leggiTempo("-1")).toBeNaN();
  });

  it("le ore comprate sono sempre ore", () => {
    expect(leggiOre("20")).toBe(1200);
    expect(leggiOre("7,5")).toBe(450);
    expect(leggiOre("40 ore")).toBe(2400);
    expect(leggiOre("7:30")).toBe(450);
    expect(leggiOre("")).toBeNull();
    expect(leggiOre("venti")).toBeNaN();
  });

  it("scrive ore e durate in italiano", () => {
    expect(ore(390)).toBe("6,5");
    expect(ore(1200)).toBe("20");
    expect(ore(400)).toBe("6,67");
    expect(ore(-210)).toBe("-3,5");
    expect(durata(45)).toBe("45 min");
    expect(durata(120)).toBe("2 h");
    expect(durata(90)).toBe("1 h 30");
    expect(durata(65)).toBe("1 h 05");
    expect(tempoPerCampo(90)).toBe("1:30");
    expect(tempoPerCampo(45)).toBe("0:45");
  });
});

const p = (id: number, minuti: number, acquistato: string, altro: Partial<PacchettoBase> = {}): PacchettoBase => ({
  id,
  minuti,
  acquistato,
  scadenza: null,
  chiuso: null,
  ...altro,
});

describe("scalare le ore", () => {
  const oggi = "2026-12-13";

  it("toglie il tempo delle attività dalle ore comprate", () => {
    expect(saldo(p(1, 1200, "2026-01-10"), 810, oggi)).toEqual({ usati: 810, rimasti: 390, inPiu: 0, stato: "attivo" });
  });

  it("sotto il 20% o sotto 2 ore è in esaurimento", () => {
    expect(saldo(p(1, 1200, "2026-01-10"), 1000, oggi).stato).toBe("in_esaurimento"); // 3 h 20 su 20: sotto il 20%
    expect(saldo(p(1, 300, "2026-01-10"), 200, oggi).stato).toBe("in_esaurimento"); // 1 h 40: sotto 2 ore
    expect(saldo(p(1, 600, "2026-01-10"), 400, oggi).stato).toBe("attivo"); // 3 h 20 su 10
  });

  it("sotto zero non blocca: le ore in più sono da fatturare", () => {
    expect(saldo(p(1, 600, "2026-01-10"), 810, oggi)).toEqual({ usati: 810, rimasti: -210, inPiu: 210, stato: "finito" });
    expect(saldo(p(1, 600, "2026-01-10"), 600, oggi)).toMatchObject({ rimasti: 0, inPiu: 0, stato: "finito" });
  });

  it("scaduto se la scadenza è passata e restano ore; chiuso vince su tutto", () => {
    expect(saldo(p(1, 600, "2025-01-10", { scadenza: "2026-12-12" }), 60, oggi).stato).toBe("scaduto");
    expect(saldo(p(1, 600, "2025-01-10", { scadenza: "2026-12-13" }), 60, oggi).stato).toBe("attivo");
    expect(saldo(p(1, 600, "2025-01-10", { scadenza: "2026-01-01" }), 700, oggi).stato).toBe("finito");
    expect(saldo(p(1, 600, "2025-01-10", { chiuso: "2026-12-01" }), 700, oggi).stato).toBe("chiuso");
  });
});

describe("più pacchetti", () => {
  const oggi = "2026-12-13";

  it("scala dal più vecchio che ha ancora ore", () => {
    const vecchio = p(1, 600, "2026-01-10");
    const nuovo = p(2, 1200, "2026-11-02");
    const usati = new Map([
      [1, 540],
      [2, 0],
    ]);
    expect(pacchettoPredefinito([nuovo, vecchio], (x) => usati.get(x.id)!, oggi)?.id).toBe(1);
    usati.set(1, 600);
    expect(pacchettoPredefinito([nuovo, vecchio], (x) => usati.get(x.id)!, oggi)?.id).toBe(2);
  });

  it("salta gli scaduti e i chiusi; se nessuno ha ore, l'ultimo comprato", () => {
    const scaduto = p(1, 600, "2025-01-10", { scadenza: "2025-12-31" });
    const chiuso = p(2, 600, "2025-06-10", { chiuso: "2026-01-01" });
    const finito = p(3, 600, "2026-02-10");
    const usati = new Map([
      [1, 0],
      [2, 0],
      [3, 700],
    ]);
    expect(pacchettoPredefinito([scaduto, chiuso, finito], (x) => usati.get(x.id)!, oggi)?.id).toBe(3);
    expect(pacchettoPredefinito([chiuso], () => 0, oggi)).toBeNull();
    expect(pacchettoPredefinito([], () => 0, oggi)).toBeNull();
  });

  it("in Panoramica: quasi finiti, finiti e scaduti, non quelli già rivenduti", () => {
    const voce = (id: number, clienteId: number, acquistato: string, minuti: number, usati: number, altro: Partial<PacchettoBase> = {}) => {
      const base = { ...p(id, minuti, acquistato, altro), clienteId };
      return { ...base, saldo: saldo(base, usati, oggi) };
    };
    const elenco = [
      voce(1, 10, "2026-01-01", 600, 600), // finito, ma il cliente ne ha uno nuovo: non conta
      voce(2, 10, "2026-11-01", 1200, 100), // il nuovo, attivo
      voce(3, 20, "2026-01-01", 600, 720), // finito con 2 h in più: da fatturare anche se ce n'è uno nuovo
      voce(4, 20, "2026-12-01", 1200, 0),
      voce(5, 30, "2026-05-01", 1200, 1100), // in esaurimento
      voce(6, 40, "2025-01-01", 600, 60, { scadenza: "2025-12-31" }), // scaduto
      voce(7, 50, "2025-01-01", 600, 900, { chiuso: "2026-02-01" }), // chiuso: fuori
    ];
    expect(daRivendere(elenco).map((x) => x.id)).toEqual([3, 5, 6]);
  });
});

describe("pacchetti nelle righe delle fatture", () => {
  it("trova le righe che vendono ore", () => {
    expect(pacchettoDallaRiga("Pacchetto di 15 ore di assistenza al sito")).toEqual({
      minuti: 900,
      allAnno: false,
      scadenza: null,
    });
    expect(pacchettoDallaRiga("Pacchetto assistenza\npacchetto: 10 ore")).toMatchObject({ minuti: 600 });
    expect(pacchettoDallaRiga("Monte ore 12,5 h assistenza")).toMatchObject({ minuti: 750 });
    expect(
      pacchettoDallaRiga(
        "Hosting e manutenzione del sito\npacchetto di 12 ore / anno, dal 01/02/2026 al 31/01/2028",
      ),
    ).toEqual({ minuti: 720, allAnno: true, scadenza: "2028-01-31" });
  });

  it("non scambia per pacchetti le altre righe", () => {
    expect(pacchettoDallaRiga("Canone annuale posta e domini\npacchetto domini")).toBeNull();
    expect(pacchettoDallaRiga("Intervento di assistenza 3 ore")).toBeNull();
    expect(pacchettoDallaRiga("Hosting annuale esempio.it")).toBeNull();
    expect(pacchettoDallaRiga("Pacchetto ore")).toBeNull();
  });
});

describe("periodi della pagina Ore", () => {
  it("prende il mese, il mese scorso (anche a gennaio) e gli ultimi 3 mesi", () => {
    expect(nelPeriodo("2026-12-01", "mese", "2026-12-13")).toBe(true);
    expect(nelPeriodo("2026-11-30", "mese", "2026-12-13")).toBe(false);
    expect(nelPeriodo("2025-12-31", "scorso", "2026-01-05")).toBe(true);
    expect(nelPeriodo("2026-01-02", "scorso", "2026-01-05")).toBe(false);
    expect(nelPeriodo("2026-09-14", "3mesi", "2026-12-13")).toBe(true);
    expect(nelPeriodo("2026-09-13", "3mesi", "2026-12-13")).toBe(false);
    expect(nelPeriodo("2026-01-01", "anno", "2026-12-13")).toBe(true);
    expect(nelPeriodo("2019-05-05", "", "2026-12-13")).toBe(true);
  });
});
