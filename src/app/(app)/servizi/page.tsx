import Link from "next/link";
import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { TabellaServizi } from "@/components/TabellaServizi";
import { opzioni, tuttiIServizi } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { oggiIso } from "@/lib/date";
import { leggiFiltri } from "@/lib/filtri";

export const metadata = { title: "Servizi" };

export default function PaginaServizi({ searchParams }: PageProps<"/servizi">) {
  return (
    <>
      <div className="testa">
        <h1>Servizi</h1>
        <div className="azioni">
          <Link href="/servizi/nuovo" className="pulsante primo">
            Nuovo servizio
          </Link>
        </div>
      </div>
      <Suspense fallback={<Attesa righe={12} />}>
        <Contenuto searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Contenuto({ searchParams }: { searchParams: PageProps<"/servizi">["searchParams"] }) {
  await richiediAccesso();
  const oggi = oggiIso();
  const [servizi, scelte, parametri] = await Promise.all([tuttiIServizi(oggi), opzioni(), searchParams]);
  return (
    <TabellaServizi
      servizi={servizi}
      oggi={oggi}
      iniziali={leggiFiltri(parametri)}
      clienti={scelte.clienti}
      fornitori={scelte.fornitori}
      server={scelte.server}
    />
  );
}
