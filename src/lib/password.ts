import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/*
 * La password non sta da nessuna parte in chiaro: fra le variabili d'ambiente c'è
 * solo la sua impronta scrypt (APP_PASSWORD_HASH).
 *
 * Formato: `scrypt:N:r:p:sale:impronta` (niente `$`, che i file .env espandono), sale e impronta in base64url.
 */

const N = 2 ** 15;
const R = 8;
const P = 1;
const LUNGHEZZA = 32;

function deriva(password: string, sale: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((risolvi, rifiuta) => {
    scrypt(password.normalize("NFKC"), sale, LUNGHEZZA, { N: n, r, p, maxmem: 128 * n * r * 2 }, (errore, chiave) =>
      errore ? rifiuta(errore) : risolvi(chiave),
    );
  });
}

export async function improntaPassword(password: string): Promise<string> {
  const sale = randomBytes(16);
  const impronta = await deriva(password, sale, N, R, P);
  return ["scrypt", N, R, P, sale.toString("base64url"), impronta.toString("base64url")].join(":");
}

/** Confronto in tempo costante. Un'impronta malformata non fa mai entrare. */
export async function passwordGiusta(password: string, impronta: string | undefined): Promise<boolean> {
  if (!impronta) throw new Error("APP_PASSWORD_HASH non configurata: generala con npm run password.");
  const parti = impronta.split(":");
  if (parti.length !== 6 || parti[0] !== "scrypt") return false;
  const [n, r, p] = parti.slice(1, 4).map(Number);
  if (![n, r, p].every(Number.isInteger) || n > 2 ** 20) return false;
  const attesa = Buffer.from(parti[5], "base64url");
  const calcolata = await deriva(password, Buffer.from(parti[4], "base64url"), n, r, p);
  return attesa.length === calcolata.length && timingSafeEqual(attesa, calcolata);
}
