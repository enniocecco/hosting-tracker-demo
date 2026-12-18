import { notFound } from "next/navigation";
import { Suspense } from "react";

import { eliminaFornitore } from "@/actions/fornitori";
import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { Elimina } from "@/components/Elimina";
import { fornitore } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { ModuloFornitore } from "@/viste/ModuloFornitore";

// Titolo fisso: leggere il nome dal database bloccherebbe la pagina istantanea.
export const metadata = { title: "Fornitore" };

export default function PaginaFornitore({ params }: PageProps<"/fornitori/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <TitoloInAttesa />
          <Attesa righe={5} />
        </>
      }
    >
      <Contenuto params={params} />
    </Suspense>
  );
}

async function Contenuto({ params }: { params: PageProps<"/fornitori/[id]">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const f = await fornitore(Number(id));
  if (!f) notFound();
  return (
    <>
      <div className="testa">
        <div>
          <span className="sopra">Fornitore</span>
          <h1>{f.nome}</h1>
        </div>
        {f.pannello ? (
          <div className="azioni">
            <a className="pulsante" href={f.pannello} target="_blank" rel="noreferrer noopener">
              Apri il pannello
            </a>
          </div>
        ) : null}
      </div>
      <ModuloFornitore
        fornitore={f}
        extra={
          <Elimina
            azione={eliminaFornitore}
            id={f.id}
            cosa={`il fornitore ${f.nome}`}
            conseguenze="Servizi e server di questo fornitore restano, senza fornitore."
          />
        }
      />
    </>
  );
}
