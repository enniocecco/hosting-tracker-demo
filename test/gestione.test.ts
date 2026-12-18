import { describe, expect, it } from "vitest";

import {
  clienteSimile,
  controlli,
  fatturoAllAnno,
  prossimaInParole,
  proposte,
  sitoDi,
  statoFattura,
  type Contesto,
  type VoceControllo,
} from "@/lib/gestione";

const OGGI = "2026-12-12";

function voce(parziale: Partial<VoceControllo> = {}): VoceControllo {
  return {
    stato: "attivo",
    tipo: "hosting",
    clienteId: 1,
    gestione: "io",
    pagaFornitore: "io",
    fatturazione: "si",
    prezzoCentesimi: 12000,
    prezzoCiclo: "annuale",
    prossimaFattura: "2027-03-01",
    ultimaFattura: "2026-03-01",
    compresoInId: null,
    ...parziale,
  };
}

const contesto = (parziale: Partial<Contesto> = {}): Contesto => ({
  tipo: "hosting",
  haFatture: false,
  serverMio: false,
  serverDelCliente: false,
  fornitoreMioAccount: null,
  ...parziale,
});

const vuoto = { gestione: null, account: null, pagaFornitore: null, fatturazione: null };

describe("statoFattura", () => {
  it("dice se la prossima fattura è da fare, vicina o più avanti", () => {
    expect(statoFattura(voce({ prossimaFattura: "2026-12-01" }), OGGI)).toBe("da_fatturare");
    expect(statoFattura(voce({ prossimaFattura: OGGI }), OGGI)).toBe("da_fatturare");
    expect(statoFattura(voce({ prossimaFattura: "2027-01-10" }), OGGI)).toBe("presto");
    expect(statoFattura(voce({ prossimaFattura: "2027-03-01" }), OGGI)).toBe("ok");
  });

  it("fermo se non si fattura da due cicli: va controllato, non fatturato", () => {
    // Annuale, ultima fattura nel 2023: due anni senza fatture.
    expect(statoFattura(voce({ prossimaFattura: "2024-05-10", ultimaFattura: "2023-05-10" }), OGGI)).toBe("fermo");
    // Mensile: bastano due mesi.
    expect(
      statoFattura(voce({ prezzoCiclo: "mensile", prossimaFattura: "2026-10-01", ultimaFattura: "2026-09-01" }), OGGI),
    ).toBe("fermo");
  });

  it("niente se non lo fatturo, è compreso, è disdetto o manca la data", () => {
    expect(statoFattura(voce({ fatturazione: "no" }), OGGI)).toBeNull();
    expect(statoFattura(voce({ fatturazione: "compreso" }), OGGI)).toBeNull();
    expect(statoFattura(voce({ fatturazione: null }), OGGI)).toBeNull();
    expect(statoFattura(voce({ stato: "disdetto", prossimaFattura: "2020-01-01" }), OGGI)).toBeNull();
    expect(statoFattura(voce({ prossimaFattura: null }), OGGI)).toBeNull();
  });

  it("in parole", () => {
    expect(prossimaInParole(voce({ prossimaFattura: "2026-12-01" }), OGGI)).toBe("da fatturare dal 01/12/2026");
    expect(prossimaInParole(voce({ prossimaFattura: "2024-05-10", ultimaFattura: "2023-05-10" }), OGGI)).toBe(
      "non fatturato dal 2023",
    );
    expect(prossimaInParole(voce(), OGGI)).toBe("01/03/2027");
  });
});

describe("fatturoAllAnno", () => {
  it("somma all'anno solo quello che fatturo davvero", () => {
    const totale = fatturoAllAnno([
      { stato: "attivo", fatturazione: "si", prezzoCentesimi: 1000, prezzoCiclo: "mensile" },
      { stato: "attivo", fatturazione: null, prezzoCentesimi: 5000, prezzoCiclo: "annuale" },
      { stato: "attivo", fatturazione: "compreso", prezzoCentesimi: 900, prezzoCiclo: "annuale" },
      { stato: "attivo", fatturazione: "no", prezzoCentesimi: 900, prezzoCiclo: "annuale" },
      { stato: "disdetto", fatturazione: "si", prezzoCentesimi: 900, prezzoCiclo: "annuale" },
      { stato: "attivo", fatturazione: "si", prezzoCentesimi: 900, prezzoCiclo: "annuale", clienteInterno: true },
    ]);
    expect(totale).toBe(12000 + 5000);
  });
});

describe("controlli", () => {
  it("niente da controllare quando è tutto scelto", () => {
    expect(controlli(voce(), OGGI)).toEqual([]);
    expect(controlli(voce({ stato: "disdetto", clienteId: null }), OGGI)).toEqual([]);
  });

  it("elenca quello che manca, dal più importante", () => {
    expect(controlli(voce({ clienteId: null, gestione: null, fatturazione: null }), OGGI)).toEqual([
      "Senza cliente",
      "Chi lo gestisce?",
      "Lo fatturo?",
    ]);
    expect(controlli(voce({ prezzoCentesimi: null, prossimaFattura: null }), OGGI)).toEqual([
      "Quanto lo fatturo?",
      "Quando lo fatturo?",
    ]);
    expect(controlli(voce({ prossimaFattura: "2024-05-10", ultimaFattura: "2023-05-10" }), OGGI)).toEqual([
      "Non fatturato dal 2023",
    ]);
    expect(controlli(voce({ fatturazione: "compreso" }), OGGI)).toEqual(["Compreso in cosa?"]);
    expect(controlli(voce({ tipo: "dominio", pagaFornitore: null }), OGGI)).toEqual(["Chi paga il rinnovo?"]);
  });
});

describe("proposte della coda", () => {
  it("un sito sul server dell'utente: tutto suo, ed è certo", () => {
    const p = proposte(vuoto, contesto({ serverMio: true }));
    expect(p.gestione).toEqual({ valore: "io", daDove: "server tuo", ipotesi: false });
    expect(p.account.valore).toBe("io");
    expect(p.pagaFornitore.valore).toBe("io");
    expect(p.fatturazione.valore).toBeNull();
  });

  it("con le fatture: lo fatturo e lo gestisco io", () => {
    const p = proposte(vuoto, contesto({ haFatture: true }));
    expect(p.fatturazione).toEqual({ valore: "si", daDove: "dalle fatture", ipotesi: false });
    expect(p.gestione).toEqual({ valore: "io", daDove: "lo fatturi tu", ipotesi: false });
  });

  it("un dominio fatturato da un registrar dove l'utente ha un account: proposte da confermare", () => {
    const p = proposte(vuoto, contesto({ tipo: "dominio", haFatture: true, fornitoreMioAccount: "Esempio Reg" }));
    expect(p.account).toEqual({ valore: "io", daDove: "proposta: hai un account Esempio Reg", ipotesi: true });
    expect(p.pagaFornitore).toEqual({ valore: "io", daDove: "proposta: lo fatturi tu", ipotesi: true });
  });

  it("sul server del cliente: account e pagamento del cliente", () => {
    const p = proposte(vuoto, contesto({ serverDelCliente: true }));
    expect(p.account.valore).toBe("cliente");
    expect(p.pagaFornitore.valore).toBe("cliente");
    expect(p.gestione.ipotesi).toBe(true);
  });

  it("quello che l'utente ha già scelto vince sulle proposte", () => {
    const p = proposte({ ...vuoto, gestione: "altri" }, contesto({ serverMio: true }));
    expect(p.gestione).toEqual({ valore: "altri", daDove: null, ipotesi: false });
  });

  it("niente proposte senza indizi", () => {
    const p = proposte(vuoto, contesto());
    expect(p.gestione.valore).toBeNull();
    expect(p.account.valore).toBeNull();
  });
});

describe("sito e cliente simile", () => {
  it("il sito è il dominio principale nel nome", () => {
    expect(sitoDi("Hosting www.forno-aurora.it")).toBe("forno-aurora.it");
    expect(sitoDi("archivio.forno-aurora.it")).toBe("forno-aurora.it");
    expect(sitoDi("Manutenzione ordinaria")).toBeNull();
  });

  it("propone il cliente dal nome simile al dominio, solo se è uno", () => {
    const clienti = [
      { id: 1, nome: "Hotel Belvedere al Lago S.r.l." },
      { id: 2, nome: "Forno Aurora snc" },
      { id: 3, nome: "Ottica Sole" },
    ];
    expect(clienteSimile("hotelbelvedereallago.it", clienti)?.id).toBe(1);
    expect(clienteSimile("fornoaurora.com", clienti)?.id).toBe(2);
    expect(clienteSimile("libreriadelponte.it", clienti)).toBeNull();
    // Due clienti possibili: nessuna proposta.
    expect(clienteSimile("hotelbelvedereallago.it", [...clienti, { id: 4, nome: "Hotel Belvedere al Lago Spa" }])).toBeNull();
  });
});
