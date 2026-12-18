import { describe, expect, it } from "vitest";

import { annuo, euro, importoECiclo, importoPerCampo, inCentesimi, leggiImporto, spazio, totaliAnnui } from "@/lib/importi";
import { leggiIpSito } from "@/lib/sito";

describe("importi", () => {
  it("riporta all'anno ogni ciclo", () => {
    expect(annuo(1000, "mensile")).toBe(12000);
    expect(annuo(3000, "trimestrale")).toBe(12000);
    expect(annuo(6000, "semestrale")).toBe(12000);
    expect(annuo(12000, "annuale")).toBe(12000);
    expect(annuo(24000, "biennale")).toBe(12000);
    expect(annuo(1000, "triennale")).toBe(333);
    expect(annuo(50000, "una_tantum")).toBe(0);
    expect(annuo(null, "annuale")).toBe(0);
    expect(annuo(1000, null)).toBe(0);
  });

  it("somma ricavi, costi e margine", () => {
    const totali = totaliAnnui([
      { prezzoCentesimi: 12000, prezzoCiclo: "annuale", costoCentesimi: 1500, costoCiclo: "annuale" },
      { prezzoCentesimi: 2500, prezzoCiclo: "mensile", costoCentesimi: null, costoCiclo: null },
      // Un server: solo costo.
      { costoCentesimi: 4000, costoCiclo: "mensile" },
    ]);
    expect(totali).toEqual({ ricavi: 42000, costi: 49500, margine: -7500 });
  });

  it("converte gli euro dell'API senza errori di arrotondamento", () => {
    expect(inCentesimi(0.1 + 0.2)).toBe(30);
    expect(inCentesimi(19.99)).toBe(1999);
    expect(inCentesimi(null)).toBe(0);
  });

  it("legge gli importi scritti a mano", () => {
    expect(leggiImporto("12,50")).toBe(1250);
    expect(leggiImporto("1.200")).toBe(120000);
    expect(leggiImporto("1.200,00")).toBe(120000);
    expect(leggiImporto("€ 9.90")).toBe(990);
    expect(leggiImporto("")).toBeNull();
    expect(leggiImporto("dodici")).toBeNaN();
    expect(importoPerCampo(1250)).toBe("12,50");
    expect(importoPerCampo(null)).toBe("");
  });

  it("scrive gli importi in italiano", () => {
    expect(euro(123450)).toMatch(/^1\.234,50\s€$/);
    expect(euro(null)).toBe("—");
    expect(spazio(850)).toBe("850 MB");
    expect(spazio(12_700)).toBe("12,4 GB");
  });
});

describe("record A", () => {
  it("separa l'indirizzo dalla nota fra parentesi", () => {
    expect(leggiIpSito("203.0.113.10 (server web-01)")).toEqual({ ip: "203.0.113.10", dove: "server web-01" });
    expect(leggiIpSito("198.51.100.24")).toEqual({ ip: "198.51.100.24", dove: null });
    expect(leggiIpSito(null)).toEqual({ ip: null, dove: null });
  });
});

describe("importo e ciclo scritti nella riga", () => {
  it("legge 150, 150,00 e 1.500,50", () => {
    expect(importoECiclo("150", "annuale")).toEqual({ centesimi: 15000, ciclo: "annuale" });
    expect(importoECiclo("150,00", "mensile")).toEqual({ centesimi: 15000, ciclo: "mensile" });
    expect(importoECiclo("1.500,50", "trimestrale")).toEqual({ centesimi: 150050, ciclo: "trimestrale" });
    expect(importoECiclo(" 1.500 € ", "")).toEqual({ centesimi: 150000, ciclo: "annuale" });
    expect(importoECiclo("9.90", null)).toEqual({ centesimi: 990, ciclo: "annuale" });
  });

  it("senza importo il ciclo si toglie", () => {
    expect(importoECiclo("", "mensile")).toEqual({ centesimi: null, ciclo: null });
    expect(importoECiclo("   ", null)).toEqual({ centesimi: null, ciclo: null });
  });

  it("rifiuta quello che non si capisce", () => {
    expect(importoECiclo("centocinquanta", "annuale")).toHaveProperty("errore");
    expect(importoECiclo("-20", "annuale")).toHaveProperty("errore");
    expect(importoECiclo("1,2,3", "annuale")).toHaveProperty("errore");
    expect(importoECiclo("150", "settimanale")).toHaveProperty("errore");
  });
});
