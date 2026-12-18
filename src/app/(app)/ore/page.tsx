import Link from "next/link";
import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { TutteLeOre } from "@/components/TutteLeOre";
import { paginaOre } from "@/db/dati";
import { opzioniSiti } from "@/db/ore";
import { richiediAccesso } from "@/lib/auth";
import { sitoDi } from "@/lib/gestione";
import { PERIODI, type Periodo } from "@/lib/ore";

export const metadata = { title: "Ore" };

export default function PaginaOre({ searchParams }: PageProps<"/ore">) {
  return (
    <>
      <div className="testa">
        <h1>Ore</h1>
        <div className="azioni">
          <Link href="/ore/nuovo" className="pulsante primo">
            Nuovo pacchetto
          </Link>
        </div>
      </div>
      <Suspense fallback={<Attesa righe={10} cifre />}>
        <Contenuto searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Contenuto({ searchParams }: { searchParams: PageProps<"/ore">["searchParams"] }) {
  await richiediAccesso();
  const [{ oggi, pacchetti, attivita, servizi }, parametri] = await Promise.all([paginaOre(), searchParams]);
  const cliente = typeof parametri.cliente === "string" && /^\d+$/.test(parametri.cliente) ? parametri.cliente : "";
  const periodo = typeof parametri.periodo === "string" && Object.hasOwn(PERIODI, parametri.periodo) ? (parametri.periodo as Periodo) : "";

  // I siti fra cui scegliere modificando un'attività, solo per i clienti con pacchetti.
  const conPacchetti = new Set(pacchetti.map((p) => p.clienteId));
  const siti: Record<number, [number, string][]> = {};
  for (const id of conPacchetti) {
    siti[id] = opzioniSiti(
      servizi.filter((s) => s.clienteId === id),
      sitoDi,
      attivita.filter((a) => a.clienteId === id).map((a) => a.servizioId),
    );
  }

  return (
    <TutteLeOre
      oggi={oggi}
      pacchetti={pacchetti}
      attivita={attivita}
      siti={siti}
      iniziali={{ cliente: conPacchetti.has(Number(cliente)) ? cliente : "", periodo }}
    />
  );
}
