import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { eliminaCliente } from "@/actions/clienti";
import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { Elimina } from "@/components/Elimina";
import { db } from "@/db";
import { clienti } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { ModuloCliente } from "@/viste/ModuloCliente";

// Titolo fisso: leggere il nome dal database bloccherebbe la pagina istantanea.
export const metadata = { title: "Modifica cliente" };

export default function PaginaModificaCliente({ params }: PageProps<"/clienti/[id]/modifica">) {
  return (
    <Suspense
      fallback={
        <>
          <TitoloInAttesa />
          <Attesa righe={6} />
        </>
      }
    >
      <Contenuto params={params} />
    </Suspense>
  );
}

async function Contenuto({ params }: { params: PageProps<"/clienti/[id]/modifica">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [cliente] = await db.select().from(clienti).where(eq(clienti.id, Number(id)));
  if (!cliente) notFound();
  return (
    <>
      <div className="testa">
        <div>
          <span className="sopra">Modifica cliente</span>
          <h1>{cliente.nome}</h1>
        </div>
      </div>
      <ModuloCliente
        cliente={cliente}
        annullaHref={`/clienti/${cliente.id}`}
        extra={
          <Elimina
            azione={eliminaCliente}
            id={cliente.id}
            cosa={`il cliente ${cliente.nome}`}
            conseguenze="Servizi, server e fatture restano, ma senza cliente. Se il cliente è su Fatture in Cloud, il prossimo aggiornamento lo ricrea."
          />
        }
      />
    </>
  );
}
