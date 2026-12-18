import { cookies } from "next/headers";

const TEMI = ["chiaro", "scuro", "automatico"];

/**
 * Ricorda il tema. Il cookie lo scrive il server perché Safari cancella dopo una
 * settimana quelli scritti dalla pagina; non è httpOnly perché lo legge lo script
 * del tema prima che la pagina si disegni.
 */
export async function POST(request: Request) {
  const tema = await request.text();
  if (!TEMI.includes(tema)) return new Response(null, { status: 400 });
  const store = await cookies();
  store.set("ht_tema", tema, {
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 400 * 24 * 60 * 60,
  });
  return new Response(null, { status: 204 });
}
