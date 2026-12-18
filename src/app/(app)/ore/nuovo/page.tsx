import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { db } from "@/db";
import { opzioni } from "@/db/dati";
import { tutteLeFatture } from "@/db/ore";
import { richiediAccesso } from "@/lib/auth";
import { oggiIso } from "@/lib/date";
import { ModuloPacchetto } from "@/viste/ModuloPacchetto";

export const metadata = { title: "Nuovo pacchetto ore" };

export default function PaginaNuovoPacchetto({ searchParams }: PageProps<"/ore/nuovo">) {
  return (
    <>
      <div className="testa">
        <h1>Nuovo pacchetto ore</h1>
      </div>
      <Suspense fallback={<Attesa righe={6} />}>
        <Contenuto searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Contenuto({ searchParams }: { searchParams: PageProps<"/ore/nuovo">["searchParams"] }) {
  await richiediAccesso();
  const [scelte, fatture, parametri] = await Promise.all([opzioni(), tutteLeFatture(db), searchParams]);
  const cliente = typeof parametri.cliente === "string" && /^\d+$/.test(parametri.cliente) ? Number(parametri.cliente) : null;
  const clienteId = scelte.clienti.some(([id]) => id === cliente) ? cliente : null;
  return (
    <ModuloPacchetto
      pacchetto={clienteId ? { clienteId } : {}}
      clienti={scelte.clienti}
      fatture={fatture}
      oggi={oggiIso()}
      annullaHref={clienteId ? `/clienti/${clienteId}` : "/ore"}
    />
  );
}
