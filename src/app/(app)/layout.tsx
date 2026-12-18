import Link from "next/link";
import { Suspense } from "react";

import { Menu, MenuFermo } from "@/components/Menu";
import { modalitaDemo, solaLettura } from "@/lib/modalita";

/** Ogni pagina e ogni azione finisce in millisecondi: oltre, su Vercel, si interrompe. */
export const maxDuration = 30;

/**
 * La cornice di tutte le pagine. È statica: al clic su una voce compare subito la
 * pagina nuova con il suo caricamento, e i dati arrivano dopo.
 */
export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="testata">
        <div className="testata-dentro">
          <Link href="/" className="marchio">
            Hosting
            {modalitaDemo() ? (
              <span className="segno-demo">{solaLettura() ? "demo in sola lettura" : "demo"}</span>
            ) : null}
          </Link>
          <Suspense fallback={<MenuFermo />}>
            <Menu />
          </Suspense>
        </div>
      </header>
      <main className="pagina">{children}</main>
    </>
  );
}
