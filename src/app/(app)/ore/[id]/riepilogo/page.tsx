import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { Stampa } from "@/components/Stampa";
import { riepilogoPacchetto } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { dataBreve } from "@/lib/date";
import { durata, ore } from "@/lib/ore";

export const metadata = { title: "Riepilogo ore" };

export default function PaginaRiepilogo({ params }: PageProps<"/ore/[id]/riepilogo">) {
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

/** Da stampare o salvare in PDF per il cliente: le sue attività e le ore rimaste, niente altro. */
async function Contenuto({ params }: { params: PageProps<"/ore/[id]/riepilogo">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const dati = await riepilogoPacchetto(Number(id));
  if (!dati) notFound();
  const { oggi, pacchetto: p, attivita, saldo: s } = dati;

  return (
    <div className="riepilogo-ore">
      <div className="azioni no-stampa">
        <Link href={`/ore/${id}`} className="testuale">
          Torna al pacchetto
        </Link>
        <a href={`/ore/${id}/csv`} className="pulsante">
          Scarica CSV
        </a>
        <Stampa />
      </div>

      <h1>Pacchetto ore · {p.nomeCliente}</h1>
      <p className="t2">
        {ore(p.minuti)} ore dal {dataBreve(p.acquistato)}
        {p.scadenza ? `, valide fino al ${dataBreve(p.scadenza)}` : ""} · situazione al {dataBreve(oggi)}
      </p>

      <dl className="dati riepilogo-cifre">
        <div>
          <dt>Ore comprate</dt>
          <dd>{ore(p.minuti)}</dd>
        </div>
        <div>
          <dt>Ore usate</dt>
          <dd>{ore(s.usati)}</dd>
        </div>
        <div>
          <dt>{s.inPiu > 0 ? "Ore in più" : "Ore rimaste"}</dt>
          <dd>{ore(s.inPiu > 0 ? s.inPiu : s.rimasti)}</dd>
        </div>
      </dl>

      {attivita.length === 0 ? (
        <p className="vuoto">Ancora nessuna attività.</p>
      ) : (
        <table className="tabella riepilogo">
          <thead>
            <tr>
              <th>Data</th>
              <th>Attività</th>
              <th className="num">Tempo</th>
            </tr>
          </thead>
          <tbody>
            {attivita.map((a) => (
              <tr key={a.id}>
                <td className="nowrap">{dataBreve(a.data)}</td>
                <td>
                  {a.descrizione}
                  {a.sito ? <span className="t2"> · {a.sito}</span> : null}
                </td>
                <td className="num nowrap">{durata(a.minuti)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td>Totale</td>
              <td className="num nowrap">{durata(s.usati)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}
