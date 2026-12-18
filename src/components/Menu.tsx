"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

const VOCI: readonly (readonly [href: string, nome: string])[] = [
  ["/", "Panoramica"],
  ["/verifica", "Da verificare"],
  ["/clienti", "Clienti"],
  ["/ore", "Ore"],
  ["/servizi", "Servizi"],
  ["/domini", "Domini"],
  ["/server", "Server"],
  ["/fornitori", "Fornitori"],
  ["/fatture", "Fatture"],
];

function attiva(percorso: string, href: string): boolean {
  return href === "/" ? percorso === "/" : percorso === href || percorso.startsWith(`${href}/`);
}

/** Mentre la pagina nuova arriva: la voce si accende e in cima scorre una barra. */
function Etichetta({ nome }: { nome: string }) {
  const { pending } = useLinkStatus();
  return (
    <>
      {nome}
      {pending ? <span className="barra-navigazione" aria-hidden /> : null}
    </>
  );
}

export function Menu() {
  const percorso = usePathname();
  return (
    <nav className="menu" aria-label="Sezioni">
      {VOCI.map(([href, nome]) => (
        <Link key={href} href={href} aria-current={attiva(percorso, href) ? "page" : undefined}>
          <Etichetta nome={nome} />
        </Link>
      ))}
      <Link
        href="/impostazioni"
        className="destra"
        aria-current={attiva(percorso, "/impostazioni") ? "page" : undefined}
      >
        <Etichetta nome="Impostazioni" />
      </Link>
    </nav>
  );
}

/** Lo stesso menu senza la voce accesa, per il primo disegno della pagina. */
export function MenuFermo() {
  return (
    <nav className="menu" aria-label="Sezioni">
      {VOCI.map(([href, nome]) => (
        <Link key={href} href={href}>
          {nome}
        </Link>
      ))}
      <Link href="/impostazioni" className="destra">
        Impostazioni
      </Link>
    </nav>
  );
}
