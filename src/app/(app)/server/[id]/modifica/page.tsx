import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { eliminaServer } from "@/actions/server";
import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { Elimina } from "@/components/Elimina";
import { db } from "@/db";
import { opzioni } from "@/db/dati";
import { server } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { ModuloServer } from "@/viste/ModuloServer";

// Titolo fisso: leggere il nome dal database bloccherebbe la pagina istantanea.
export const metadata = { title: "Modifica server" };

export default function PaginaModificaServer({ params }: PageProps<"/server/[id]/modifica">) {
  return (
    <Suspense
      fallback={
        <>
          <TitoloInAttesa />
          <Attesa righe={8} />
        </>
      }
    >
      <Contenuto params={params} />
    </Suspense>
  );
}

async function Contenuto({ params }: { params: PageProps<"/server/[id]/modifica">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [[s], scelte] = await Promise.all([db.select().from(server).where(eq(server.id, Number(id))), opzioni()]);
  if (!s) notFound();
  return (
    <>
      <div className="testa">
        <div>
          <span className="sopra">Modifica server</span>
          <h1>{s.nome}</h1>
        </div>
      </div>
      <ModuloServer
        server={s}
        opzioni={scelte}
        annullaHref={`/server/${s.id}`}
        extra={
          <Elimina
            azione={eliminaServer}
            id={s.id}
            cosa={`il server ${s.nome}`}
            conseguenze="I servizi che stanno su questo server restano, senza server."
          />
        }
      />
    </>
  );
}
