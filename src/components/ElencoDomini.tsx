"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";

import type { Fatturazione, Pagatore, Parte, StatoServizio } from "@/db/schema";
import { aggiungiGiorni } from "@/lib/date";
import { CORTE, GESTIONE, PAGA } from "@/lib/etichette";

import { DaVerificare, Scadenza } from "./pezzi";

export interface RigaDominio {
  id: number;
  nome: string;
  clienteId: number | null;
  nomeCliente: string | null;
  registrar: string | null;
  account: Parte | null;
  accountNome: string | null;
  gestione: Parte | null;
  pagaFornitore: Pagatore | null;
  fatturazione: Fatturazione | null;
  /** «nell'hosting» */
  compresoIn: string | null;
  scadenza: string | null;
  statoVero: StatoServizio;
  nameserver: string | null;
  dnsPresso: string | null;
  ipSito: string | null;
  ip: string | null;
  /** Quello che il record A dice fra parentesi: «Cloudflare», «server Hetzner»… */
  ipDove: string | null;
  sitoSu: string | null;
  postaPresso: string | null;
  mx: string | null;
  hostingSu: string | null;
  hostingId: number | null;
  daVerificare: boolean;
}

const ACCOUNT_CORTO: Record<Parte, string> = { io: "account tuo", cliente: "account del cliente", altri: "account di altri" };

function normalizza(t: string) {
  return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function ElencoDomini({ domini, oggi }: { domini: RigaDominio[]; oggi: string }) {
  const [cerca, segna] = useState("");
  const [registrar, segnaRegistrar] = useState("");
  const [gestione, segnaGestione] = useState("");
  const [entro, segnaEntro] = useState("");
  const [senzaCliente, segnaSenzaCliente] = useState(false);
  const q = normalizza(useDeferredValue(cerca).trim());
  const registrar_ = [...new Set(domini.map((d) => d.registrar).filter((r): r is string => !!r))].sort((a, b) =>
    a.localeCompare(b),
  );
  const limite = /^\d+$/.test(entro) ? aggiungiGiorni(oggi, Number(entro)) : null;
  const elenco = domini.filter(
    (d) =>
      (!registrar || d.registrar === registrar) &&
      (!gestione || (gestione === "nessuno" ? d.gestione === null : d.gestione === gestione)) &&
      (!senzaCliente || d.clienteId === null) &&
      (entro !== "scaduti" || d.statoVero === "scaduto") &&
      (!limite || (d.scadenza !== null && d.scadenza >= oggi && d.scadenza <= limite && d.statoVero !== "disdetto")) &&
      (!q ||
        normalizza(
          [d.nome, d.nomeCliente, d.registrar, d.dnsPresso, d.ipSito, d.postaPresso, d.hostingSu].filter(Boolean).join(" "),
        ).includes(q)),
  );
  const attivi = elenco.filter((d) => d.statoVero !== "disdetto");
  const disdetti = elenco.filter((d) => d.statoVero === "disdetto");

  const riga = (d: RigaDominio) => (
    <tr key={d.id} className={d.statoVero === "disdetto" ? "spento" : undefined}>
      <td className="principale">
        <Link href={`/servizi/${d.id}`}>{d.nome}</Link>
        <span className="sotto">
          {d.nomeCliente ?? "Senza cliente"} <DaVerificare si={d.daVerificare} />
        </span>
      </td>
      <td data-etichetta="Registrar">
        {d.registrar ?? <span className="t3">—</span>}
        {d.account ? (
          <span className="sotto">{d.account === "altri" && d.accountNome ? `account di ${d.accountNome}` : ACCOUNT_CORTO[d.account]}</span>
        ) : null}
      </td>
      <td className="lato">
        <Scadenza data={d.scadenza} oggi={oggi} stato={d.statoVero} />
      </td>
      <td data-etichetta="Gestisce">
        {d.gestione ? GESTIONE[d.gestione] : <span className="t3">—</span>}
        {d.pagaFornitore ? <span className="sotto">paga: {PAGA[d.pagaFornitore].toLowerCase()}</span> : null}
      </td>
      <td data-etichetta="Fatturo">
        {d.fatturazione ? CORTE.fatturazione[d.fatturazione] : <span className="t3">—</span>}
        {d.fatturazione === "compreso" && d.compresoIn ? <span className="sotto">{d.compresoIn}</span> : null}
      </td>
      <td data-etichetta="DNS" title={d.nameserver ?? undefined}>
        {d.dnsPresso ?? <span className="t3">—</span>}
      </td>
      <td data-etichetta="Sito" title={d.ipSito ?? undefined}>
        {d.sitoSu ?? d.ipDove ?? (d.ip ? <span className="mono">{d.ip}</span> : <span className="t3">—</span>)}
        {d.hostingSu && d.hostingSu !== d.sitoSu ? <span className="sotto">hosting su {d.hostingSu}</span> : null}
      </td>
      <td data-etichetta="Posta" title={d.mx ?? undefined}>
        {d.postaPresso ?? <span className="t3">—</span>}
      </td>
    </tr>
  );

  return (
    <>
      <div className="filtri">
        <input
          type="search"
          className="campo cerca"
          placeholder="Cerca dominio, cliente, registrar…"
          value={cerca}
          onChange={(e) => segna(e.target.value)}
          aria-label="Cerca un dominio"
        />
        <select className="selezione" value={registrar} onChange={(e) => segnaRegistrar(e.target.value)} aria-label="Registrar">
          <option value="">Tutti i registrar</option>
          {registrar_.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select className="selezione" value={gestione} onChange={(e) => segnaGestione(e.target.value)} aria-label="Chi lo gestisce">
          <option value="">Chi lo gestisce: tutti</option>
          {Object.entries(GESTIONE).map(([v, n]) => (
            <option key={v} value={v}>
              Lo gestisce: {n.toLowerCase()}
            </option>
          ))}
          <option value="nessuno">Chi lo gestisce: da verificare</option>
        </select>
        <select className="selezione" value={entro} onChange={(e) => segnaEntro(e.target.value)} aria-label="Scadenza">
          <option value="">Qualsiasi scadenza</option>
          <option value="30">Scade entro 30 giorni</option>
          <option value="60">Scade entro 60 giorni</option>
          <option value="90">Scade entro 90 giorni</option>
          <option value="scaduti">Scaduti</option>
        </select>
        <label className="spunta t2">
          <input type="checkbox" checked={senzaCliente} onChange={(e) => segnaSenzaCliente(e.target.checked)} />
          Senza cliente
        </label>
      </div>
      {elenco.length === 0 ? (
        <p className="vuoto">Nessun dominio.</p>
      ) : (
        <div className="tabella-contenitore">
          <table className="tabella a-elenco">
            <thead>
              <tr>
                <th>Dominio</th>
                <th>Registrar · account</th>
                <th>Scade</th>
                <th>Gestisce · paga</th>
                <th>Fatturo</th>
                <th>DNS</th>
                <th>Sito</th>
                <th>Posta</th>
              </tr>
            </thead>
            <tbody>{attivi.map(riga)}</tbody>
            {disdetti.length > 0 ? (
              <tbody>
                <tr className="sito">
                  <td colSpan={8}>Disdetti · {disdetti.length}</td>
                </tr>
                {disdetti.map(riga)}
              </tbody>
            ) : null}
          </table>
        </div>
      )}
    </>
  );
}
