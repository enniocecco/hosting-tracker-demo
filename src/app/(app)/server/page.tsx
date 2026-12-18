import Link from "next/link";
import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { DaVerificare, Importo, Scadenza } from "@/components/pezzi";
import { tuttiIServer, tuttiIServizi } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { dataBreve, oggiIso } from "@/lib/date";
import { STATI_SERVER, TIPI_SERVER } from "@/lib/etichette";
import { spazio } from "@/lib/importi";

export const metadata = { title: "Server" };

export default function PaginaServer() {
  return (
    <>
      <div className="testa">
        <h1>Server</h1>
        <div className="azioni">
          <Link href="/server/nuovo" className="pulsante primo">
            Nuovo server
          </Link>
        </div>
      </div>
      <Suspense fallback={<Attesa righe={6} />}>
        <Contenuto />
      </Suspense>
    </>
  );
}

async function Contenuto() {
  await richiediAccesso();
  const oggi = oggiIso();
  const [elenco, servizi] = await Promise.all([tuttiIServer(oggi), tuttiIServizi(oggi)]);
  if (elenco.length === 0) return <p className="vuoto">Nessun server.</p>;
  return (
    <div className="tabella-contenitore">
      <table className="tabella a-elenco">
        <thead>
          <tr>
            <th>Server</th>
            <th>Fornitore</th>
            <th>Tipo</th>
            <th className="num">Siti</th>
            <th className="num">Spazio usato</th>
            <th>Rinnovo</th>
            <th className="num">Costo</th>
          </tr>
        </thead>
        <tbody>
          {elenco.map((s) => {
            const ospitati = servizi.filter((x) => x.serverId === s.id && x.statoVero !== "disdetto");
            const usato = ospitati.reduce((somma, x) => somma + (x.spazioUsatoMb ?? 0), 0);
            return (
              <tr key={s.id}>
                <td className="principale">
                  <Link href={`/server/${s.id}`}>{s.nome}</Link>
                  <span className="sotto">
                    <span className="mono">{s.ip}</span>
                    {s.stato !== "attivo" ? (
                      <>
                        {" · "}
                        {STATI_SERVER[s.stato]}
                        {s.dismissione ? ` il ${dataBreve(s.dismissione)}` : ""}
                      </>
                    ) : null}{" "}
                    <DaVerificare si={s.daVerificare} />
                  </span>
                </td>
                <td>{s.nomeFornitore ?? <span className="t3">—</span>}</td>
                <td data-etichetta="Tipo">{TIPI_SERVER[s.tipo]}</td>
                <td className="num" data-etichetta="Siti">
                  {ospitati.filter((x) => x.tipo === "hosting").length}
                </td>
                <td className="num" data-etichetta="Spazio">
                  {usato ? spazio(usato) : <span className="t3">—</span>}
                  {s.discoGb ? <span className="sotto">su {s.discoGb} GB</span> : null}
                </td>
                <td className="lato">
                  <Scadenza data={s.scadenza} oggi={oggi} stato={s.stato === "dismesso" ? "disdetto" : "attivo"} />
                </td>
                <td className="num lato">
                  <Importo centesimi={s.costoCentesimi} ciclo={s.costoCiclo} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
