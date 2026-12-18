import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { BloccoOre } from "@/components/BloccoOre";
import { FatturoInRiga } from "@/components/FatturoInRiga";
import { ChiGestisce, ChiPaga, DaControllare, IntestatoA, ProssimaFattura } from "@/components/gestione";
import { DaVerificare, Importo, Scadenza } from "@/components/pezzi";
import { daFatturareOra, oreCliente, prossimaFatturaDi, schedaCliente, vivi, type ServizioInElenco } from "@/db/dati";
import { opzioniSiti } from "@/db/ore";
import { tipoServizio } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { dataBreve, distanza } from "@/lib/date";
import { TIPI_SERVIZIO } from "@/lib/etichette";
import { fatturoAllAnno, sitoDi } from "@/lib/gestione";
import { euro, euroTondo } from "@/lib/importi";
import { valePrezzo } from "@/lib/visibili";

// Titolo fisso: leggere il nome dal database bloccherebbe la pagina istantanea.
export const metadata = { title: "Cliente" };

export default function PaginaCliente({ params }: PageProps<"/clienti/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <TitoloInAttesa />
          <Attesa cifre righe={8} />
        </>
      }
    >
      <Contenuto params={params} />
    </Suspense>
  );
}

function Dato({ etichetta, children }: { etichetta: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div>
      <dt>{etichetta}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const ORDINE_TIPI = new Map(tipoServizio.enumValues.map((t, i) => [t, i]));

/** «esempio.it (dominio, hosting), Manutenzione»: i servizi di una fattura, senza ripetere i nomi. */
function perInParole(per: { nome: string; tipo: ServizioInElenco["tipo"] }[]): string {
  const tipi = new Map<string, string[]>();
  for (const p of per) tipi.set(p.nome, [...(tipi.get(p.nome) ?? []), TIPI_SERVIZIO[p.tipo].toLowerCase()]);
  return [...tipi.entries()]
    .map(([nome, elenco]) => (elenco.length > 1 || sitoDi(nome) ? `${nome} (${elenco.join(", ")})` : nome))
    .join(", ");
}

/**
 * I servizi per sito (il dominio nel nome): prima i siti con più servizi, ognuno col
 * suo titolo; poi, insieme, i servizi soli e quelli senza dominio.
 */
function perSito(voci: ServizioInElenco[]): [string, ServizioInElenco[]][] {
  const gruppi = new Map<string, ServizioInElenco[]>();
  for (const s of voci) {
    const sito = sitoDi(s.nome) ?? "";
    gruppi.set(sito, [...(gruppi.get(sito) ?? []), s]);
  }
  const altri: ServizioInElenco[] = [];
  const siti: [string, ServizioInElenco[]][] = [];
  for (const [sito, elenco] of gruppi) {
    if (sito && elenco.length > 1) siti.push([sito, elenco]);
    else altri.push(...elenco);
  }
  siti.sort(([a], [b]) => a.localeCompare(b));
  const ordina = (elenco: ServizioInElenco[]) =>
    elenco.sort((a, b) => ORDINE_TIPI.get(a.tipo)! - ORDINE_TIPI.get(b.tipo)! || a.nome.localeCompare(b.nome));
  for (const [, elenco] of siti) ordina(elenco);
  altri.sort((a, b) => a.nome.localeCompare(b.nome));
  return altri.length > 0 ? [...siti, ["", altri]] : siti;
}

/**
 * Il nome e sotto dove sta. Sotto il titolo del sito, un servizio che si chiama come
 * il sito si legge per tipo: «Dominio», «Hosting».
 */
function NomeServizio({ s, sito }: { s: ServizioInElenco; sito: string }) {
  const dove = s.nomeServer ?? s.nomeRegistrar ?? s.nomeFornitore;
  const comeSito = sito !== "" && s.nome.toLowerCase().replace(/^www\./, "") === sito;
  return (
    <>
      <Link href={`/servizi/${s.id}`}>{comeSito ? TIPI_SERVIZIO[s.tipo] : s.nome}</Link>
      <span className="sotto">
        {[comeSito ? null : TIPI_SERVIZIO[s.tipo], dove].filter(Boolean).join(" · ")} <DaVerificare si={s.daVerificare} />
      </span>
    </>
  );
}

function TabellaServizi({ voci, oggi }: { voci: ServizioInElenco[]; oggi: string }) {
  const gruppi = perSito(voci);
  return (
    <div className="tabella-contenitore">
      <table className="tabella a-elenco">
        <thead>
          <tr>
            <th>Servizio</th>
            <th>Chi lo gestisce</th>
            <th>Intestato a · account</th>
            <th>Paga il fornitore</th>
            <th>Lo fatturo</th>
            <th>Prossima fattura</th>
            <th>Scadenza</th>
            <th>Da controllare</th>
          </tr>
        </thead>
        {gruppi.map(([sito, elenco]) => (
          <tbody key={sito || "altri"}>
            {gruppi.length > 1 ? (
              <tr className="sito">
                <td colSpan={8}>{sito || "Altri servizi"}</td>
              </tr>
            ) : null}
            {elenco.map((s) => (
              <tr key={s.id}>
                <td className="principale">
                  <NomeServizio s={s} sito={gruppi.length > 1 ? sito : ""} />
                </td>
                <td data-etichetta="Gestisce" className={s.gestione ? undefined : "vuota"}>
                  <ChiGestisce s={s} />
                </td>
                <td data-etichetta="Intestato a" className={s.intestatario || s.account ? undefined : "vuota"}>
                  <IntestatoA s={s} />
                </td>
                <td data-etichetta="Paga" className={s.pagaFornitore ? undefined : "vuota"}>
                  <ChiPaga s={s} />
                </td>
                <td className="lato">
                  <FatturoInRiga
                    s={{
                      id: s.id,
                      nome: s.nome,
                      fatturazione: s.fatturazione,
                      prezzoCentesimi: s.prezzoCentesimi,
                      prezzoCiclo: s.prezzoCiclo,
                      nomeCompresoIn: s.nomeCompresoIn,
                      tipoCompresoIn: s.tipoCompresoIn,
                    }}
                  />
                </td>
                <td data-etichetta="Prossima fattura" className={s.fatturazione === "si" ? undefined : "vuota"}>
                  <ProssimaFattura s={s} />
                </td>
                <td data-etichetta="Scadenza" className={s.scadenza ? undefined : "vuota"}>
                  <Scadenza data={s.scadenza} oggi={oggi} stato={s.statoVero} />
                </td>
                <td data-etichetta="Da controllare">
                  <DaControllare s={s} oggi={oggi} />
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

async function Contenuto({ params }: { params: PageProps<"/clienti/[id]">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [dati, oreDelCliente] = await Promise.all([schedaCliente(Number(id)), oreCliente(Number(id))]);
  if (!dati) notFound();
  const { cliente: c, servizi, server, fatture, fatturatoPerAnno, oggi } = dati;
  const attivi = vivi(servizi);
  const disdetti = servizi.filter((s) => s.statoVero === "disdetto");
  const fatturati = attivi.filter((s) => valePrezzo(s) && s.prezzoCentesimi);
  const compresi = attivi.filter((s) => s.fatturazione === "compreso").length;
  const prossima = prossimaFatturaDi(attivi);
  const ora = daFatturareOra(attivi);
  const rinnovo = attivi
    .filter((s) => s.pagaFornitore === "io" && s.scadenza && s.scadenza >= oggi)
    .sort((a, b) => a.scadenza!.localeCompare(b.scadenza!))[0];
  const daVerificare = servizi.filter((s) => s.daVerificare).length;

  return (
    <>
      <div className="testa">
        <div>
          <span className="sopra">
            <Link href="/clienti" className="link">
              Clienti
            </Link>
          </span>
          <h1>
            {c.nome} {c.daVerificare ? <DaVerificare si /> : null}
          </h1>
        </div>
        <div className="azioni">
          {oreDelCliente.pacchetti.length === 0 ? (
            <Link href={`/ore/nuovo?cliente=${c.id}`} className="testuale">
              Nuovo pacchetto ore
            </Link>
          ) : null}
          <Link href={`/clienti/${c.id}/modifica`} className="pulsante">
            Modifica
          </Link>
          <Link href={`/servizi/nuovo?cliente=${c.id}`} className="pulsante primo">
            Nuovo servizio
          </Link>
        </div>
      </div>

      {oreDelCliente.pacchetti.length > 0 ? (
        <BloccoOre
          clienteId={c.id}
          pacchetti={oreDelCliente.pacchetti}
          attivita={oreDelCliente.attivita}
          servizi={opzioniSiti(
            servizi,
            sitoDi,
            oreDelCliente.attivita.map((a) => a.servizioId),
          )}
          oggi={oggi}
        />
      ) : null}

      <div className="cifre compatte">
        <div className="cifra">
          <span className="etichetta">Fatturo all&apos;anno</span>
          <span className="valore">{c.interno ? "—" : euroTondo(fatturoAllAnno(attivi))}</span>
          <span className="nota">
            {c.interno
              ? "sono le cose tue"
              : `${fatturati.length} ${fatturati.length === 1 ? "servizio" : "servizi"}${compresi ? `, altri ${compresi} compresi` : ""}`}
          </span>
        </div>
        <div className="cifra">
          <span className="etichetta">Prossima fattura</span>
          <span className="valore">{prossima ? dataBreve(prossima.data) : "—"}</span>
          {prossima ? (
            <span className="nota">
              {euro(prossima.centesimi)} · {prossima.nomi.join(", ")}
            </span>
          ) : null}
        </div>
        <div className="cifra">
          <span className="etichetta">Da fatturare ora</span>
          <span className="valore">{ora.quanti ? euroTondo(ora.centesimi) : "—"}</span>
          {ora.quanti ? <span className="nota">{ora.elenco.map((s) => s.nome).join(", ")}</span> : null}
        </div>
        <div className="cifra">
          <span className="etichetta">Prossimo rinnovo che pago io</span>
          <span className="valore">{rinnovo ? dataBreve(rinnovo.scadenza) : "—"}</span>
          {rinnovo ? (
            <span className="nota">
              {rinnovo.nome} · {distanza(oggi, rinnovo.scadenza!)}
            </span>
          ) : null}
        </div>
        {daVerificare > 0 ? (
          <Link href={`/verifica?cliente=${c.id}`} className="cifra">
            <span className="etichetta">Da verificare</span>
            <span className="valore">{daVerificare}</span>
            <span className="nota">apri la coda</span>
          </Link>
        ) : (
          <div className="cifra">
            <span className="etichetta">Da verificare</span>
            <span className="valore">0</span>
          </div>
        )}
      </div>

      <section className="sezione">
        <div className="testa-sezione">
          <h2>Servizi · {attivi.length}</h2>
          <Link href={`/servizi?cliente=${c.id}`} className="link">
            Apri nei servizi
          </Link>
        </div>
        {attivi.length === 0 ? <p className="vuoto">Nessun servizio attivo.</p> : <TabellaServizi voci={attivi} oggi={oggi} />}
        {disdetti.length > 0 ? (
          <details className="chiusi">
            <summary>Disdetti · {disdetti.length}</summary>
            <TabellaServizi voci={disdetti} oggi={oggi} />
          </details>
        ) : null}
      </section>

      {server.length > 0 ? (
        <section className="sezione">
          <div className="testa-sezione">
            <h2>Server · {server.length}</h2>
          </div>
          <table className="tabella a-elenco">
            <tbody>
              {server.map((s) => (
                <tr key={s.id}>
                  <td className="principale">
                    <Link href={`/server/${s.id}`}>{s.nome}</Link>
                    <span className="sotto mono">{s.ip}</span>
                  </td>
                  <td>{s.nomeFornitore}</td>
                  <td className="num lato">
                    <Importo centesimi={s.costoCentesimi} ciclo={s.costoCiclo} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <section className="sezione">
        <div className="testa-sezione">
          <h2>Fatture · {fatture.length}</h2>
          <span className="t2">
            {fatturatoPerAnno.slice(0, 4).map(([anno, totale], i) => (
              <span key={anno}>
                {i > 0 ? " · " : ""}
                {anno}: {euro(totale)}
              </span>
            ))}
          </span>
        </div>
        {fatture.length === 0 ? (
          <p className="vuoto">Nessuna fattura.</p>
        ) : (
          <table className="tabella a-elenco">
            <thead>
              <tr>
                <th>Numero</th>
                <th>Data</th>
                <th>Per</th>
                <th>Incasso</th>
                <th className="num">Netto</th>
              </tr>
            </thead>
            <tbody>
              {fatture.map((f) => (
                <tr key={f.id}>
                  <td className="principale">
                    <Link href={`/fatture/${f.id}`}>{f.numero ? `N. ${f.numero}` : "Senza numero"}</Link>
                  </td>
                  <td>{dataBreve(f.data)}</td>
                  <td className="t2">{perInParole(f.per)}</td>
                  <td>{f.incassata ? <span className="t2">Incassata</span> : "Da incassare"}</td>
                  <td className="num lato">{euro(f.totaleNettoCentesimi)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="sezione">
        <div className="testa-sezione">
          <h2>Dati del cliente</h2>
        </div>
        <dl className="dati">
          <Dato etichetta="Referente">{c.referente}</Dato>
          <Dato etichetta="Email">{c.email ? <a className="link" href={`mailto:${c.email}`}>{c.email}</a> : null}</Dato>
          <Dato etichetta="Telefono">{c.telefono ? <a className="link" href={`tel:${c.telefono}`}>{c.telefono}</a> : null}</Dato>
          <Dato etichetta="Partita IVA">{c.partitaIva}</Dato>
          <Dato etichetta="Codice fiscale">{c.codiceFiscale}</Dato>
          <Dato etichetta="Indirizzo">{c.indirizzo}</Dato>
          <Dato etichetta="Id su Fatture in Cloud">{c.ficId}</Dato>
        </dl>
        {c.note ? <p className="testo-lungo" style={{ marginTop: 14 }}>{c.note}</p> : null}
      </section>
    </>
  );
}
