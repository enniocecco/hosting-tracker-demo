import { describe, expect, it } from "vitest";

import { aggiungiCiclo, aggiungiMesi, dataValida, distanza, giorniTra, oggiIso } from "@/lib/date";
import { fascia, perFascia, prossimaScadenza, statoEffettivo, type VoceScadenza } from "@/lib/scadenze";

const OGGI = "2026-12-12";

function voce(parziale: Partial<VoceScadenza>): VoceScadenza {
  return {
    stato: "attivo",
    prossimoRinnovo: null,
    rinnovoAutomatico: false,
    costoCiclo: "annuale",
    ...parziale,
  };
}

describe("date", () => {
  it("aggiunge mesi tenendo la fine del mese", () => {
    expect(aggiungiMesi("2026-01-31", 1)).toBe("2026-02-28");
    expect(aggiungiMesi("2028-01-31", 1)).toBe("2028-02-29");
    expect(aggiungiMesi("2026-11-15", 3)).toBe("2027-02-15");
    expect(aggiungiCiclo("2026-03-10", "annuale")).toBe("2027-03-10");
    expect(aggiungiCiclo("2026-03-10", "una_tantum")).toBe("2026-03-10");
  });

  it("conta i giorni senza farsi spostare dall'ora legale", () => {
    expect(giorniTra("2026-03-28", "2026-03-30")).toBe(2);
    expect(giorniTra("2026-12-12", "2026-11-12")).toBe(-30);
  });

  it("dice quanto manca in giorni, poi in mesi e in anni", () => {
    expect(distanza(OGGI, OGGI)).toBe("oggi");
    expect(distanza(OGGI, "2026-12-13")).toBe("domani");
    expect(distanza(OGGI, "2027-01-26")).toBe("fra 45 giorni");
    expect(distanza(OGGI, "2027-06-30")).toBe("fra 7 mesi");
    expect(distanza(OGGI, "2026-09-17")).toBe("3 mesi fa");
    expect(distanza(OGGI, "2023-03-28")).toBe("3 anni fa");
  });

  it("riconosce le date valide", () => {
    expect(dataValida("2026-02-29")).toBe(false);
    expect(dataValida("2028-02-29")).toBe(true);
    expect(dataValida("12/12/2026")).toBe(false);
  });

  it("usa il giorno di Roma", () => {
    // Le 23:30 UTC del 31 dicembre a Roma sono già il primo gennaio.
    expect(oggiIso(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});

describe("scadenze", () => {
  it("senza rinnovo automatico una data passata è scaduta", () => {
    const v = voce({ prossimoRinnovo: "2026-12-01" });
    expect(prossimaScadenza(v, OGGI)).toBe("2026-12-01");
    expect(statoEffettivo(v, OGGI)).toBe("scaduto");
    expect(fascia(v, OGGI)).toBe("scaduti");
  });

  it("con il rinnovo automatico la data passata va avanti di un ciclo alla volta", () => {
    const annuale = voce({ prossimoRinnovo: "2024-03-01", rinnovoAutomatico: true });
    expect(prossimaScadenza(annuale, OGGI)).toBe("2027-03-01");
    expect(statoEffettivo(annuale, OGGI)).toBe("attivo");

    const mensile = voce({ prossimoRinnovo: "2026-01-20", rinnovoAutomatico: true, costoCiclo: "mensile" });
    expect(prossimaScadenza(mensile, OGGI)).toBe("2026-12-20");
    expect(statoEffettivo(mensile, OGGI)).toBe("da_rinnovare");
  });

  it("senza un ciclo scritto, chi si rinnova da solo lo fa ogni anno", () => {
    const senzaCiclo = voce({ prossimoRinnovo: "2025-05-10", rinnovoAutomatico: true, costoCiclo: null, prezzoCiclo: null });
    expect(prossimaScadenza(senzaCiclo, OGGI)).toBe("2027-05-10");
    expect(statoEffettivo(senzaCiclo, OGGI)).toBe("attivo");
    // Senza rinnovo automatico la data passata resta: è scaduto.
    const fermo = voce({ prossimoRinnovo: "2025-05-10", costoCiclo: null });
    expect(statoEffettivo(fermo, OGGI)).toBe("scaduto");
  });

  it("entro 30 giorni è da rinnovare, oggi compreso", () => {
    expect(statoEffettivo(voce({ prossimoRinnovo: OGGI }), OGGI)).toBe("da_rinnovare");
    expect(statoEffettivo(voce({ prossimoRinnovo: "2027-01-11" }), OGGI)).toBe("da_rinnovare");
    expect(statoEffettivo(voce({ prossimoRinnovo: "2027-01-12" }), OGGI)).toBe("attivo");
  });

  it("disdetto resta disdetto, e senza data vale lo stato scritto", () => {
    expect(statoEffettivo(voce({ stato: "disdetto", prossimoRinnovo: "2026-01-01" }), OGGI)).toBe("disdetto");
    expect(statoEffettivo(voce({ stato: "scaduto" }), OGGI)).toBe("scaduto");
    expect(fascia(voce({ stato: "scaduto" }), OGGI)).toBe("scaduti");
    expect(fascia(voce({}), OGGI)).toBe("senza_data");
  });

  it("una data futura corregge uno «scaduto» scritto a mano", () => {
    expect(statoEffettivo(voce({ stato: "scaduto", prossimoRinnovo: "2027-06-01" }), OGGI)).toBe("attivo");
  });

  it("divide in fasce da 30, 60 e 90 giorni, in ordine di scadenza", () => {
    const voci = [
      voce({ prossimoRinnovo: "2027-02-20" }),
      voce({ prossimoRinnovo: "2026-12-20" }),
      voce({ prossimoRinnovo: "2027-01-30" }),
      voce({ prossimoRinnovo: "2026-12-15" }),
      voce({ prossimoRinnovo: "2027-08-01" }),
    ];
    const gruppi = perFascia(voci, OGGI);
    expect(gruppi["30"].map((g) => g.scadenza)).toEqual(["2026-12-15", "2026-12-20"]);
    expect(gruppi["60"].map((g) => g.scadenza)).toEqual(["2027-01-30"]);
    expect(gruppi["90"].map((g) => g.scadenza)).toEqual(["2027-02-20"]);
    expect(gruppi.oltre).toHaveLength(1);
  });
});
