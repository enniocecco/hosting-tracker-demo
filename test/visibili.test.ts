import { describe, expect, it } from "vitest";

import { daFatturareOra, prossimaFatturaDi, type ServizioInElenco } from "@/db/dati";
import type { TipoServizio } from "@/db/schema";
import { costoAllAnno, costoDaInserire, fatturoAllAnno, statoFattura } from "@/lib/gestione";
import { campiVisibili, soloCampiVisibili, type ScelteServizio } from "@/lib/visibili";

const OGGI = "2026-12-13";

const scelte = (parziale: Partial<ScelteServizio> = {}): ScelteServizio => ({
  tipo: "hosting",
  gestione: null,
  intestatario: null,
  account: null,
  pagaFornitore: null,
  fatturazione: null,
  ...parziale,
});

/** Un servizio inventato, con tutti i campi pieni. */
function servizio(parziale: Partial<ServizioInElenco> = {}): ServizioInElenco {
  const base = {
    id: 1,
    clienteId: 7,
    tipo: "hosting",
    nome: "esempio-prova.it",
    fornitoreId: 3,
    serverId: 2,
    voce1Password: null,
    registrarId: null,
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
    gestione: "io",
    gestoreNome: "Studio Prova",
    intestatario: "cliente",
    intestatarioNome: "Mario Prova",
    account: "io",
    accountNome: "Agenzia Prova",
    pagaFornitore: "io",
    fatturazione: "si",
    compresoInId: 9,
    prossimaFattura: "2026-12-01",
    costoCentesimi: 1290,
    costoCiclo: "mensile",
    prezzoCentesimi: 24000,
    prezzoCiclo: "annuale",
    dataInizio: "2020-05-01",
    prossimoRinnovo: "2027-05-01",
    stato: "attivo",
    rinnovoAutomatico: true,
    fonte: "manuale",
    daVerificare: false,
    verificato: null,
    note: null,
    chiaveImport: null,
    creato: new Date("2020-05-01T10:00:00Z"),
    aggiornato: new Date("2026-11-01T10:00:00Z"),
    nomeCliente: "Cliente Prova",
    clienteInterno: false,
    nomeFornitore: "Fornitore Prova",
    nomeServer: "vps-prova",
    nomeRegistrar: null,
    fornitoreMioAccount: null,
    serverClienteId: null,
    nomeCompresoIn: "esempio-prova.it",
    tipoCompresoIn: "hosting",
    ultimaFattura: "2025-12-01",
    scadenza: "2027-05-01",
    statoVero: "attivo",
    fattura: null,
    ...parziale,
  } satisfies ServizioInElenco;
  // Come tuttiIServizi: prima via i campi nascosti, poi lo stato della fattura.
  const s = soloCampiVisibili(base);
  return { ...s, fattura: statoFattura(s, OGGI) };
}

describe("Lo fatturo", () => {
  it("No: spariscono quanto, ogni quanto, prossima fattura, ultima fattura, fatture collegate e «compreso in»", () => {
    expect(campiVisibili(scelte({ fatturazione: "no" }))).toMatchObject({
      prezzo: false,
      prossimaFattura: false,
      fatture: false,
      compresoIn: false,
    });
  });

  it("Sì: si vede tutto, tranne «compreso in»", () => {
    expect(campiVisibili(scelte({ fatturazione: "si" }))).toMatchObject({
      prezzo: true,
      prossimaFattura: true,
      fatture: true,
      compresoIn: false,
    });
  });

  it("Compreso in un altro: «compreso in» al posto di prezzo e prossima fattura; le fatture collegate restano", () => {
    expect(campiVisibili(scelte({ fatturazione: "compreso" }))).toMatchObject({
      prezzo: false,
      prossimaFattura: false,
      fatture: true,
      compresoIn: true,
    });
  });

  it("da verificare: non sparisce niente", () => {
    expect(campiVisibili(scelte())).toMatchObject({ prezzo: true, prossimaFattura: true, fatture: true });
  });
});

describe("Chi paga il fornitore", () => {
  it("il cliente, o nessuno: sparisce il costo per me", () => {
    expect(campiVisibili(scelte({ pagaFornitore: "cliente" })).costo).toBe(false);
    expect(campiVisibili(scelte({ pagaFornitore: "nessuno" })).costo).toBe(false);
  });

  it("io, o da verificare: il costo resta", () => {
    expect(campiVisibili(scelte({ pagaFornitore: "io" })).costo).toBe(true);
    expect(campiVisibili(scelte({ pagaFornitore: null })).costo).toBe(true);
  });
});

describe("Chi è, a chi, di chi", () => {
  it("il nome si vede solo con «un altro»", () => {
    expect(campiVisibili(scelte({ gestione: "altri", intestatario: "altri", account: "altri" }))).toMatchObject({
      gestoreNome: true,
      intestatarioNome: true,
      accountNome: true,
    });
    for (const parte of ["io", "cliente", null] as const) {
      expect(campiVisibili(scelte({ gestione: parte, intestatario: parte, account: parte }))).toMatchObject({
        gestoreNome: false,
        intestatarioNome: false,
        accountNome: false,
      });
    }
  });

  it("chi lo gestisce non toglie altri campi: scadenza, accesso e dati tecnici servono lo stesso", () => {
    const mio = campiVisibili(scelte({ gestione: "io" }));
    const delCliente = campiVisibili(scelte({ gestione: "cliente" }));
    expect({ ...delCliente, gestoreNome: false }).toEqual({ ...mio, gestoreNome: false });
  });
});

describe("Tipo", () => {
  const per = (tipo: TipoServizio) => campiVisibili(scelte({ tipo }));

  it("dominio: registrar invece del fornitore, niente server né hosting", () => {
    expect(per("dominio")).toMatchObject({
      registrar: true,
      fornitore: false,
      server: false,
      dominio: true,
      hosting: false,
      email: true,
    });
  });

  it("hosting: fornitore, server e tutte le sezioni", () => {
    expect(per("hosting")).toMatchObject({
      registrar: false,
      fornitore: true,
      server: true,
      dominio: true,
      hosting: true,
      email: true,
    });
  });

  it("DNS e CDN: niente server, niente hosting né email", () => {
    expect(per("dns")).toMatchObject({ server: false, dominio: true, hosting: false, email: false });
  });

  it("email: niente sezione hosting", () => {
    expect(per("email")).toMatchObject({ server: true, hosting: false, email: true });
  });

  it("SSL, backup, manutenzione, licenza: niente sezioni tecniche, il server resta", () => {
    for (const tipo of ["ssl", "backup", "manutenzione", "licenza"] as const) {
      expect(per(tipo), tipo).toMatchObject({ fornitore: true, server: true, dominio: false, hosting: false, email: false });
    }
  });

  it("altro: nel dubbio si vede tutto", () => {
    expect(per("altro")).toMatchObject({ fornitore: true, server: true, dominio: true, hosting: true, email: true });
  });
});

describe("soloCampiVisibili", () => {
  it("svuota solo i campi nascosti, senza toccare il servizio salvato", () => {
    const salvato = {
      ...scelte({ tipo: "dominio", fatturazione: "no", pagaFornitore: "cliente" }),
      prezzoCentesimi: 1500,
      prezzoCiclo: "annuale",
      prossimaFattura: "2026-01-10",
      ultimaFattura: "2025-01-10",
      costoCentesimi: 900,
      costoCiclo: "annuale",
      serverId: 4,
      nomeServer: "vps-prova",
      utenteServer: "prova",
      nameserver: "ns1.esempio.net",
      registrarId: 5,
      fornitoreId: 5,
      gestoreNome: "Studio Prova",
    };
    const pulito = soloCampiVisibili(salvato);
    expect(pulito).toMatchObject({
      prezzoCentesimi: null,
      prezzoCiclo: null,
      prossimaFattura: null,
      ultimaFattura: null,
      costoCentesimi: null,
      costoCiclo: null,
      serverId: null,
      nomeServer: null,
      utenteServer: null,
      gestoreNome: null,
      // Quello che serve resta.
      nameserver: "ns1.esempio.net",
      registrarId: 5,
      fornitoreId: 5,
    });
    expect(salvato.prezzoCentesimi).toBe(1500);
    expect(salvato.costoCentesimi).toBe(900);
  });

  it("non aggiunge campi che non c'erano", () => {
    const pulito = soloCampiVisibili(scelte({ fatturazione: "no" }));
    expect("prezzoCentesimi" in pulito).toBe(false);
  });
});

describe("conti ed elenchi", () => {
  it("Lo fatturo = No: mai fra le fatture da fare né nei totali, anche con prezzo e data rimasti salvati", () => {
    const no = servizio({ id: 1, fatturazione: "no", prossimaFattura: "2026-12-01" });
    const si = servizio({ id: 2, fatturazione: "si", prossimaFattura: "2026-12-01" });
    expect(no.prezzoCentesimi).toBeNull();
    expect(no.prossimaFattura).toBeNull();
    expect(no.ultimaFattura).toBeNull();
    expect(no.fattura).toBeNull();
    expect(si.fattura).toBe("da_fatturare");

    const ora = daFatturareOra([no, si]);
    expect(ora.elenco.map((s) => s.id)).toEqual([2]);
    expect(ora.centesimi).toBe(24000);
    expect(fatturoAllAnno([no, si])).toBe(24000);
  });

  it("Lo fatturo = No: nemmeno nella prossima fattura del cliente", () => {
    const no = servizio({ id: 1, fatturazione: "no", prossimaFattura: "2027-01-05" });
    const si = servizio({ id: 2, fatturazione: "si", prossimaFattura: "2027-02-01" });
    expect(prossimaFatturaDi([no, si])).toEqual({ data: "2027-02-01", centesimi: 24000, nomi: ["esempio-prova.it"] });
  });

  it("compreso in un altro: il suo prezzo non conta, «compreso in» sì", () => {
    const compreso = servizio({ fatturazione: "compreso" });
    expect(compreso.prezzoCentesimi).toBeNull();
    expect(compreso.compresoInId).toBe(9);
    expect(fatturoAllAnno([compreso])).toBe(0);
    // Con «Sì» il «compreso in» rimasto salvato non vale.
    expect(servizio({ fatturazione: "si" }).compresoInId).toBeNull();
  });

  it("costo pagato dal cliente: fuori dai costi e dai costi da inserire", () => {
    const pagoIo = servizio({ id: 1, pagaFornitore: "io" });
    const cliente = servizio({ id: 2, pagaFornitore: "cliente" });
    const gratis = servizio({ id: 3, pagaFornitore: "nessuno" });
    expect(cliente.costoCentesimi).toBeNull();
    expect(costoAllAnno([pagoIo, cliente, gratis])).toBe(1290 * 12);
    // Anche dai valori salvati: il costo di chi paga il cliente non conta.
    expect(
      costoAllAnno([{ stato: "attivo", pagaFornitore: "cliente", costoCentesimi: 1000, costoCiclo: "annuale" }]),
    ).toBe(0);
    expect(costoDaInserire({ pagaFornitore: "cliente", costoCentesimi: null })).toBe(false);
    expect(costoDaInserire({ pagaFornitore: "nessuno", costoCentesimi: null })).toBe(false);
    expect(costoDaInserire({ pagaFornitore: "io", costoCentesimi: null })).toBe(true);
    expect(costoDaInserire({ pagaFornitore: null, costoCentesimi: null })).toBe(true);
  });

  it("tipi diversi: un dominio non sta su un server, un DNS non ha caselle", () => {
    const dominio = servizio({ tipo: "dominio" });
    expect(dominio.serverId).toBeNull();
    expect(dominio.nomeServer).toBeNull();
    expect(dominio.php).toBeNull();
    expect(dominio.nameserver).toBe("ns1.esempio.net");
    expect(dominio.caselle).toBe(4);
    const dns = servizio({ tipo: "dns" });
    expect(dns.caselle).toBeNull();
    expect(dns.postaPresso).toBeNull();
    expect(dns.mx).toBe("mx.esempio.net");
  });
});
