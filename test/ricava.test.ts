import { describe, expect, it } from "vitest";

import {
  cicloDaDate,
  classificaRiga,
  dominiNellaRiga,
  impronta,
  ricavaServizi,
  type FatturaDaRicavare,
} from "@/lib/fic/ricava";

describe("classificazione delle righe", () => {
  it("riconosce il tipo di servizio", () => {
    expect(classificaRiga("Rinnovo hosting annuale esempio.it")?.tipo).toBe("hosting");
    expect(classificaRiga("Registrazione dominio negozio-prova.com")?.tipo).toBe("dominio");
    expect(classificaRiga("Casella PEC 1 GB")?.tipo).toBe("email");
    expect(classificaRiga("Certificato SSL wildcard")?.tipo).toBe("ssl");
    expect(classificaRiga("Canone manutenzione sito mensile")?.tipo).toBe("manutenzione");
    expect(classificaRiga("Rinnovo prova.it")?.tipo).toBe("dominio");
  });

  it("una riga con più servizi prende il più specifico e ricorda gli altri", () => {
    const c = classificaRiga("Hosting e dominio esempio.it, 5 caselle email");
    expect(c?.tipo).toBe("hosting");
    expect(c?.altri).toEqual(["email", "dominio"]);
  });

  it("riconosce i casi a metà", () => {
    expect(classificaRiga("Altri domini: prova-uno.it, prova-uno.com")?.tipo).toBe("dominio");
    expect(classificaRiga("Hosting e manutenzione ordinaria, 12 ore / anno comprese")?.tipo).toBe("hosting");
    expect(classificaRiga("Servizio mensile di reportistica, marzo 2026")?.tipo).toBe("altro");
    expect(classificaRiga("Acconto per progetto web prova.it")).toBeNull();
    expect(classificaRiga("Bollo in fattura")).toBeNull();
    expect(classificaRiga("Pacchetto di 15 ore di assistenza")).toBeNull();
  });

  it("scarta i lavori fatti una volta", () => {
    expect(classificaRiga("Realizzazione sito web")).toBeNull();
    expect(classificaRiga("Configurazione caselle email")).toBeNull();
    expect(classificaRiga("Consulenza SEO")).toBeNull();
    expect(classificaRiga("Stampa biglietti da visita")).toBeNull();
  });

  it("trova i domini, anche negli indirizzi email, senza scambiare le sigle", () => {
    expect(dominiNellaRiga("Hosting www.Esempio.it e mail info@altro-sito.com")).toEqual([
      "esempio.it",
      "altro-sito.com",
    ]);
    expect(dominiNellaRiga("Assistenza Rossi S.r.l. su WordPress 6.4")).toEqual([]);
  });

  it("l'impronta non cambia da un anno all'altro", () => {
    expect(impronta("Manutenzione sito periodo dal 01/01/2025 al 31/12/2025")).toBe(
      impronta("Manutenzione sito periodo dal 01/01/2026 al 31/12/2026"),
    );
  });

  it("ricava il ciclo dalla distanza fra le fatture", () => {
    expect(cicloDaDate(["2024-03-01", "2025-03-04", "2026-02-27"])).toBe("annuale");
    expect(cicloDaDate(["2026-01-05", "2026-02-05", "2026-03-06", "2026-04-04"])).toBe("mensile");
    expect(cicloDaDate(["2025-01-10", "2025-07-12"])).toBe("semestrale");
    expect(cicloDaDate(["2025-01-10"])).toBeNull();
  });
});

describe("servizi ricavati dalle fatture", () => {
  const fatture: FatturaDaRicavare[] = [
    {
      data: "2024-11-20",
      clienteId: 1,
      ficClienteId: "100",
      righe: [
        { id: 1, descrizione: "Rinnovo hosting e dominio esempio.it", importoNettoCentesimi: 15000 },
        { id: 2, descrizione: "Realizzazione nuova home page", importoNettoCentesimi: 80000 },
      ],
    },
    {
      data: "2025-11-18",
      clienteId: 1,
      ficClienteId: "100",
      righe: [{ id: 3, descrizione: "Rinnovo hosting e dominio esempio.it", importoNettoCentesimi: 18000 }],
    },
    {
      data: "2026-06-01",
      clienteId: 2,
      ficClienteId: "200",
      righe: [{ id: 4, descrizione: "Assistenza tecnica", importoNettoCentesimi: 5000 }],
    },
    {
      data: "2022-02-01",
      clienteId: 2,
      ficClienteId: "200",
      righe: [{ id: 5, descrizione: "Dominio vecchio-sito.it", importoNettoCentesimi: 2000 }],
    },
  ];

  it("unisce le righe dello stesso servizio e prende l'ultimo prezzo", () => {
    const ricavati = ricavaServizi(fatture, "2026-12-12");
    const hosting = ricavati.find((s) => s.nome === "esempio.it");
    expect(hosting).toMatchObject({
      chiave: "fattura:100:hosting:esempio.it",
      tipo: "hosting",
      clienteId: 1,
      prezzoCentesimi: 18000,
      prezzoCiclo: "annuale",
      primaFattura: "2024-11-20",
      ultimaFattura: "2025-11-18",
      prossimoRinnovo: "2026-11-18",
      stato: "attivo",
      righe: [1, 3],
    });
    expect(hosting?.note).toContain("dominio");
  });

  it("l'assistenza fatturata una volta sola non è un servizio", () => {
    const ricavati = ricavaServizi(fatture, "2026-12-12");
    expect(ricavati.some((s) => s.tipo === "manutenzione")).toBe(false);
    expect(ricavati.some((s) => s.righe.includes(2))).toBe(false);
  });

  it("un servizio non più fatturato da tempo diventa disdetto", () => {
    const vecchio = ricavaServizi(fatture, "2026-12-12").find((s) => s.nome === "vecchio-sito.it");
    expect(vecchio?.stato).toBe("disdetto");
    expect(vecchio?.prossimoRinnovo).toBe("2023-02-01");
  });

  it("non ricrea i servizi eliminati", () => {
    const ricavati = ricavaServizi(fatture, "2026-12-12", new Set(["fattura:100:hosting:esempio.it"]));
    expect(ricavati.some((s) => s.nome === "esempio.it")).toBe(false);
  });
});
