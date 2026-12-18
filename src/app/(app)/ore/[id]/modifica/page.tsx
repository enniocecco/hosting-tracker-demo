import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { eliminaPacchetto } from "@/actions/ore";
import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { Elimina } from "@/components/Elimina";
import { db } from "@/db";
import { opzioni } from "@/db/dati";
import { tutteLeFatture } from "@/db/ore";
import { attivita, pacchettiOre } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { oggiIso } from "@/lib/date";
import { nomePacchetto } from "@/lib/ore";
import { ModuloPacchetto } from "@/viste/ModuloPacchetto";

export const metadata = { title: "Modifica pacchetto ore" };

export default function PaginaModificaPacchetto({ params }: PageProps<"/ore/[id]/modifica">) {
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

async function Contenuto({ params }: { params: PageProps<"/ore/[id]/modifica">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [[p], scelte, fatture, quante] = await Promise.all([
    db.select().from(pacchettiOre).where(eq(pacchettiOre.id, Number(id))),
    opzioni(),
    tutteLeFatture(db),
    db.$count(attivita, eq(attivita.pacchettoId, Number(id))),
  ]);
  if (!p) notFound();
  return (
    <>
      <div className="testa">
        <div>
          <span className="sopra">Modifica pacchetto ore</span>
          <h1>{nomePacchetto(p)}</h1>
        </div>
      </div>
      <ModuloPacchetto
        pacchetto={p}
        clienti={scelte.clienti}
        fatture={fatture}
        oggi={oggiIso()}
        annullaHref={`/ore/${p.id}`}
        extra={
          <Elimina
            azione={eliminaPacchetto}
            id={p.id}
            cosa="questo pacchetto"
            conseguenze={
              quante
                ? `${quante === 1 ? "Si cancella anche la sua attività" : `Si cancellano anche le sue ${quante} attività`}. Se le ore sono finite o fatturate, basta «Chiudi».`
                : "Non si può tornare indietro."
            }
          />
        }
      />
    </>
  );
}
