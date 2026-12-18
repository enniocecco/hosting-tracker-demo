import type { Ciclo, TipoServizio } from "@/db/schema";

import { aggiungiCiclo, aggiungiGiorni, dataBreve, giorniTra } from "../date";

/*
 * Dalle righe delle fatture ai servizi ricorrenti.
 *
 * Ogni riga che parla di dominio, hosting, email, SSL, manutenzione… diventa un
 * servizio del cliente; le righe dello stesso servizio in fatture diverse (stesso
 * cliente, stesso tipo, stesso dominio o stessa descrizione) si mettono insieme.
 * Dallo storico vengono il prezzo (l'ultimo fatturato) e il ciclo (ogni quanto si
 * fattura). Tutto resta «da verificare»: è una proposta, non un dato certo.
 */

export interface RigaDaRicavare {
  id: number;
  descrizione: string;
  importoNettoCentesimi: number;
}

export interface FatturaDaRicavare {
  data: string;
  clienteId: number | null;
  /** Per una chiave che resta uguale anche se il database si ricrea. */
  ficClienteId: string | null;
  righe: RigaDaRicavare[];
}

export interface ServizioRicavato {
  chiave: string;
  clienteId: number;
  tipo: TipoServizio;
  nome: string;
  prezzoCentesimi: number;
  prezzoCiclo: Ciclo;
  primaFattura: string;
  ultimaFattura: string;
  prossimoRinnovo: string;
  /** Disdetto se non si fattura da molto più di un ciclo. */
  stato: "attivo" | "disdetto";
  righe: number[];
  note: string;
}

/** Dal più al meno specifico: una riga «hosting e dominio» è un hosting. */
const TIPI: readonly [TipoServizio, RegExp, "forte" | "debole"][] = [
  ["hosting", /\bhosting\b|spazio (web|disco)|\bvps\b|server (dedicato|virtuale)|\bhousing\b/, "forte"],
  [
    "email",
    /\bpec\b|e-?mail|\bcasell[ae]\b|posta elettronica|mailbox|google workspace|g ?suite|microsoft 365|office 365|exchange/,
    "forte",
  ],
  ["dominio", /\bdominio?\b|\bregistrazione\b.*\.[a-z]{2,}|\bnome a dominio\b/, "forte"],
  ["ssl", /\bssl\b|certificat[oi] (di sicurezza|https|digitale)|\bhttps\b/, "forte"],
  ["backup", /\bbackup\b/, "forte"],
  ["dns", /cloudflare|\bcdn\b|\bdns\b/, "forte"],
  ["licenza", /licenz|abbonamento|\bwpml\b|elementor|\bplugin\b|tema premium|subscription/, "forte"],
  ["manutenzione", /manutenzione|assistenza|aggiornament[oi]|\bsupporto\b/, "debole"],
];

/** Lavori fatti una volta: non sono servizi ricorrenti, a meno che la riga dica il contrario. */
const UNA_VOLTA =
  /realizzazion|sviluppo|progettazion|una tantum|\bsetup\b|grafic|restyling|\blogo\b|consulenz|formazion|fotograf|\bvideo\b|migrazion|trasferiment|installazion|configurazion|\bore\b|\bacconto\b|\bsaldo\b|proforma|preventivo|\bstampa\b|trasferta|\bbollo\b/;
const RICORRENTE = /rinnovo|canone|annual|annu[oa]\b|mensil|abbonamento|trimestr|semestr|ordinaria|\/\s*anno\b/;

const CICLI_TESTO: readonly [Ciclo, RegExp][] = [
  ["mensile", /mensil|al mese|\/mese|\bmese di\b/],
  ["trimestrale", /trimestr/],
  ["semestrale", /semestr/],
  ["biennale", /biennal|\b2 anni\b|\b24 mesi\b/],
  ["triennale", /triennal|\b3 anni\b|\b36 mesi\b/],
  ["annuale", /annual|\banno\b|\b12 mesi\b|\/anno/],
];

const TLD =
  "it|com|net|org|eu|info|biz|shop|store|online|site|io|co|me|tv|wine|ch|de|fr|es|uk|cloud|app|dev|news|blog|art|studio|agency|bio|club|travel|email|world|pro|xyz";
const DOMINIO = new RegExp(
  `(?<![@\\w.-])(?:www\\.)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${TLD}))(?![\\w-]|\\.[a-z])`,
  "g",
);
const DOMINIO_EMAIL = new RegExp(`@((?:[a-z0-9-]+\\.)+(?:${TLD}))\\b`, "g");

function normalizza(testo: string): string {
  return testo
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** I domini nominati nella riga, senza `www.`, in ordine e senza ripetizioni. */
export function dominiNellaRiga(descrizione: string): string[] {
  const testo = normalizza(descrizione);
  const trovati = [
    ...[...testo.matchAll(DOMINIO)].map((m) => m[1]),
    ...[...testo.matchAll(DOMINIO_EMAIL)].map((m) => m[1]),
  ];
  return [...new Set(trovati)];
}

export interface Classificazione {
  tipo: TipoServizio;
  forza: "forte" | "debole";
  altri: TipoServizio[];
  domini: string[];
  cicloTesto: Ciclo | null;
}

/** Che servizio descrive una riga; `null` se non è un servizio ricorrente. */
export function classificaRiga(descrizione: string): Classificazione | null {
  const testo = normalizza(descrizione);
  const domini = dominiNellaRiga(descrizione);
  const trovati = TIPI.filter(([, regola]) => regola.test(testo));
  const ricorrente = RICORRENTE.test(testo);

  if (UNA_VOLTA.test(testo) && !ricorrente) return null;

  let tipo: TipoServizio;
  let forza: "forte" | "debole";
  if (trovati.length > 0) {
    [tipo, , forza] = trovati[0];
  } else if (ricorrente && domini.length > 0) {
    // «Rinnovo esempio.it»: si rinnova il dominio, il resto lo dirà l'utente.
    tipo = "dominio";
    forza = "forte";
  } else if (ricorrente) {
    // Un canone o un servizio mensile che non è fra i tipi noti.
    tipo = "altro";
    forza = "forte";
  } else {
    return null;
  }

  const cicloTesto = CICLI_TESTO.find(([, regola]) => regola.test(testo))?.[0] ?? null;
  return {
    tipo,
    forza,
    altri: trovati.slice(1).map(([t]) => t),
    domini,
    cicloTesto,
  };
}

const PAROLE_VUOTE = new Set([
  "rinnovo",
  "canone",
  "servizio",
  "servizi",
  "annuale",
  "annuo",
  "mensile",
  "periodo",
  "dal",
  "al",
  "del",
  "della",
  "per",
  "di",
  "e",
  "il",
  "la",
  "lo",
  "le",
  "anno",
  "mese",
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
]);

/** La descrizione senza date, numeri e parole di contorno: uguale da un anno all'altro. */
export function impronta(descrizione: string): string {
  return normalizza(descrizione)
    .replace(/\d+/g, " ")
    .replace(/[^a-z]+/g, " ")
    .split(" ")
    .filter((p) => p.length > 1 && !PAROLE_VUOTE.has(p))
    .slice(0, 6)
    .join(" ");
}

const CICLI_MESI: readonly [Ciclo, number][] = [
  ["mensile", 1],
  ["trimestrale", 3],
  ["semestrale", 6],
  ["annuale", 12],
  ["biennale", 24],
  ["triennale", 36],
];

/** Il ciclo più vicino alla distanza tipica fra una fattura e la successiva. */
export function cicloDaDate(date: readonly string[]): Ciclo | null {
  const ordinate = [...new Set(date)].sort();
  if (ordinate.length < 2) return null;
  const distanze: number[] = [];
  for (let i = 1; i < ordinate.length; i++) {
    distanze.push(giorniTra(ordinate[i - 1], ordinate[i]) / 30.44);
  }
  distanze.sort((a, b) => a - b);
  const mediana = distanze[Math.floor(distanze.length / 2)];
  let migliore = CICLI_MESI[0];
  for (const voce of CICLI_MESI) {
    // In scala logaritmica: 8 mesi è più vicino a 6 che a 12.
    if (Math.abs(Math.log(mediana / voce[1])) < Math.abs(Math.log(mediana / migliore[1]))) {
      migliore = voce;
    }
  }
  return migliore[0];
}

const ETICHETTE: Record<TipoServizio, string> = {
  dominio: "Dominio",
  hosting: "Hosting",
  email: "Email",
  ssl: "Certificato SSL",
  backup: "Backup",
  manutenzione: "Manutenzione",
  licenza: "Licenza",
  dns: "DNS",
  altro: "Servizio",
};

/** La descrizione arriva come «nome» a capo «descrizione»: per il nome basta la prima riga. */
function primaRiga(testo: string): string {
  return (testo.split("\n").find((r) => r.trim() !== "") ?? testo).trim().replace(/\s+/g, " ");
}

function maiuscola(testo: string): string {
  return testo.charAt(0).toUpperCase() + testo.slice(1);
}

/** Dopo quanti giorni oltre il rinnovo atteso un servizio non fatturato si considera finito. */
export const GIORNI_PER_DISDETTO = 183;

export function ricavaServizi(
  elenco: readonly FatturaDaRicavare[],
  oggi: string,
  scartate: ReadonlySet<string> = new Set(),
): ServizioRicavato[] {
  interface Gruppo {
    chiave: string;
    clienteId: number;
    tipo: TipoServizio;
    nome: string;
    altri: Set<TipoServizio>;
    cicliTesto: Ciclo[];
    forte: boolean;
    perData: Map<string, { importo: number; righe: number[]; descrizioni: string[] }>;
  }
  const gruppi = new Map<string, Gruppo>();

  for (const fattura of elenco) {
    if (fattura.clienteId === null) continue;
    const cliente = fattura.ficClienteId ?? `c${fattura.clienteId}`;
    for (const riga of fattura.righe) {
      const c = classificaRiga(riga.descrizione);
      if (!c) continue;
      const sorgente = c.domini.length > 0 ? c.domini.slice().sort().join(",") : impronta(riga.descrizione);
      if (!sorgente) continue;
      const chiave = `fattura:${cliente}:${c.tipo}:${sorgente}`;
      if (scartate.has(chiave)) continue;

      let gruppo = gruppi.get(chiave);
      if (!gruppo) {
        gruppo = {
          chiave,
          clienteId: fattura.clienteId,
          tipo: c.tipo,
          nome:
            c.domini.length > 0
              ? c.domini.join(", ")
              : maiuscola(primaRiga(riga.descrizione).slice(0, 80)),
          altri: new Set(),
          cicliTesto: [],
          forte: false,
          perData: new Map(),
        };
        gruppi.set(chiave, gruppo);
      }
      c.altri.forEach((t) => gruppo.altri.add(t));
      if (c.cicloTesto) gruppo.cicliTesto.push(c.cicloTesto);
      gruppo.forte ||= c.forza === "forte";
      const giorno = gruppo.perData.get(fattura.data) ?? { importo: 0, righe: [], descrizioni: [] };
      giorno.importo += riga.importoNettoCentesimi;
      giorno.righe.push(riga.id);
      giorno.descrizioni.push(riga.descrizione);
      gruppo.perData.set(fattura.data, giorno);
    }
  }

  const risultato: ServizioRicavato[] = [];
  for (const g of gruppi.values()) {
    const date = [...g.perData.keys()].sort();
    const cicloStorico = cicloDaDate(date);
    const cicloTesto = g.cicliTesto.at(-1) ?? null;
    // Assistenza e manutenzione sono anche lavori a ore: servono più fatture o un ciclo scritto.
    if (!g.forte && !cicloStorico && !cicloTesto) continue;

    const ciclo = cicloStorico ?? cicloTesto ?? "annuale";
    const ultima = date.at(-1)!;
    const ultimoGiorno = g.perData.get(ultima)!;
    if (ultimoGiorno.importo <= 0) continue;

    const prossimoRinnovo = aggiungiCiclo(ultima, ciclo);
    const finito = aggiungiGiorni(prossimoRinnovo, GIORNI_PER_DISDETTO) < oggi;
    const righe = [...g.perData.values()].flatMap((d) => d.righe);

    const note = [
      `Ricavato da ${righe.length === 1 ? "una riga" : `${righe.length} righe`} di fattura, l'ultima del ${dataBreve(ultima)}: «${ultimoGiorno.descrizioni[0].trim().replace(/\s+/g, " ")}».`,
      g.altri.size > 0
        ? `La riga comprende anche: ${[...g.altri].map((t) => ETICHETTE[t].toLowerCase()).join(", ")}.`
        : null,
      finito ? "Non si fattura da molto: forse non è più attivo." : null,
    ]
      .filter(Boolean)
      .join(" ");

    risultato.push({
      chiave: g.chiave,
      clienteId: g.clienteId,
      tipo: g.tipo,
      nome: g.nome,
      prezzoCentesimi: ultimoGiorno.importo,
      prezzoCiclo: ciclo,
      primaFattura: date[0],
      ultimaFattura: ultima,
      prossimoRinnovo,
      stato: finito ? "disdetto" : "attivo",
      righe,
      note,
    });
  }
  return risultato.sort((a, b) => a.chiave.localeCompare(b.chiave));
}
