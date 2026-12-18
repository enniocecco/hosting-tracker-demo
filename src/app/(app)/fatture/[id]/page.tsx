import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { CollegaRiga } from "@/components/CollegaRiga";
import { fattura } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { dataBreve } from "@/lib/date";
import { TIPI_SERVIZIO } from "@/lib/etichette";
import { euro } from "@/lib/importi";

// Titolo fisso: leggere il nome dal database bloccherebbe la pagina istantanea.
export const metadata = { title: "Fattura" };

export default function PaginaFattura({ params }: PageProps<"/fatture/[id]">) {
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

async function Contenuto({ params }: { params: PageProps<"/fatture/[id]">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const dati = await fattura(Number(id));
  if (!dati) notFound();
  const { fattura: f, nomeCliente, righe, serviziCliente } = dati;
  const servizi = serviziCliente.map((s) => ({ ...s, tipo: TIPI_SERVIZIO[s.tipo] }));

  return (
    <>
      <div className="testa">
        <div>
          <span className="sopra">
            <Link href="/fatture" className="link">
              Fatture
            </Link>
            {" · "}
            {f.clienteId ? (
              <Link href={`/clienti/${f.clienteId}`} className="link">
                {nomeCliente}
              </Link>
            ) : (
              (f.nomeCliente ?? "Cliente sconosciuto")
            )}
          </span>
          <h1>
            {f.numero ? `Fattura n. ${f.numero}` : "Fattura"} del {dataBreve(f.data)}
          </h1>
        </div>
      </div>

      <dl className="dati">
        <div>
          <dt>Netto</dt>
          <dd>{euro(f.totaleNettoCentesimi)}</dd>
        </div>
        <div>
          <dt>Lordo</dt>
          <dd>{euro(f.totaleLordoCentesimi)}</dd>
        </div>
        <div>
          <dt>Incasso</dt>
          <dd>{f.incassata ? `Incassata${f.dataIncasso ? ` il ${dataBreve(f.dataIncasso)}` : ""}` : "Da incassare"}</dd>
        </div>
        <div>
          <dt>Id su Fatture in Cloud</dt>
          <dd>{f.ficId}</dd>
        </div>
      </dl>

      <section className="sezione">
        <div className="testa-sezione">
          <h2>Righe · {righe.length}</h2>
          <span className="t3">Le fatture arrivano da Fatture in Cloud: qui si collegano le righe ai servizi.</span>
        </div>
        <table className="tabella a-elenco">
          <thead>
            <tr>
              <th>Descrizione</th>
              <th className="num">Quantità</th>
              <th className="num">Importo</th>
              <th>Servizio</th>
            </tr>
          </thead>
          <tbody>
            {righe.map((r) => (
              <tr key={r.id}>
                <td className="principale testo-lungo" style={{ fontWeight: 400 }}>
                  {r.descrizione || <span className="t3">Senza descrizione</span>}
                </td>
                <td className="num" data-etichetta="Quantità">
                  {r.quantita.toLocaleString("it-IT")}
                </td>
                <td className="num lato">{euro(r.importo)}</td>
                <td>
                  {f.clienteId ? (
                    <CollegaRiga rigaId={r.id} servizioId={r.servizioId} servizi={servizi} />
                  ) : r.servizioId ? (
                    <Link className="link" href={`/servizi/${r.servizioId}`}>
                      {r.nomeServizio}
                    </Link>
                  ) : (
                    <span className="t3">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
