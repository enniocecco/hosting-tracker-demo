"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";

import { dataBreve } from "@/lib/date";
import { euro } from "@/lib/importi";

export interface RigaElencoFattura {
  id: number;
  numero: string | null;
  data: string;
  clienteId: number | null;
  nomeCliente: string | null;
  totaleNetto: number;
  incassata: boolean;
  righe: number;
  collegate: number;
}

export function ElencoFatture({ fatture }: { fatture: RigaElencoFattura[] }) {
  const anni = [...new Set(fatture.map((f) => f.data.slice(0, 4)))].sort().reverse();
  const [anno, segnaAnno] = useState(anni[0] ?? "");
  const [cerca, segnaCerca] = useState("");
  const q = useDeferredValue(cerca).toLowerCase().trim();
  const elenco = fatture.filter(
    (f) =>
      (!anno || f.data.startsWith(anno)) &&
      (!q || `${f.numero ?? ""} ${f.nomeCliente ?? ""}`.toLowerCase().includes(q)),
  );
  const totale = elenco.reduce((s, f) => s + f.totaleNetto, 0);

  return (
    <>
      <div className="filtri">
        <input
          type="search"
          className="campo cerca"
          placeholder="Cerca numero o cliente"
          value={cerca}
          onChange={(e) => segnaCerca(e.target.value)}
          aria-label="Cerca una fattura"
        />
        <select className="selezione" value={anno} onChange={(e) => segnaAnno(e.target.value)} aria-label="Anno">
          <option value="">Tutti gli anni</option>
          {anni.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
      <p className="t2" style={{ marginBottom: 6 }}>
        {elenco.length === 1 ? "1 fattura" : `${elenco.length} fatture`} · {euro(totale)} netti
      </p>
      {elenco.length === 0 ? (
        <p className="vuoto">Nessuna fattura.</p>
      ) : (
        <div className="tabella-contenitore">
          <table className="tabella a-elenco">
            <thead>
              <tr>
                <th>Numero</th>
                <th>Data</th>
                <th>Cliente</th>
                <th>Righe collegate</th>
                <th>Incasso</th>
                <th className="num">Netto</th>
              </tr>
            </thead>
            <tbody>
              {elenco.map((f) => (
                <tr key={f.id}>
                  <td className="principale nowrap">
                    <Link href={`/fatture/${f.id}`}>{f.numero ? `N. ${f.numero}` : "Senza numero"}</Link>
                  </td>
                  <td className="lato">{dataBreve(f.data)}</td>
                  <td>
                    {f.clienteId ? <Link href={`/clienti/${f.clienteId}`}>{f.nomeCliente}</Link> : (f.nomeCliente ?? <span className="t3">—</span>)}
                  </td>
                  <td data-etichetta="Righe collegate">
                    {f.collegate} di {f.righe}
                  </td>
                  <td>{f.incassata ? <span className="t2">Incassata</span> : "Da incassare"}</td>
                  <td className="num lato">{euro(f.totaleNetto)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
