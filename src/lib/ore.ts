import { aggiungiMesi, dataBreve, dataValida } from "./date";

/*
 * Pacchetti ore: il cliente compra delle ore in anticipo, ogni attività fatta le
 * scala. Tutto in minuti interi; qui solo calcoli, uguali nel browser e sul server.
 */

/** Il più lungo che si accetta per una sola attività: oltre è quasi certo un errore di battitura. */
export const MASSIMO_MINUTI_ATTIVITA = 100 * 60;

const numero = (testo: string) => Number(testo.replace(",", "."));

/**
 * Il tempo di un'attività, scritto come viene: «1:30», «1,5», «1.5», «2h», «1h30»,
 * «1 ora 15», «90m», «45 min», «30'». Un numero intero da solo fino a 12 sono ore,
 * oltre sono minuti («90» è un'ora e mezza, «8» sono otto ore).
 *
 * Restituisce i minuti, `null` se il campo è vuoto, `NaN` se non si capisce.
 */
export function leggiTempo(testo: string | null | undefined): number | null {
  const t = (testo ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!t) return null;
  let minuti: number;
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(\d{1,3}):([0-5]?\d)$/))) {
    minuti = Number(m[1]) * 60 + Number(m[2]);
  } else if ((m = t.match(/^(\d{1,3}(?:[.,]\d+)?) ?(?:h|hr|ore|ora)(?: ?e)? ?(\d{1,2}) ?(?:m|min|minuti|minuto|')?$/))) {
    minuti = numero(m[1]) * 60 + Number(m[2]);
  } else if ((m = t.match(/^(\d{1,3}(?:[.,]\d+)?) ?(?:h|hr|ore|ora)$/))) {
    minuti = numero(m[1]) * 60;
  } else if ((m = t.match(/^(\d{1,4}) ?(?:m|min|mins|minuti|minuto|')$/))) {
    minuti = Number(m[1]);
  } else if ((m = t.match(/^\d{1,3}[.,]\d+$/))) {
    minuti = numero(m[0]) * 60;
  } else if ((m = t.match(/^\d{1,4}$/))) {
    const n = Number(m[0]);
    minuti = n <= 12 ? n * 60 : n;
  } else {
    return Number.NaN;
  }
  return Math.round(minuti);
}

/**
 * Le ore comprate, scritte come numero di ore: «20», «7,5», «20 h», «7:30».
 * Qui un numero da solo è sempre in ore. Minuti, `null` se vuoto, `NaN` se non si capisce.
 */
export function leggiOre(testo: string | null | undefined): number | null {
  const t = (testo ?? "").trim().toLowerCase();
  if (!t) return null;
  const m = t.match(/^(\d{1,4}(?:[.,]\d+)?) ?(?:h|ore|ora)?$/);
  if (m) return Math.round(numero(m[1]) * 60);
  const tempo = leggiTempo(t);
  return tempo;
}

const formatoOre = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 });

/** Minuti in ore con la virgola: 390 → «6,5». */
export function ore(minuti: number): string {
  return formatoOre.format(Math.round((minuti / 60) * 100) / 100);
}

/** Il tempo di un'attività: «45 min», «2 h», «1 h 30». */
export function durata(minuti: number): string {
  const h = Math.floor(Math.abs(minuti) / 60);
  const m = Math.abs(minuti) % 60;
  const segno = minuti < 0 ? "−" : "";
  if (h === 0) return `${segno}${m} min`;
  if (m === 0) return `${segno}${h} h`;
  return `${segno}${h} h ${String(m).padStart(2, "0")}`;
}

/** Il tempo come si rimette nel campo: «1:30». */
export function tempoPerCampo(minuti: number): string {
  return `${Math.floor(minuti / 60)}:${String(minuti % 60).padStart(2, "0")}`;
}

/** «20 h del 12/03/2026»: come si chiama un pacchetto. */
export function nomePacchetto(p: { minuti: number; acquistato: string }): string {
  return `${ore(p.minuti)} h del ${dataBreve(p.acquistato)}`;
}

export type StatoPacchetto = "attivo" | "in_esaurimento" | "finito" | "scaduto" | "chiuso";

export const STATI_PACCHETTO: Record<StatoPacchetto, string> = {
  attivo: "Attivo",
  in_esaurimento: "In esaurimento",
  finito: "Finito",
  scaduto: "Scaduto",
  chiuso: "Chiuso",
};

export interface PacchettoBase {
  id: number;
  /** Ore comprate, in minuti. */
  minuti: number;
  acquistato: string;
  scadenza: string | null;
  chiuso: string | null;
}

export interface Saldo {
  usati: number;
  /** Può essere sotto zero: le ore fatte in più. */
  rimasti: number;
  /** Le ore fatte oltre il pacchetto, da fatturare (0 se non ce ne sono). */
  inPiu: number;
  stato: StatoPacchetto;
}

/** Sotto il 20% o sotto le 2 ore: è ora di proporre un pacchetto nuovo. */
export function quasiFinito(minuti: number, rimasti: number): boolean {
  return rimasti < 120 || rimasti * 5 < minuti;
}

/**
 * Quante ore restano e in che stato è il pacchetto. Finito vince su scaduto: se le
 * ore sono finite non c'è niente da perdere.
 */
export function saldo(p: PacchettoBase, usati: number, oggi: string): Saldo {
  const rimasti = p.minuti - usati;
  const inPiu = Math.max(0, -rimasti);
  let stato: StatoPacchetto;
  if (p.chiuso) stato = "chiuso";
  else if (rimasti <= 0) stato = "finito";
  else if (p.scadenza && p.scadenza < oggi) stato = "scaduto";
  else if (quasiFinito(p.minuti, rimasti)) stato = "in_esaurimento";
  else stato = "attivo";
  return { usati, rimasti, inPiu, stato };
}

const perData = (a: PacchettoBase, b: PacchettoBase) => a.acquistato.localeCompare(b.acquistato) || a.id - b.id;

/**
 * Da quale pacchetto scala una nuova attività: il più vecchio non chiuso che ha
 * ancora ore e non è scaduto; se nessuno ne ha, l'ultimo comprato (andrà sotto
 * zero, e le ore in più si vedono). `null` se il cliente non ha pacchetti aperti.
 */
export function pacchettoPredefinito<T extends PacchettoBase>(
  pacchetti: readonly T[],
  usati: (p: T) => number,
  oggi: string,
): T | null {
  const aperti = pacchetti.filter((p) => !p.chiuso).sort(perData);
  const conOre = aperti.find((p) => p.minuti - usati(p) > 0 && !(p.scadenza && p.scadenza < oggi));
  return conOre ?? aperti.at(-1) ?? null;
}

/**
 * I pacchetti da guardare in Panoramica: quasi finiti, finiti o scaduti, cioè da
 * rivendere o con ore in più da fatturare. Uno superato da un pacchetto più nuovo
 * dello stesso cliente non conta più, a meno che abbia ore in più.
 */
export function daRivendere<T extends PacchettoBase & { clienteId: number; saldo: Saldo }>(pacchetti: readonly T[]): T[] {
  return pacchetti.filter((p) => {
    if (p.saldo.stato === "attivo" || p.saldo.stato === "chiuso") return false;
    if (p.saldo.inPiu > 0) return true;
    const superato = pacchetti.some(
      (altro) => altro.clienteId === p.clienteId && altro.id !== p.id && !altro.chiuso && perData(altro, p) > 0,
    );
    return !superato;
  });
}

export interface PacchettoProposto {
  minuti: number;
  /** «12 ore / anno»: le ore valgono per un anno, il resto lo decide l'utente. */
  allAnno: boolean;
  scadenza: string | null;
}

function normalizza(testo: string): string {
  return testo
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/**
 * Una riga di fattura che vende un pacchetto ore: «Pacchetto di 15 ore…»,
 * «monte ore 20 h», «compreso di 12 ore / anno». Ci vogliono le ore
 * con il numero e una parola da pacchetto; «pacchetto domini» non lo è.
 */
export function pacchettoDallaRiga(descrizione: string): PacchettoProposto | null {
  const t = normalizza(descrizione);
  const quante = t.match(/(\d{1,4}(?:[.,]\d+)?)\s*(?:ore|h)\b/);
  if (!quante) return null;
  if (!/pacchett|monte\s*ore|banca\s*ore|prepagat|(?:compres|inclus)[oaie]\s+(?:di\s+)?\d/.test(t)) return null;
  const minuti = Math.round(numero(quante[1]) * 60);
  if (!(minuti > 0)) return null;
  const allAnno = /\d\s*(?:ore|h)\s*(?:\/\s*|all'?\s*|per\s+(?:l'|un\s+|ogni\s+)?|l'\s*)anno\b|(?:ore|h)\s+annu[ei]/.test(t);
  const date = [...t.matchAll(/\bal\s+(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)];
  const ultima = date.at(-1);
  const scadenza = ultima
    ? `${ultima[3]}-${ultima[2].padStart(2, "0")}-${ultima[1].padStart(2, "0")}`
    : null;
  return { minuti, allAnno, scadenza: scadenza && dataValida(scadenza) ? scadenza : null };
}

export const PERIODI = {
  "": "Sempre",
  mese: "Questo mese",
  scorso: "Mese scorso",
  "3mesi": "Ultimi 3 mesi",
  anno: "Quest'anno",
} as const;
export type Periodo = keyof typeof PERIODI;

/** Le attività di un periodo, per la pagina «Ore». Le date sono AAAA-MM-GG. */
export function nelPeriodo(data: string, periodo: Periodo, oggi: string): boolean {
  const mese = oggi.slice(0, 7);
  if (periodo === "mese") return data.startsWith(mese);
  if (periodo === "scorso") return data.startsWith(aggiungiMesi(`${mese}-01`, -1).slice(0, 7));
  if (periodo === "3mesi") return data > aggiungiMesi(oggi, -3) && data <= oggi;
  if (periodo === "anno") return data.startsWith(oggi.slice(0, 4));
  return true;
}
