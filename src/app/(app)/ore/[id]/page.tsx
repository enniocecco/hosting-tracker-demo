import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { chiudiPacchetto } from "@/actions/ore";
import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { BloccoOre } from "@/components/BloccoOre";
import { PulsanteAzione } from "@/components/PulsanteAzione";
import { schedaPacchetto } from "@/db/dati";
import { opzioniSiti } from "@/db/ore";
import { richiediAccesso } from "@/lib/auth";
import { dataBreve } from "@/lib/date";
import { sitoDi } from "@/lib/gestione";
import { euro } from "@/lib/importi";
import { nomePacchetto, ore, saldo } from "@/lib/ore";

// Titolo fisso: leggere il nome dal database bloccherebbe la pagina istantanea.
export const metadata = { title: "Pacchetto ore" };

export default function PaginaPacchetto({ params }: PageProps<"/ore/[id]">) {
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

async function Contenuto({ params }: { params: PageProps<"/ore/[id]">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const dati = await schedaPacchetto(Number(id));
  if (!dati) notFound();
  const { oggi, pacchetto: p, pacchetti, attivita, servizi } = dati;
  const s = saldo(p, p.usati, oggi);

  return (
    <>
      <div className="testa">
        <div>
          <span className="sopra">
            <Link href="/ore" className="link">
              Ore
            </Link>
            {" · "}
            <Link href={`/clienti/${p.clienteId}`} className="link">
              {p.nomeCliente}
            </Link>
          </span>
          <h1>Pacchetto {nomePacchetto(p)}</h1>
        </div>
        <div className="azioni">
          <a href={`/ore/${p.id}/csv`} className="testuale">
            CSV
          </a>
          {p.chiuso ? (
            <PulsanteAzione azione={chiudiPacchetto.bind(null, p.id, false)} etichetta="Riapri" fatto="Riaperto" />
          ) : (
            <PulsanteAzione azione={chiudiPacchetto.bind(null, p.id, true)} etichetta="Chiudi" fatto="Chiuso" />
          )}
          <Link href={`/ore/${p.id}/modifica`} className="pulsante">
            Modifica
          </Link>
        </div>
      </div>

      <BloccoOre
        clienteId={p.clienteId}
        pacchetti={pacchetti}
        attivita={attivita}
        servizi={opzioniSiti(
          servizi,
          sitoDi,
          attivita.map((a) => a.servizioId),
        )}
        oggi={oggi}
        fisso={p.id}
      />

      <dl className="dati">
        <div>
          <dt>Prezzo</dt>
          <dd>
            {p.prezzoCentesimi !== null ? euro(p.prezzoCentesimi) : "—"}
            {p.prezzoCentesimi ? <span className="t2"> · {euro(Math.round(p.prezzoCentesimi / (p.minuti / 60)))} l&apos;ora</span> : null}
          </dd>
        </div>
        <div>
          <dt>Comprato il</dt>
          <dd>{dataBreve(p.acquistato)}</dd>
        </div>
        <div>
          <dt>Scadenza</dt>
          <dd className={p.scadenza && p.scadenza < oggi && !p.chiuso ? "rosso" : undefined}>
            {p.scadenza ? dataBreve(p.scadenza) : "Non scade"}
          </dd>
        </div>
        <div>
          <dt>Fattura</dt>
          <dd>
            {p.fatturaId ? (
              <Link href={`/fatture/${p.fatturaId}`} className="link">
                n. {p.numeroFattura ?? "—"} del {dataBreve(p.dataFattura)}
              </Link>
            ) : (
              "—"
            )}
          </dd>
        </div>
        {p.chiuso ? (
          <div>
            <dt>Chiuso il</dt>
            <dd>
              {dataBreve(p.chiuso)}
              {s.inPiu > 0 ? <span className="t2"> · {ore(s.inPiu)} h in più</span> : null}
            </dd>
          </div>
        ) : null}
        {p.note ? (
          <div className="largo">
            <dt>Note</dt>
            <dd className="note">{p.note}</dd>
          </div>
        ) : null}
      </dl>
    </>
  );
}
