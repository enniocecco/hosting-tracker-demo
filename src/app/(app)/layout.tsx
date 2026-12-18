import Link from "next/link";
import { Suspense } from "react";

import { Menu, MenuFermo } from "@/components/Menu";
import { modalitaDemo } from "@/lib/modalita";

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
            {modalitaDemo() ? <span className="segno-demo">demo</span> : null}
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
