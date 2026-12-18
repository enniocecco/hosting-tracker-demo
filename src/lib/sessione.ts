/**
 * Cookie di sessione firmato con HMAC-SHA256: `scadenza.firma`.
 *
 * Solo Web Crypto, perché gira anche in `proxy.ts`. La chiave unisce APP_SECRET e
 * l'impronta della password: cambiando la password si chiudono tutte le sessioni.
 */

export const COOKIE_SESSIONE = "ht_sessione";

/** Trenta giorni. */
export const DURATA_SESSIONE_MS = 30 * 24 * 60 * 60 * 1000;

const encoder = new TextEncoder();

function materialeChiave(): string {
  const segreto = process.env.APP_SECRET;
  if (!segreto) throw new Error("APP_SECRET non configurata: genera un valore con openssl rand -base64 32.");
  return `${segreto}.${process.env.APP_PASSWORD_HASH ?? ""}`;
}

async function chiave(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(materialeChiave()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function inBase64Url(buffer: ArrayBuffer): string {
  let binario = "";
  for (const byte of new Uint8Array(buffer)) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function daBase64Url(valore: string) {
  const base64 = valore.replace(/-/g, "+").replace(/_/g, "/");
  const binario = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

export async function creaSessione(adesso = Date.now()): Promise<{ valore: string; scadenza: Date }> {
  const scadenza = new Date(adesso + DURATA_SESSIONE_MS);
  const payload = String(scadenza.getTime());
  const firma = await crypto.subtle.sign("HMAC", await chiave(), encoder.encode(payload));
  return { valore: `${payload}.${inBase64Url(firma)}`, scadenza };
}

/** Firma e scadenza. Non lancia mai: un cookie malformato è semplicemente non valido. */
export async function sessioneValida(token: string | null | undefined, adesso = Date.now()): Promise<boolean> {
  if (!token) return false;
  const punto = token.lastIndexOf(".");
  if (punto <= 0) return false;
  const payload = token.slice(0, punto);
  const scadenza = Number(payload);
  if (!/^\d+$/.test(payload) || scadenza <= adesso) return false;
  try {
    // `verify` confronta le firme in tempo costante.
    return await crypto.subtle.verify(
      "HMAC",
      await chiave(),
      daBase64Url(token.slice(punto + 1)),
      encoder.encode(payload),
    );
  } catch {
    return false;
  }
}
