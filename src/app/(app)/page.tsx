import Link from "next/link";
import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { StatoOre } from "@/components/BloccoOre";
import { Importo, Scadenza } from "@/components/pezzi";
import { SceltaFascia } from "@/components/SceltaFascia";
import { daFatturareOra, panoramica, vivi, type ServizioInElenco } from "@/db/dati";
import type { Ciclo, Pagatore } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { aggiungiGiorni, dataBreve, dataEstesa, oggiIso } from "@/lib/date";
import { TIPI_SERVIZIO } from "@/lib/etichette";
import { costoDaInserire, fatturoAllAnno } from "@/lib/gestione";
import { euroTondo } from "@/lib/importi";
import { daRivendere, nomePacchetto, ore } from "@/lib/ore";
import { valeCosto } from "@/lib/visibili";

export const metadata = { title: "Panoramica" };

export default function PaginaPanoramica() {
  return (
    <>
      <div className="testa">
        <h1>Panoramica</h1>
        <div className="azioni">
          <Link href="/servizi/nuovo" className="pulsante primo">
            Nuovo servizio
          </Link>
        </div>
      </div>
      <Suspense fallback={<Attesa cifre />}>
        <Contenuto />
      </Suspense>
    </>
  );
}

const somma = (voci: readonly { prezzoCentesimi: number | null }[]) =>
  voci.reduce((t, s) => t + (s.prezzoCentesimi ?? 0), 0);

const quanti = (n: number, uno: string, tanti: string) => `${n} ${n === 1 ? uno : tanti}`;

/** Le fatture da fare: da quando, per chi, cosa. */
function TabellaFatture({ voci, oggi, vuoto }: { voci: ServizioInElenco[]; oggi: string; vuoto: string }) {
  if (voci.length === 0) return <p className="vuoto">{vuoto}</p>;
  return (
    <div className="tabella-contenitore">
      <table className="tabella a-elenco">
        <thead>
          <tr>
            <th>Quando</th>
            <th>Cliente</th>
            <th>Cosa</th>
            <th>Ultima fattura</th>
            <th className="num">Importo</th>
          </tr>
        </thead>
        <tbody>
          {voci.map((s) => (
            <tr key={s.id}>
              <td className="lato">
                <Scadenza data={s.prossimaFattura} oggi={oggi} stato="attivo" neutra />
              </td>
              <td className="principale">
                {s.clienteId ? <Link href={`/clienti/${s.clienteId}`}>{s.nomeCliente}</Link> : "Senza cliente"}
              </td>
              <td>
                <Link href={`/servizi/${s.id}`}>{s.nome}</Link>
                <span className="t3"> · {TIPI_SERVIZIO[s.tipo]}</span>
              </td>
              <td data-etichetta="Ultima fattura">{s.ultimaFattura ? dataBreve(s.ultimaFattura) : ""}</td>
              <td className="num lato">
                <Importo centesimi={s.prezzoCentesimi} ciclo={s.prezzoCiclo} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface Rinnovo {
  chiave: string;
  href: string;
  nome: string;
  tipo: string;
  cliente: string | null;
  clienteId: number | null;
  dove: string | null;
  scadenza: string;
  rinnovoAutomatico: boolean;
  costo: number | null;
  ciclo: Ciclo | null;
  paga: Pagatore | null;
  /** Il costo non mi riguarda: il servizio lo paga il cliente, o nessuno. */
  senzaCosto: boolean;
}

/** I rinnovi presso registrar e fornitori: quando, cosa, dove. */
function TabellaRinnovi({ voci, oggi, vuoto }: { voci: Rinnovo[]; oggi: string; vuoto: string }) {
  if (voci.length === 0) return <p className="vuoto">{vuoto}</p>;
  return (
    <div className="tabella-contenitore">
      <table className="tabella a-elenco">
        <thead>
          <tr>
            <th>Scadenza</th>
            <th>Servizio</th>
            <th>Cliente</th>
            <th>Dove</th>
            <th>Si rinnova da solo</th>
            <th className="num">Costo</th>
          </tr>
        </thead>
        <tbody>
          {voci.map((v) => (
            <tr key={v.chiave}>
              <td className="lato">
                <Scadenza data={v.scadenza} oggi={oggi} stato="attivo" />
              </td>
              <td className="principale">
                <Link href={v.href}>{v.nome}</Link>
                <span className="sotto">{v.tipo}</span>
              </td>
              <td>
                {v.clienteId ? (
                  <Link href={`/clienti/${v.clienteId}`}>{v.cliente}</Link>
                ) : (
                  <span className="t3">{v.tipo === "Server" ? "Tuo" : "Senza cliente"}</span>
                )}
              </td>
              <td data-etichetta="Dove">{v.dove ?? ""}</td>
              <td data-etichetta="Da solo">{v.rinnovoAutomatico ? "Sì" : "No"}</td>
              <td className="num lato">{v.senzaCosto ? null : <Importo centesimi={v.costo} ciclo={v.ciclo} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Contenuto() {
  await richiediAccesso();
  const { oggi, servizi, server, ultimo, pacchetti, pacchettiDaConfermare } = await panoramica();
  const attivi = vivi(servizi);
  const fra30 = aggiungiGiorni(oggi, 30);
  const fra60 = aggiungiGiorni(oggi, 60);

  // Fatture: solo i servizi che fatturo, non quelli miei.
  const daFatturare = attivi.filter((s) => !s.clienteInterno);
  const perData = (a: ServizioInElenco, b: ServizioInElenco) =>
    (a.prossimaFattura ?? "").localeCompare(b.prossimaFattura ?? "");
  const ora = daFatturareOra(daFatturare);
  const entro30 = daFatturare.filter((s) => s.fattura === "presto").sort(perData);
  const entro60 = daFatturare
    .filter((s) => s.fattura === "ok" && s.prossimaFattura! <= fra60)
    .sort(perData);

  // Rinnovi presso i fornitori: servizi con una scadenza e server.
  const rinnovi: Rinnovo[] = [
    ...attivi
      .filter((s) => s.scadenza && s.scadenza <= fra30)
      .map((s) => ({
        chiave: `s${s.id}`,
        href: `/servizi/${s.id}`,
        nome: s.nome,
        tipo: TIPI_SERVIZIO[s.tipo],
        cliente: s.nomeCliente,
        clienteId: s.clienteId,
        dove: [s.nomeRegistrar ?? s.nomeFornitore, s.account === "io" ? "account tuo" : null].filter(Boolean).join(", ") || null,
        scadenza: s.scadenza!,
        rinnovoAutomatico: s.rinnovoAutomatico,
        costo: s.costoCentesimi,
        ciclo: s.costoCiclo,
        paga: s.pagaFornitore,
        senzaCosto: !valeCosto(s),
      })),
    ...server
      .filter((v) => v.stato !== "dismesso" && v.scadenza && v.scadenza <= fra30)
      .map((v) => ({
        chiave: `v${v.id}`,
        href: `/server/${v.id}`,
        nome: v.nome,
        tipo: "Server",
        cliente: v.nomeCliente,
        clienteId: v.clienteId,
        dove: v.nomeFornitore,
        scadenza: v.scadenza!,
        rinnovoAutomatico: v.rinnovoAutomatico,
        costo: v.costoCentesimi,
        ciclo: v.costoCiclo,
        paga: v.pagaFornitore,
        senzaCosto: false,
      })),
  ].sort((a, b) => a.scadenza.localeCompare(b.scadenza));
  const pagoIo = rinnovi.filter((r) => r.paga === "io");
  const pagaCliente = rinnovi.filter((r) => r.paga === "cliente" || r.paga === "nessuno");
  const chiPaga = rinnovi.filter((r) => r.paga === null);
  const pagoIoFuturi = pagoIo.filter((r) => r.scadenza >= oggi);

  const scaduti = [
    ...attivi.filter((s) => s.statoVero === "scaduto"),
    ...server.filter((v) => v.stato !== "dismesso" && v.scadenza && v.scadenza < oggi),
  ];

  // Il prezzo conta anche se «lo fatturo» non è ancora scelto: si dice quanto pesa.
  const fatturoDaVerificare = fatturoAllAnno(attivi.filter((s) => s.fatturazione === null));
  const daVerificare = servizi.filter((s) => s.daVerificare);
  const serverDaVerificare = server.filter((s) => s.daVerificare);
  const fermi = daFatturare.filter((s) => s.fattura === "fermo");
  const costiDaInserire = attivi.filter(costoDaInserire);
  // Pacchetti ore quasi finiti, finiti o scaduti: da rivendere, o con ore in più da fatturare.
  const rivendere = daRivendere(pacchetti);

  return (
    <>
      <div className="cifre">
        <div className="cifra">
          <span className="etichetta">Fatturo all&apos;anno</span>
          <span className="valore">{euroTondo(fatturoAllAnno(attivi))}</span>
          <span className="nota">
            {fatturoDaVerificare > 0 ? `di cui ${euroTondo(fatturoDaVerificare)} da verificare` : "servizi con un prezzo"}
          </span>
        </div>
        <a href="#da-fatturare" className="cifra">
          <span className="etichetta">Da fatturare ora</span>
          <span className="valore">{euroTondo(ora.centesimi)}</span>
          <span className="nota">{quanti(ora.quanti, "servizio", "servizi")}</span>
        </a>
        <a href="#da-fatturare" className="cifra">
          <span className="etichetta">Da fatturare entro 30 giorni</span>
          <span className="valore">{euroTondo(somma(entro30))}</span>
          <span className="nota">{quanti(entro30.length, "servizio", "servizi")}</span>
        </a>
        <a href="#rinnovi" className="cifra">
          <span className="etichetta">Rinnovi che pago io, 30 giorni</span>
          <span className="valore">{pagoIo.length}</span>
          {pagoIo.length > pagoIoFuturi.length ? (
            <span className="nota">di cui {pagoIo.length - pagoIoFuturi.length} già passati</span>
          ) : chiPaga.length > 0 ? (
            <span className="nota">altri {chiPaga.length} senza chi paga</span>
          ) : null}
        </a>
        <Link href="/servizi?entro=scaduti" className="cifra">
          <span className="etichetta">Scaduti</span>
          <span className={`valore${scaduti.length > 0 ? " rosso" : ""}`}>{scaduti.length}</span>
          <span className="nota">presso il fornitore</span>
        </Link>
      </div>

      <section className="sezione" id="da-fatturare">
        <div className="testa-sezione">
          <h2>Da fatturare</h2>
          <Link href="/servizi?fattura=da_fatturare" className="link">
            Tutti nei servizi
          </Link>
        </div>
        <SceltaFascia
          fasce={[
            {
              chiave: "ora",
              nome: "Ora",
              quanti: ora.quanti,
              contenuto: (
                <TabellaFatture voci={[...ora.elenco].sort(perData)} oggi={oggi} vuoto="Niente da fatturare adesso." />
              ),
            },
            {
              chiave: "30",
              nome: "Entro 30 giorni",
              quanti: entro30.length,
              contenuto: <TabellaFatture voci={entro30} oggi={oggi} vuoto="Niente da fatturare nei prossimi 30 giorni." />,
            },
            {
              chiave: "60",
              nome: "Da 31 a 60",
              quanti: entro60.length,
              contenuto: <TabellaFatture voci={entro60} oggi={oggi} vuoto="Niente da fatturare fra 31 e 60 giorni." />,
            },
          ]}
        />
      </section>

      <section className="sezione" id="rinnovi">
        <div className="testa-sezione">
          <h2>Rinnovi presso i fornitori, entro 30 giorni</h2>
          <Link href="/servizi?entro=30" className="link">
            Tutte le scadenze
          </Link>
        </div>
        <SceltaFascia
          fasce={[
            {
              chiave: "io",
              nome: "Li pago io",
              quanti: pagoIo.length,
              contenuto: <TabellaRinnovi voci={pagoIo} oggi={oggi} vuoto="Nessun rinnovo da pagare nei prossimi 30 giorni." />,
            },
            {
              chiave: "cliente",
              nome: "Li paga il cliente",
              quanti: pagaCliente.length,
              contenuto: <TabellaRinnovi voci={pagaCliente} oggi={oggi} vuoto="Nessun rinnovo del cliente nei prossimi 30 giorni." />,
            },
            {
              chiave: "chi",
              nome: "Chi paga? Da verificare",
              quanti: chiPaga.length,
              contenuto: <TabellaRinnovi voci={chiPaga} oggi={oggi} vuoto="Per tutti si sa chi paga." />,
            },
          ]}
        />
      </section>

      {pacchetti.length > 0 ? (
        <section className="sezione" id="pacchetti-ore">
          <div className="testa-sezione">
            <h2>Pacchetti ore da rivendere o fatturare · {rivendere.length}</h2>
            <Link href="/ore" className="link">
              Tutte le ore
            </Link>
          </div>
          {rivendere.length === 0 ? (
            <p className="vuoto">Tutti i pacchetti hanno ancora ore.</p>
          ) : (
            <div className="tabella-contenitore">
              <table className="tabella a-elenco">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Pacchetto</th>
                    <th className="num">Ore</th>
                    <th>Stato</th>
                    <th>Ultima attività</th>
                  </tr>
                </thead>
                <tbody>
                  {rivendere.map((p) => (
                    <tr key={p.id}>
                      <td className="principale">
                        <Link href={`/clienti/${p.clienteId}`}>{p.nomeCliente}</Link>
                      </td>
                      <td>
                        <Link href={`/ore/${p.id}`}>{nomePacchetto(p)}</Link>
                      </td>
                      <td className="num lato">
                        {p.saldo.inPiu > 0 ? (
                          <span className="nero">{ore(p.saldo.inPiu)} h in più</span>
                        ) : (
                          `${ore(p.saldo.rimasti)} h rimaste`
                        )}
                      </td>
                      <td data-etichetta="Stato">
                        <StatoOre stato={p.saldo.stato} />
                        {p.saldo.stato === "scaduto" && p.scadenza ? <span className="t3"> il {dataBreve(p.scadenza)}</span> : null}
                      </td>
                      <td data-etichetta="Ultima attività">{p.ultimaAttivita ? dataBreve(p.ultimaAttivita) : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      <section className="sezione">
        <div className="testa-sezione">
          <h2>Da verificare · {daVerificare.length + serverDaVerificare.length + pacchettiDaConfermare}</h2>
          {daVerificare.length > 0 || pacchettiDaConfermare > 0 ? (
            <Link href="/verifica" className="link">
              Apri la coda
            </Link>
          ) : null}
        </div>
        <dl className="dati">
          <div>
            <dt>Chi lo gestisce</dt>
            <dd>{attivi.filter((s) => s.gestione === null).length} da scegliere</dd>
          </div>
          <div>
            <dt>Lo fatturo</dt>
            <dd>{attivi.filter((s) => s.fatturazione === null).length} da scegliere</dd>
          </div>
          <div>
            <dt>Senza cliente</dt>
            <dd>
              <Link href="/servizi?cliente=nessuno" className="link">
                {attivi.filter((s) => s.clienteId === null).length}
              </Link>
            </dd>
          </div>
          <div>
            <dt>Non fatturati da due cicli</dt>
            <dd>
              <Link href="/servizi?fattura=fermo" className="link">
                {fermi.length}
              </Link>
            </dd>
          </div>
          <div>
            <dt>Costi da inserire</dt>
            <dd>{costiDaInserire.length}</dd>
          </div>
          <div>
            <dt>Server</dt>
            <dd>
              <Link href="/server" className="link">
                {serverDaVerificare.length}
              </Link>
            </dd>
          </div>
          {pacchettiDaConfermare > 0 ? (
            <div>
              <dt>Pacchetti ore da confermare</dt>
              <dd>
                <Link href="/verifica#pacchetti-ore" className="link">
                  {pacchettiDaConfermare}
                </Link>
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      <p className="t3" style={{ marginTop: 28, fontSize: 12.5 }}>
        {ultimo?.finita
          ? `Fatture aggiornate da Fatture in Cloud il ${dataEstesa(oggiIso(ultimo.finita))}.`
          : "Fatture mai aggiornate da Fatture in Cloud."}
      </p>
    </>
  );
}
