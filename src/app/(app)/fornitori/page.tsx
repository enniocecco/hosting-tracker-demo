import Link from "next/link";
import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { elencoFornitori } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";

export const metadata = { title: "Fornitori" };

export default function PaginaFornitori() {
  return (
    <>
      <div className="testa">
        <h1>Fornitori</h1>
        <div className="azioni">
          <Link href="/fornitori/nuovo" className="pulsante primo">
            Nuovo fornitore
          </Link>
        </div>
      </div>
      <Suspense fallback={<Attesa righe={10} />}>
        <Contenuto />
      </Suspense>
    </>
  );
}

async function Contenuto() {
  await richiediAccesso();
  const elenco = await elencoFornitori();
  if (elenco.length === 0) return <p className="vuoto">Nessun fornitore.</p>;
  return (
    <div className="tabella-contenitore">
      <table className="tabella a-elenco">
        <thead>
          <tr>
            <th>Fornitore</th>
            <th>Ho un account qui</th>
            <th>Pannello</th>
            <th className="num">Servizi</th>
            <th className="num">Domini</th>
            <th className="num">Server</th>
          </tr>
        </thead>
        <tbody>
          {elenco.map((f) => (
            <tr key={f.id}>
              <td className="principale">
                <Link href={`/fornitori/${f.id}`}>{f.nome}</Link>
                {f.categoria ? <span className="sotto">{f.categoria}</span> : null}
              </td>
              <td data-etichetta="Account mio" className={f.mioAccount ? undefined : "vuota"}>
                {f.mioAccount ? "Sì" : <span className="t3">—</span>}
              </td>
              <td className={f.pannello ? undefined : "vuota"}>
                {f.pannello ? (
                  <a className="link" href={f.pannello} target="_blank" rel="noreferrer noopener">
                    {f.pannello.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </a>
                ) : (
                  <span className="t3">—</span>
                )}
              </td>
              <td className="num lato">
                {f.servizi ? <Link className="link" href={`/servizi?fornitore=${f.id}`}>{f.servizi}</Link> : <span className="t3">0</span>}
              </td>
              <td className="num" data-etichetta="Domini">
                {f.domini || <span className="t3">0</span>}
              </td>
              <td className="num" data-etichetta="Server">
                {f.server || <span className="t3">0</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
