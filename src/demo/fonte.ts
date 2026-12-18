import type { Ciclo } from "@/db/schema";
import { aggiungiCiclo, aggiungiGiorni, aggiungiMesi } from "@/lib/date";
import type { FonteFic } from "@/lib/fic/fonte";
import type { ClienteFic, FatturaFic, RigaFic } from "@/lib/fic/tipi";

/*
 * Una finta Fatture in Cloud: i clienti di un'agenzia inventata e tre anni di fatture.
 *
 * Non c'è nessuna data scritta: tutto è in giorni da oggi (meno di zero è passato),
 * così le scadenze tornano in qualunque giorno si apra la demo. I nomi dei siti non
 * erano registrati da nessuno a dicembre 2026; le partite IVA cominciano per 99, un
 * prefisso che non esiste.
 */

/** Una riga che si ripete: `prossima` è fra quanti giorni si fattura la prossima volta. */
interface Canone {
  riga: string;
  euro: number;
  ciclo: Exclude<Ciclo, "una_tantum">;
  prossima: number;
  /** Da quanti mesi si fattura. */
  daMesi?: number;
}

/** Un lavoro fatto una volta, fatturato `giorni` fa. */
interface Lavoro {
  riga: string;
  euro: number;
  giorni: number;
  /** Arrivata dopo l'ultimo aggiornamento: la porta il pulsante «Aggiorna da Fatture in Cloud». */
  novita?: true;
}

interface ClienteFinto {
  id: string;
  nome: string;
  sito: string;
  citta: string;
  novita?: true;
  canoni: Canone[];
  lavori?: Lavoro[];
}

const CLIENTI: ClienteFinto[] = [
  {
    id: "101",
    nome: "Hotel Belvedere al Lago",
    sito: "hotelbelvedereallago.it",
    citta: "Bardolino (VR)",
    canoni: [
      { riga: "Hosting e dominio hotelbelvedereallago.it, canone annuale", euro: 420, ciclo: "annuale", prossima: 18 },
      { riga: "Manutenzione ordinaria del sito, canone mensile", euro: 90, ciclo: "mensile", prossima: 11, daMesi: 20 },
      { riga: "Google Workspace 8 caselle, canone mensile", euro: 72, ciclo: "mensile", prossima: 11, daMesi: 20 },
    ],
    lavori: [
      { riga: "Realizzazione sito con prenotazioni online", euro: 4800, giorni: 640 },
      { riga: "Pacchetto di 20 ore di assistenza e sviluppo", euro: 1000, giorni: 200 },
    ],
  },
  {
    id: "102",
    nome: "Cantina Colle Ventoso",
    sito: "cantinacolleventoso.it",
    citta: "Valdobbiadene (TV)",
    canoni: [
      { riga: "Hosting e dominio cantinacolleventoso.it, canone annuale", euro: 320, ciclo: "annuale", prossima: -9 },
      { riga: "Cloudflare Pro cantinacolleventoso.it, canone mensile", euro: 30, ciclo: "mensile", prossima: 6, daMesi: 14 },
    ],
    lavori: [
      { riga: "Restyling della scheda vini", euro: 1250, giorni: 410 },
      { riga: "Pacchetto di 10 ore di assistenza", euro: 550, giorni: 150 },
      { riga: "Hosting e dominio cantinacolleventoso.it, canone annuale", euro: 320, giorni: 1, novita: true },
    ],
  },
  {
    id: "103",
    nome: "Forno Tre Spighe",
    sito: "fornotrespighe.it",
    citta: "Treviso",
    canoni: [{ riga: "Hosting e dominio fornotrespighe.it, canone annuale", euro: 240, ciclo: "annuale", prossima: 44 }],
    lavori: [{ riga: "Realizzazione sito vetrina", euro: 1600, giorni: 900 }],
  },
  {
    id: "104",
    nome: "Studio Tecnico Valmorin",
    sito: "studiovalmorin.it",
    citta: "Belluno",
    canoni: [
      { riga: "Hosting studiovalmorin.it, canone annuale", euro: 260, ciclo: "annuale", prossima: 24 },
      { riga: "PEC e 4 caselle di posta studiovalmorin.it, canone annuale", euro: 96, ciclo: "annuale", prossima: 24 },
    ],
    lavori: [
      { riga: "Pacchetto di 10 ore di assistenza", euro: 520, giorni: 420 },
      { riga: "Pacchetto di 20 ore di assistenza", euro: 1000, giorni: 170 },
    ],
  },
  {
    // Nessuno lo fattura da più di due anni, ma il sito è ancora acceso: l'app lo fa notare.
    id: "105",
    nome: "Officina Rotabile",
    sito: "officinarotabile.it",
    citta: "Mestre (VE)",
    canoni: [{ riga: "Hosting officinarotabile.it, canone annuale", euro: 220, ciclo: "annuale", prossima: -430 }],
  },
  {
    id: "106",
    nome: "Agriturismo Sette Querce",
    sito: "agriturismosettequerce.it",
    citta: "Asolo (TV)",
    canoni: [
      { riga: "Hosting e dominio agriturismosettequerce.it, canone annuale", euro: 280, ciclo: "annuale", prossima: 71 },
      { riga: "Manutenzione e aggiornamenti, canone trimestrale", euro: 180, ciclo: "trimestrale", prossima: 27, daMesi: 25 },
    ],
  },
  {
    id: "107",
    nome: "Ottica Meridiana",
    sito: "otticameridiana.it",
    citta: "Vicenza",
    canoni: [
      { riga: "Hosting negozio online otticameridiana.it, canone annuale", euro: 690, ciclo: "annuale", prossima: -5 },
      { riga: "Licenza plugin pagamenti, rinnovo annuale", euro: 149, ciclo: "annuale", prossima: -5 },
    ],
    lavori: [{ riga: "Sviluppo negozio online, saldo", euro: 6200, giorni: 520 }],
  },
  {
    id: "108",
    nome: "Palestra Baricentro",
    sito: "palestrabaricentro.it",
    citta: "Padova",
    canoni: [
      { riga: "Hosting palestrabaricentro.it, canone annuale", euro: 240, ciclo: "annuale", prossima: 130 },
      { riga: "Manutenzione ordinaria del sito, canone mensile", euro: 60, ciclo: "mensile", prossima: 4, daMesi: 16 },
    ],
    lavori: [{ riga: "Pacchetto di 8 ore di assistenza", euro: 440, giorni: 640 }],
  },
  {
    id: "109",
    nome: "Libreria Segnalibro Blu",
    sito: "libreriasegnalibroblu.it",
    citta: "Rovigo",
    canoni: [{ riga: "Hosting libreriasegnalibroblu.it, canone annuale", euro: 210, ciclo: "annuale", prossima: 210 }],
    // Questo pacchetto resta nella coda «Da verificare».
    lavori: [{ riga: "Pacchetto di 15 ore di assistenza e nuovi contenuti", euro: 780, giorni: 12 }],
  },
  {
    id: "110",
    nome: "Ferramenta Vitebuona",
    sito: "ferramentavitebuona.it",
    citta: "Schio (VI)",
    canoni: [{ riga: "Rinnovo dominio ferramentavitebuona.it", euro: 35, ciclo: "annuale", prossima: 52 }],
  },
  {
    id: "111",
    nome: "Falegnameria Truciolo",
    sito: "falegnameriatruciolo.it",
    citta: "Feltre (BL)",
    canoni: [{ riga: "Hosting e dominio falegnameriatruciolo.it, canone annuale", euro: 240, ciclo: "annuale", prossima: 95 }],
    lavori: [{ riga: "Realizzazione galleria dei lavori", euro: 900, giorni: 300 }],
  },
  {
    // Non si fattura da anni e il sito non c'è più: il servizio ricavato nasce «disdetto».
    id: "112",
    nome: "Gelateria Polo Nord",
    sito: "gelateriapolonord.it",
    citta: "Jesolo (VE)",
    canoni: [{ riga: "Hosting gelateriapolonord.it, canone annuale", euro: 180, ciclo: "annuale", prossima: -560 }],
  },
  {
    id: "113",
    nome: "Birrificio Luppolino",
    sito: "birrificioluppolino.it",
    citta: "Conegliano (TV)",
    novita: true,
    canoni: [],
    lavori: [
      { riga: "Realizzazione sito vetrina, saldo", euro: 1900, giorni: 0 },
      { riga: "Hosting e dominio birrificioluppolino.it, canone annuale", euro: 260, giorni: 0 },
    ],
  },
];

/** I giorni in cui il canone è già stato fatturato, dal più recente. */
function fatturato(c: Canone, oggi: string): string[] {
  const inizio = aggiungiMesi(oggi, -(c.daMesi ?? 36));
  const prossima = aggiungiGiorni(oggi, c.prossima);
  const date: string[] = [];
  for (let volte = 1; ; volte++) {
    const data = aggiungiCiclo(prossima, c.ciclo, -volte);
    if (data < inizio) return date;
    date.push(data);
  }
}

const riga = (descrizione: string, euro: number): RigaFic => ({
  descrizione,
  quantita: 1,
  prezzoUnitario: euro,
  importoNetto: euro,
});

/** Le righe dello stesso cliente nello stesso giorno stanno in una fattura sola. */
function fattureDi(cliente: ClienteFinto, oggi: string, conNovita: boolean): FatturaFic[] {
  const perData = new Map<string, RigaFic[]>();
  const aggiungi = (data: string, r: RigaFic) => perData.set(data, [...(perData.get(data) ?? []), r]);
  for (const c of cliente.canoni) for (const data of fatturato(c, oggi)) aggiungi(data, riga(c.riga, c.euro));
  for (const l of cliente.lavori ?? []) {
    if (conNovita || !l.novita) aggiungi(aggiungiGiorni(oggi, -l.giorni), riga(l.riga, l.euro));
  }

  return [...perData].map(([data, righe]) => {
    const netto = righe.reduce((totale, r) => totale + r.importoNetto, 0);
    const incassata = data <= aggiungiGiorni(oggi, -30);
    return {
      id: `${cliente.id}-${data}`,
      numero: null,
      data,
      cliente: { id: cliente.id, nome: cliente.nome, partitaIva: null, codiceFiscale: null, email: null },
      totaleNetto: netto,
      totaleLordo: Math.round(netto * 122) / 100,
      incassata,
      dataIncasso: incassata ? aggiungiGiorni(data, 21) : null,
      righe,
    };
  });
}

/** Numerate per anno, in ordine di data, come fa un programma di fatturazione. */
function numera(fatture: FatturaFic[]): FatturaFic[] {
  const perAnno = new Map<string, number>();
  return fatture
    .toSorted((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id))
    .map((f) => {
      const anno = f.data.slice(0, 4);
      const numero = (perAnno.get(anno) ?? 0) + 1;
      perAnno.set(anno, numero);
      return { ...f, numero: String(numero) };
    });
}

/**
 * @param oggi il giorno da cui si contano tutte le date
 * @param conNovita anche le due fatture arrivate dopo l'ultimo aggiornamento (`novita`)
 */
export function fonteFinta(oggi: string, { conNovita }: { conNovita: boolean }): FonteFic {
  const elenco = CLIENTI.filter((c) => conNovita || !c.novita);
  return {
    async clienti() {
      const clienti: ClienteFic[] = elenco.map((c) => ({
        id: c.id,
        nome: c.nome,
        partitaIva: `990000000${c.id.slice(1)}`,
        codiceFiscale: null,
        email: `info@${c.sito}`,
        telefono: null,
        indirizzo: c.citta,
      }));
      return { clienti };
    },
    async fatture() {
      return { fatture: numera(elenco.flatMap((c) => fattureDi(c, oggi, conNovita))) };
    },
  };
}
