import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { preparaDemo } from "@/demo";

import { modalitaDemo } from "./modalita";
import { COOKIE_SESSIONE, creaSessione, sessioneValida } from "./sessione";

/** Se questa richiesta può leggere i dati. Nella demo sempre: sono inventati. */
export async function accessoConsentito(): Promise<boolean> {
  // Da qui in poi tutto è della singola richiesta: anche l'ora e la data di oggi.
  await connection();
  if (modalitaDemo()) {
    await preparaDemo();
    return true;
  }
  const store = await cookies();
  return sessioneValida(store.get(COOKIE_SESSIONE)?.value);
}

/**
 * Da chiamare in ogni componente che legge dati e in ogni Server Action.
 *
 * `proxy.ts` controlla già il cookie, ma le Server Action e le rotte si possono
 * chiamare anche con una richiesta diretta: il controllo va ripetuto vicino ai dati.
 */
export async function richiediAccesso(): Promise<void> {
  if (!(await accessoConsentito())) redirect("/login");
}

export async function apriSessione(): Promise<void> {
  const { valore, scadenza } = await creaSessione();
  const store = await cookies();
  store.set(COOKIE_SESSIONE, valore, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: scadenza,
  });
}

export async function chiudiSessione(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_SESSIONE);
}
