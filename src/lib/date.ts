import type { Ciclo } from "@/db/schema";

/*
 * Date senza ora, sempre come testo `AAAA-MM-GG`: confrontarle è confrontare stringhe
 * e nessun fuso orario le sposta di un giorno.
 */

const FORMATO_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Oggi a Roma, anche se il server di Vercel lavora in UTC. */
export function oggiIso(adesso: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(adesso);
}

/** L'istante della mezzanotte di oggi a Roma, per contare quello che è successo oggi. */
export function inizioGiornoRoma(adesso: Date = new Date()): Date {
  const mezzanotteUtc = new Date(`${oggiIso(adesso)}T00:00:00Z`);
  // A mezzanotte UTC a Roma è l'una o sono le due: tanto si torna indietro.
  const ore = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", hourCycle: "h23" }).format(mezzanotteUtc),
  );
  return new Date(mezzanotteUtc.getTime() - ore * 3_600_000);
}

export function dataValida(valore: unknown): valore is string {
  if (typeof valore !== "string" || !FORMATO_ISO.test(valore)) return false;
  const [a, m, g] = valore.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, g));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === g;
}

function parti(iso: string): [number, number, number] {
  const [a, m, g] = iso.split("-").map(Number);
  return [a, m, g];
}

function inIso(a: number, m: number, g: number): string {
  return `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(g).padStart(2, "0")}`;
}

function giorniNelMese(a: number, m: number): number {
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/** Aggiunge mesi; il 31 gennaio più un mese è il 28 (o 29) febbraio. */
export function aggiungiMesi(iso: string, mesi: number): string {
  const [a, m, g] = parti(iso);
  const totale = a * 12 + (m - 1) + mesi;
  const anno = Math.floor(totale / 12);
  const mese = (totale % 12) + 1;
  return inIso(anno, mese, Math.min(g, giorniNelMese(anno, mese)));
}

export function aggiungiGiorni(iso: string, giorni: number): string {
  const [a, m, g] = parti(iso);
  const d = new Date(Date.UTC(a, m - 1, g + giorni));
  return inIso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Giorni da `da` a `a`: positivo se `a` viene dopo. */
export function giorniTra(da: string, a: string): number {
  const [a1, m1, g1] = parti(da);
  const [a2, m2, g2] = parti(a);
  return Math.round((Date.UTC(a2, m2 - 1, g2) - Date.UTC(a1, m1 - 1, g1)) / 86_400_000);
}

/** Quanti mesi dura un ciclo; `null` se non si ripete. */
export const MESI_CICLO: Record<Ciclo, number | null> = {
  mensile: 1,
  trimestrale: 3,
  semestrale: 6,
  annuale: 12,
  biennale: 24,
  triennale: 36,
  una_tantum: null,
};

export function aggiungiCiclo(iso: string, ciclo: Ciclo, volte = 1): string {
  const mesi = MESI_CICLO[ciclo];
  return mesi === null ? iso : aggiungiMesi(iso, mesi * volte);
}

const MESI_BREVI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];

/** `12/03/2026` */
export function dataBreve(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [a, m, g] = parti(iso);
  return `${String(g).padStart(2, "0")}/${String(m).padStart(2, "0")}/${a}`;
}

/** `12 mar 2026` */
export function dataEstesa(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [a, m, g] = parti(iso);
  return `${g} ${MESI_BREVI[m - 1]} ${a}`;
}

/**
 * «oggi», «fra 12 giorni», «fra 3 mesi», «2 anni fa».
 *
 * Fino a 60 giorni si contano i giorni; poi i mesi, e oltre i due anni gli anni:
 * «1355 giorni fa» non si legge al volo.
 */
export function distanza(da: string, a: string): string {
  const giorni = giorniTra(da, a);
  if (giorni === 0) return "oggi";
  if (giorni === 1) return "domani";
  if (giorni === -1) return "ieri";
  const quanti = Math.abs(giorni);
  let testo: string;
  if (quanti <= 60) {
    testo = `${quanti} giorni`;
  } else if (quanti < 730) {
    const mesi = Math.round(quanti / 30.44);
    testo = `${mesi} mesi`;
  } else {
    const anni = Math.floor(quanti / 365.25);
    testo = `${anni} anni`;
  }
  return giorni > 0 ? `fra ${testo}` : `${testo} fa`;
}
