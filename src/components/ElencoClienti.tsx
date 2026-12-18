"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";

import { dataBreve } from "@/lib/date";
import { euro } from "@/lib/importi";

import { DaVerificare } from "./pezzi";

export interface RigaCliente {
  id: number;
  nome: string;
  referente: string | null;
  email: string | null;
  interno: boolean;
  servizi: number;
  fatturoAnno: number;
  prossimaFattura: string | null;
  daFatturare: number;
  daFatturareQuanti: number;
  scaduti: number;
  daVerificare: boolean;
  daVerificareServizi: number;
  fatturatoRecente: number;
}

function normalizza(t: string) {
  return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function ElencoClienti({ clienti, annoScorso }: { clienti: RigaCliente[]; annoScorso: number }) {
  const [cerca, segna] = useState("");
  const [soloConServizi, segnaSolo] = useState(true);
  const q = normalizza(useDeferredValue(cerca));
  const elenco = clienti.filter(
    (c) =>
      (!soloConServizi || c.servizi > 0 || q) &&
      (!q || normalizza([c.nome, c.referente, c.email].filter(Boolean).join(" ")).includes(q)),
  );
  return (
    <>
      <div className="filtri">
        <input
          type="search"
          className="campo cerca"
          placeholder="Cerca un cliente"
          value={cerca}
          onChange={(e) => segna(e.target.value)}
          aria-label="Cerca un cliente"
        />
        <label className="spunta t2">
          <input type="checkbox" checked={soloConServizi} onChange={(e) => segnaSolo(e.target.checked)} />
          Solo con servizi attivi
        </label>
      </div>
      {elenco.length === 0 ? (
        <p className="vuoto">Nessun cliente.</p>
      ) : (
        <div className="tabella-contenitore">
          <table className="tabella a-elenco">
            <thead>
              <tr>
                <th>Cliente</th>
                <th className="num">Servizi</th>
                <th className="num">Fatturo all&apos;anno</th>
                <th>Prossima fattura</th>
                <th className="num">Da fatturare</th>
                <th className="num">Fatturato dal {annoScorso}</th>
              </tr>
            </thead>
            <tbody>
              {elenco.map((c) => (
                <tr key={c.id}>
                  <td className="principale">
                    <Link href={`/clienti/${c.id}`}>{c.nome}</Link>
                    <span className="sotto">
                      {c.referente ?? c.email ?? ""}{" "}
                      {c.daVerificareServizi > 0 ? (
                        <span className="segno-verifica">{c.daVerificareServizi} da verificare</span>
                      ) : (
                        <DaVerificare si={c.daVerificare} />
                      )}
                    </span>
                  </td>
                  <td className="num" data-etichetta="Servizi">
                    {c.servizi || <span className="t3">0</span>}
                  </td>
                  <td className="num lato">
                    {c.interno ? (
                      <span className="t3">tuo</span>
                    ) : c.fatturoAnno ? (
                      euro(c.fatturoAnno)
                    ) : (
                      <span className="t3">—</span>
                    )}
                  </td>
                  <td data-etichetta="Prossima fattura">
                    {dataBreve(c.prossimaFattura)}
                    {c.scaduti > 0 ? (
                      <span className="sotto rosso">{c.scaduti === 1 ? "1 scaduto" : `${c.scaduti} scaduti`}</span>
                    ) : null}
                  </td>
                  <td className="num" data-etichetta="Da fatturare">
                    {c.daFatturareQuanti > 0 ? euro(c.daFatturare) : ""}
                  </td>
                  <td className="num" data-etichetta="Fatturato">
                    {c.fatturatoRecente ? euro(c.fatturatoRecente) : <span className="t3">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
