import { NextResponse, type NextRequest } from "next/server";

import { modalitaDemo } from "@/lib/modalita";
import { COOKIE_SESSIONE, sessioneValida } from "@/lib/sessione";

/**
 * Chi non ha una sessione valida va al login. Non è l'unica difesa: dati e
 * Server Action ripetono il controllo (`richiediAccesso`).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const dentro = modalitaDemo() || (await sessioneValida(request.cookies.get(COOKIE_SESSIONE)?.value));

  if (pathname === "/login") {
    return dentro ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }
  if (!dentro) {
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("da", pathname + search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
