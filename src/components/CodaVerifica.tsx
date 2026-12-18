"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState, useTransition } from "react";

import { confermaMolti, type Scelte } from "@/actions/servizi";
import type { Ciclo, Fatturazione, Pagatore, TipoServizio } from "@/db/schema";
import { CORTE, NOMI_CICLI, TIPI_SERVIZIO, voci } from "@/lib/etichette";
import { importoECiclo, importoPerCampo } from "@/lib/importi";
import { valeCosto, valePrezzo } from "@/lib/visibili";

type Campo = "gestione" | "account" | "pagaFornitore" | "fatturazione";
const CAMPI: readonly [Campo, string][] = [
  ["gestione", "Chi lo gestisce"],
  ["account", "Su che account"],
  ["pagaFornitore", "Paga il fornitore"],
  ["fatturazione", "Lo fatturo"],
];

/**
 * Nella coda gli importi si chiedono dopo la scelta: quanto fatturo con «Lo fatturo: Sì»,
 * il costo con «Paga il fornitore: Io». Le regole sono quelle del modulo (lib/visibili).
 */
const chiediPrezzo = (fatturazione: string | null) =>
  fatturazione !== null && valePrezzo({ fatturazione: fatturazione as Fatturazione });
const chiediCosto = (paga: string | null) => paga !== null && valeCosto({ pagaFornitore: paga as Pagatore });

/** Le cose dell'utente: le gestisce lui, sul suo account, paga lui, non le fattura. */
const PER_ME: Record<Campo, string> = { gestione: "io", account: "io", pagaFornitore: "io", fatturazione: "no" };

interface Proposta {
  valore: string | null;
  daDove: string | null;
  ipotesi: boolean;
}

export interface RigaCoda {
  id: number;
  nome: string;
  tipo: TipoServizio;
  /** «Dominio · Cliente · Register.it · scade 26/01/2027» */
  descrizione: string;
  disdetto: boolean;
  clienteId: number | null;
  nomeCliente: string | null;
  dove: string | null;
  proposte: Record<Campo, Proposta>;
  compresoInId: number | null;
  prezzoCentesimi: number | null;
  prezzoCiclo: Ciclo | null;
  costoCentesimi: number | null;
  costoCiclo: Ciclo | null;
  /** Per un servizio senza cliente: un cliente dal nome simile. */
  clienteProposto: number | null;
  /** Altre cose da guardare: «Non fatturato dal 2023». */
  controlli: string[];
}

type Opzione = readonly [number, string];

/** Gli importi come si scrivono nei campi: «150», «1.500,50». */
type Importi = Partial<Record<"prezzo" | "prezzoCiclo" | "costo" | "costoCiclo", string>>;

interface SceltaRiga extends Importi {
  campi: Partial<Record<Campo, string | null>>;
  compresoInId?: number | null;
  /** "" nessuno, "mio", oppure l'id del cliente. */
  cliente?: string;
}

/** Un importo e ogni quanto, piccoli, sotto i pulsanti. Invio conferma. */
function CampiImporto({
  etichetta,
  importo,
  ciclo,
  cambiaImporto,
  cambiaCiclo,
  invio,
}: {
  etichetta: string;
  importo: string;
  ciclo: string;
  cambiaImporto: (v: string) => void;
  cambiaCiclo: (v: string) => void;
  invio?: () => void;
}) {
  return (
    <span className="importo-coda">
      <input
        className="campo piccolo"
        inputMode="decimal"
        placeholder={etichetta}
        aria-label={etichetta}
        value={importo}
        onChange={(e) => cambiaImporto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && invio) {
            e.preventDefault();
            invio();
          }
        }}
      />
      <select
        className="selezione piccola"
        aria-label={`${etichetta}: ogni quanto`}
        value={ciclo}
        onChange={(e) => cambiaCiclo(e.target.value)}
      >
        <option value="">Ogni quanto</option>
        {voci(NOMI_CICLI).map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Lo stesso importo per tutte le righe scelte, o solo il ciclo se l'importo è vuoto. */
function importoDiGruppo(
  testo: string | undefined,
  ciclo: string | undefined,
  proprio: number | null | undefined,
): { centesimi: number | null; ciclo: string | null } | null {
  if (testo?.trim()) {
    const letto = importoECiclo(testo, ciclo);
    if ("errore" in letto) throw new Error(letto.errore);
    return letto;
  }
  if (ciclo && proprio !== null && proprio !== undefined) return { centesimi: proprio, ciclo };
  return null;
}

function normalizza(t: string) {
  return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function Pulsanti({
  campo,
  valore,
  cambia,
  etichetta,
}: {
  campo: Campo;
  valore: string | null;
  cambia: (v: string | null) => void;
  etichetta: string;
}) {
  return (
    <span className="scelte" role="group" aria-label={etichetta}>
      {voci(CORTE[campo] as Record<string, string>).map(([v, n]) => (
        <button key={v} type="button" aria-pressed={valore === v} onClick={() => cambia(valore === v ? null : v)}>
          {n}
        </button>
      ))}
    </span>
  );
}

export function CodaVerifica({
  righe,
  clienti,
  compresoIn,
  oggiConfermati,
  clienteIniziale,
  prima,
}: {
  righe: RigaCoda[];
  clienti: readonly Opzione[];
  compresoIn: Record<number, [number, string][]>;
  oggiConfermati: number;
  clienteIniziale: number | null;
  /** Sopra la coda dei servizi: i pacchetti ore da confermare. */
  prima?: React.ReactNode;
}) {
  const [scelte, segnaScelte] = useState<Record<number, SceltaRiga>>({});
  const [scelti, segnaScelti] = useState<Set<number>>(new Set());
  const [barra, segnaBarra] = useState<SceltaRiga>({ campi: {} });
  const [fatti, segnaFatti] = useState<Set<number>>(new Set());
  const [errore, segnaErrore] = useState<string | null>(null);
  const [inCorso, avvia] = useTransition();

  const [cerca, segnaCerca] = useState("");
  const [cliente, segnaCliente] = useState(clienteIniziale ? String(clienteIniziale) : "");
  const [tipo, segnaTipo] = useState("");
  const [dove, segnaDove] = useState("");
  const [ordine, segnaOrdine] = useState<"compilati" | "cliente" | "nome">("compilati");
  const [disdetti, segnaDisdetti] = useState(false);
  const q = normalizza(useDeferredValue(cerca));

  const clienteDi = (r: RigaCoda): string =>
    scelte[r.id]?.cliente ?? (r.clienteProposto ? String(r.clienteProposto) : "");
  const valore = (r: RigaCoda, campo: Campo): string | null => {
    const scelto = scelte[r.id]?.campi[campo];
    if (scelto !== undefined) return scelto;
    if (r.clienteId === null && clienteDi(r) === "mio") return PER_ME[campo];
    return r.proposte[campo].valore;
  };
  const clienteEffettivo = (r: RigaCoda): number | null =>
    r.clienteId ?? (/^\d+$/.test(clienteDi(r)) ? Number(clienteDi(r)) : null);
  const compresoDi = (r: RigaCoda) =>
    scelte[r.id]?.compresoInId !== undefined ? scelte[r.id].compresoInId! : r.compresoInId;
  const opzioniCompreso = (r: RigaCoda) =>
    (compresoIn[clienteEffettivo(r) ?? -1] ?? []).filter(([id]) => id !== r.id);

  const cambia = (id: number, modifica: (s: SceltaRiga) => SceltaRiga) =>
    segnaScelte((tutte) => ({ ...tutte, [id]: modifica(tutte[id] ?? { campi: {} }) }));
  const prezzoDi = (r: RigaCoda) => scelte[r.id]?.prezzo ?? importoPerCampo(r.prezzoCentesimi);
  const prezzoCicloDi = (r: RigaCoda) => scelte[r.id]?.prezzoCiclo ?? r.prezzoCiclo ?? "";
  const costoDi = (r: RigaCoda) => scelte[r.id]?.costo ?? importoPerCampo(r.costoCentesimi);
  const costoCicloDi = (r: RigaCoda) => scelte[r.id]?.costoCiclo ?? r.costoCiclo ?? "";

  const rimaste = righe.filter((r) => !fatti.has(r.id));
  const elencoDove = useMemo(
    () => [...new Set(righe.map((r) => r.dove).filter((d): d is string => !!d))].sort((a, b) => a.localeCompare(b)),
    [righe],
  );
  const clientiInCoda = useMemo(() => {
    const ids = new Set(righe.map((r) => r.clienteId));
    return clienti.filter(([id]) => ids.has(id));
  }, [righe, clienti]);

  const compilati = (r: RigaCoda) => CAMPI.filter(([c]) => valore(r, c) !== null).length;
  const visibili = rimaste
    .filter(
      (r) =>
        (disdetti || !r.disdetto) &&
        (!cliente || (cliente === "nessuno" ? r.clienteId === null : String(r.clienteId) === cliente)) &&
        (!tipo || r.tipo === tipo) &&
        (!dove || r.dove === dove) &&
        (!q || normalizza(`${r.nome} ${r.nomeCliente ?? ""}`).includes(q)),
    )
    .sort(
      (a, b) =>
        (ordine === "compilati" ? compilati(b) - compilati(a) : 0) ||
        (ordine !== "nome" ? (a.nomeCliente ?? "~").localeCompare(b.nomeCliente ?? "~") : 0) ||
        a.nome.localeCompare(b.nome),
    );
  const sceltiVisibili = visibili.filter((r) => scelti.has(r.id));

  function scelteDi(r: RigaCoda): Scelte {
    const v = (c: Campo) => valore(r, c) ?? undefined;
    const fatturazione = v("fatturazione");
    const s: Scelte = {
      gestione: v("gestione"),
      account: v("account"),
      pagaFornitore: v("pagaFornitore"),
      fatturazione,
    };
    if (fatturazione === "compreso") s.compresoInId = compresoDi(r) ?? undefined;
    // Quanto fatturo, se lo fatturo; quanto costa, se il fornitore lo pago io.
    if (chiediPrezzo(fatturazione ?? null)) {
      const p = importoECiclo(prezzoDi(r), prezzoCicloDi(r));
      if ("errore" in p) throw new Error(`${r.nome}, quanto fatturo: ${p.errore.toLowerCase()}`);
      s.prezzoCentesimi = p.centesimi;
      s.prezzoCiclo = p.ciclo;
    }
    if (chiediCosto(v("pagaFornitore") ?? null)) {
      const c = importoECiclo(costoDi(r), costoCicloDi(r));
      if ("errore" in c) throw new Error(`${r.nome}, costo per me: ${c.errore.toLowerCase()}`);
      s.costoCentesimi = c.centesimi;
      s.costoCiclo = c.ciclo;
    }
    if (r.clienteId === null) {
      const c = clienteDi(r);
      if (c === "mio") s.mio = true;
      else if (c) s.clienteId = Number(c);
    }
    return s;
  }

  /** Le scelte si leggono qui: un importo scritto male ferma tutto e lo dice. */
  function salva(prepara: () => { ids: number[]; scelte: Scelte }[]) {
    segnaErrore(null);
    let gruppi: { ids: number[]; scelte: Scelte }[];
    try {
      gruppi = prepara();
    } catch (e) {
      segnaErrore(e instanceof Error ? e.message : "Controlla gli importi.");
      return;
    }
    avvia(async () => {
      const esito = await confermaMolti(gruppi);
      if (esito?.errore) {
        segnaErrore(esito.errore);
        return;
      }
      const ids = gruppi.flatMap((g) => g.ids);
      segnaFatti((prima) => new Set([...prima, ...ids]));
      segnaScelti((prima) => new Set([...prima].filter((id) => !ids.includes(id))));
    });
  }

  function gruppiDaApplicare() {
    const perScelte = new Map<string, { ids: number[]; scelte: Scelte }>();
    for (const r of sceltiVisibili) {
      const s: Scelte = { ...scelteDi(r) };
      for (const [c] of CAMPI) if (barra.campi[c] !== undefined && barra.campi[c] !== null) s[c] = barra.campi[c];
      if (s.fatturazione === "compreso" && barra.compresoInId) s.compresoInId = barra.compresoInId;
      if (s.fatturazione !== "compreso") delete s.compresoInId;
      const prezzo = importoDiGruppo(barra.prezzo, barra.prezzoCiclo, s.prezzoCentesimi ?? r.prezzoCentesimi);
      if (prezzo) [s.prezzoCentesimi, s.prezzoCiclo] = [prezzo.centesimi, prezzo.ciclo];
      const costo = importoDiGruppo(barra.costo, barra.costoCiclo, s.costoCentesimi ?? r.costoCentesimi);
      if (costo) [s.costoCentesimi, s.costoCiclo] = [costo.centesimi, costo.ciclo];
      const chiave = JSON.stringify(s);
      const gruppo = perScelte.get(chiave) ?? { ids: [], scelte: s };
      gruppo.ids.push(r.id);
      perScelte.set(chiave, gruppo);
    }
    return [...perScelte.values()];
  }

  function applicaAiScelti() {
    salva(gruppiDaApplicare);
    segnaBarra({ campi: {} });
  }

  // Il «compreso in» per il gruppo si sceglie solo se i servizi sono di un cliente solo.
  const clientiScelti = new Set(sceltiVisibili.map(clienteEffettivo));
  const clienteGruppo = clientiScelti.size === 1 ? [...clientiScelti][0] : null;
  const tuttiScelti = visibili.length > 0 && sceltiVisibili.length === visibili.length;
  // Gli importi per il gruppo compaiono quando servono: lo fatturo sì, il fornitore lo pago io.
  const tutteCosi = (campo: Campo, v: string) =>
    barra.campi[campo] === v || (sceltiVisibili.length > 0 && sceltiVisibili.every((r) => valore(r, campo) === v));
  const prezzoInBarra = tutteCosi("fatturazione", "si");
  const costoInBarra = tutteCosi("pagaFornitore", "io");

  return (
    <>
      <div className="testa">
        <h1>Da verificare · {rimaste.length}</h1>
        <span className="t2">{oggiConfermati} confermati oggi</span>
      </div>

      {prima}

      <div className="filtri">
        <input
          type="search"
          className="campo cerca"
          placeholder="Cerca nome o cliente"
          aria-label="Cerca nome o cliente"
          value={cerca}
          onChange={(e) => segnaCerca(e.target.value)}
        />
        <select className="selezione" aria-label="Cliente" value={cliente} onChange={(e) => segnaCliente(e.target.value)}>
          <option value="">Tutti i clienti</option>
          <option value="nessuno">Senza cliente</option>
          {clientiInCoda.map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
        </select>
        <select className="selezione" aria-label="Tipo" value={tipo} onChange={(e) => segnaTipo(e.target.value)}>
          <option value="">Tutti i tipi</option>
          {voci(TIPI_SERVIZIO).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <select className="selezione" aria-label="Fornitore" value={dove} onChange={(e) => segnaDove(e.target.value)}>
          <option value="">Tutti i fornitori</option>
          {elencoDove.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          className="selezione"
          aria-label="Ordine"
          value={ordine}
          onChange={(e) => segnaOrdine(e.target.value as typeof ordine)}
        >
          <option value="compilati">Prima quelli già compilati</option>
          <option value="cliente">Per cliente</option>
          <option value="nome">Per nome</option>
        </select>
        <label className="spunta t2">
          <input type="checkbox" checked={disdetti} onChange={(e) => segnaDisdetti(e.target.checked)} />
          Anche i disdetti
        </label>
      </div>

      {errore ? (
        <p className="errore" role="alert" style={{ marginBottom: 10 }}>
          {errore}
        </p>
      ) : null}

      {sceltiVisibili.length > 0 ? (
        <div className="barra-gruppo">
          <span className="nero">{sceltiVisibili.length} scelti</span>
          {CAMPI.map(([campo, etichetta]) => (
            <span key={campo} className="nowrap">
              <span className="t3 etichetta-barra">{etichetta}</span>{" "}
              <Pulsanti
                campo={campo}
                etichetta={etichetta}
                valore={barra.campi[campo] ?? null}
                cambia={(v) => segnaBarra((b) => ({ ...b, campi: { ...b.campi, [campo]: v } }))}
              />
            </span>
          ))}
          {barra.campi.fatturazione === "compreso" && clienteGruppo !== null ? (
            <select
              className="selezione piccola"
              aria-label="Compreso in"
              value={barra.compresoInId ?? ""}
              onChange={(e) => segnaBarra((b) => ({ ...b, compresoInId: e.target.value ? Number(e.target.value) : null }))}
            >
              <option value="">Compreso in…</option>
              {(compresoIn[clienteGruppo] ?? [])
                .filter(([id]) => !scelti.has(id))
                .map(([id, nome]) => (
                  <option key={id} value={id}>
                    {nome}
                  </option>
                ))}
            </select>
          ) : null}
          {prezzoInBarra ? (
            <span className="nowrap">
              <span className="t3 etichetta-barra">Quanto fatturo</span>{" "}
              <CampiImporto
                etichetta="Importo"
                importo={barra.prezzo ?? ""}
                ciclo={barra.prezzoCiclo ?? ""}
                cambiaImporto={(v) => segnaBarra((b) => ({ ...b, prezzo: v }))}
                cambiaCiclo={(v) => segnaBarra((b) => ({ ...b, prezzoCiclo: v }))}
              />
            </span>
          ) : null}
          {costoInBarra ? (
            <span className="nowrap">
              <span className="t3 etichetta-barra">Costo per me</span>{" "}
              <CampiImporto
                etichetta="Importo"
                importo={barra.costo ?? ""}
                ciclo={barra.costoCiclo ?? ""}
                cambiaImporto={(v) => segnaBarra((b) => ({ ...b, costo: v }))}
                cambiaCiclo={(v) => segnaBarra((b) => ({ ...b, costoCiclo: v }))}
              />
            </span>
          ) : null}
          <span className="azioni-barra">
            <button type="button" className="testuale" onClick={() => segnaScelti(new Set())}>
              Togli la scelta
            </button>
            <button type="button" className="pulsante primo piccolo" disabled={inCorso} onClick={applicaAiScelti}>
              {inCorso ? "Salvo…" : `Confermo i ${sceltiVisibili.length}`}
            </button>
          </span>
        </div>
      ) : null}

      {visibili.length === 0 ? (
        <p className="vuoto">{rimaste.length === 0 ? "Tutto verificato." : "Nessun servizio con questi filtri."}</p>
      ) : (
        <div className="tabella-contenitore">
          <table className="tabella coda">
            <thead>
              <tr>
                <th style={{ width: 28 }}>
                  <input
                    type="checkbox"
                    aria-label="Scegli tutti"
                    checked={tuttiScelti}
                    onChange={(e) =>
                      segnaScelti(e.target.checked ? new Set(visibili.map((r) => r.id)) : new Set())
                    }
                  />
                </th>
                <th>Servizio</th>
                {CAMPI.map(([c, n]) => (
                  <th key={c}>{n}</th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {visibili.map((r) => {
                const fatturazione = valore(r, "fatturazione");
                const confermaRiga = () => salva(() => [{ ids: [r.id], scelte: scelteDi(r) }]);
                return (
                  <tr key={r.id}>
                    <td className="scegli">
                      <input
                        type="checkbox"
                        aria-label={`Scegli ${r.nome}`}
                        checked={scelti.has(r.id)}
                        onChange={(e) =>
                          segnaScelti((prima) => {
                            const dopo = new Set(prima);
                            if (e.target.checked) dopo.add(r.id);
                            else dopo.delete(r.id);
                            return dopo;
                          })
                        }
                      />
                    </td>
                    <td className="principale servizio">
                      <Link href={`/servizi/${r.id}`}>{r.nome}</Link>
                      <span className="sotto">
                        {r.clienteId === null ? (
                          <>
                            {TIPI_SERVIZIO[r.tipo]} · <span className="nero">senza cliente</span>
                            {r.dove ? ` · ${r.dove}` : ""}
                          </>
                        ) : (
                          r.descrizione
                        )}
                        {r.disdetto ? " · disdetto" : ""}
                      </span>
                      {r.controlli.length > 0 ? <span className="sotto nero">{r.controlli.join(" · ")}</span> : null}
                      {r.clienteId === null ? (
                        <span className="scelta-cliente">
                          <select
                            className="selezione piccola"
                            aria-label={`Di quale cliente è ${r.nome}`}
                            value={clienteDi(r)}
                            onChange={(e) => cambia(r.id, (s) => ({ ...s, cliente: e.target.value }))}
                          >
                            <option value="">Di quale cliente è?</option>
                            <option value="mio">È mio</option>
                            {clienti.map(([id, nome]) => (
                              <option key={id} value={id}>
                                {nome}
                              </option>
                            ))}
                          </select>
                          {r.clienteProposto && clienteDi(r) === String(r.clienteProposto) ? (
                            <span className="da-dove">proposta: nome simile</span>
                          ) : null}
                        </span>
                      ) : null}
                    </td>
                    {CAMPI.map(([campo, etichetta]) => {
                      const v = valore(r, campo);
                      const proposta = r.proposte[campo];
                      const daDove =
                        campo === "fatturazione"
                          ? proposta.valore === v || v === null
                            ? proposta.daDove
                            : null
                          : proposta.valore !== null && proposta.valore === v
                            ? proposta.daDove
                            : null;
                      return (
                        <td key={campo} data-etichetta={etichetta}>
                          <Pulsanti
                            campo={campo}
                            etichetta={etichetta}
                            valore={v}
                            cambia={(nuovo) => cambia(r.id, (s) => ({ ...s, campi: { ...s.campi, [campo]: nuovo } }))}
                          />
                          {campo === "fatturazione" && fatturazione === "compreso" ? (
                            <select
                              className="selezione piccola compreso"
                              aria-label={`${r.nome}: compreso in`}
                              value={compresoDi(r) ?? ""}
                              onChange={(e) =>
                                cambia(r.id, (s) => ({ ...s, compresoInId: e.target.value ? Number(e.target.value) : null }))
                              }
                            >
                              <option value="">Compreso in…</option>
                              {opzioniCompreso(r).map(([id, nome]) => (
                                <option key={id} value={id}>
                                  {nome}
                                </option>
                              ))}
                            </select>
                          ) : null}
                          {campo === "fatturazione" && chiediPrezzo(fatturazione) ? (
                            <CampiImporto
                              etichetta="Quanto"
                              importo={prezzoDi(r)}
                              ciclo={prezzoCicloDi(r)}
                              cambiaImporto={(testo) => cambia(r.id, (x) => ({ ...x, prezzo: testo }))}
                              cambiaCiclo={(c) => cambia(r.id, (x) => ({ ...x, prezzoCiclo: c }))}
                              invio={confermaRiga}
                            />
                          ) : null}
                          {campo === "pagaFornitore" && chiediCosto(v) ? (
                            <CampiImporto
                              etichetta="Costo per me"
                              importo={costoDi(r)}
                              ciclo={costoCicloDi(r)}
                              cambiaImporto={(testo) => cambia(r.id, (x) => ({ ...x, costo: testo }))}
                              cambiaCiclo={(c) => cambia(r.id, (x) => ({ ...x, costoCiclo: c }))}
                              invio={confermaRiga}
                            />
                          ) : null}
                          {daDove ? <span className="da-dove">{daDove}</span> : null}
                        </td>
                      );
                    })}
                    <td className="num azioni-riga">
                      <button
                        type="button"
                        className="pulsante piccolo"
                        disabled={inCorso}
                        onClick={confermaRiga}
                      >
                        Confermo
                      </button>
                      {r.clienteId === null && !r.disdetto ? (
                        <button
                          type="button"
                          className="testuale"
                          disabled={inCorso}
                          onClick={() => salva(() => [{ ids: [r.id], scelte: { disdetto: true } }])}
                        >
                          Non c&apos;è più
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
