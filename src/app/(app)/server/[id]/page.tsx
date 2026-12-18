import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { LoFatturo } from "@/components/gestione";
import { DaVerificare, Scadenza, Stato } from "@/components/pezzi";
import { schedaServer } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { dataBreve } from "@/lib/date";
import { CICLI, FONTI, STATI_SERVER, TIPI_SERVER, TIPI_SERVIZIO } from "@/lib/etichette";
import { fatturoAllAnno } from "@/lib/gestione";
import { annuo, euro, euroTondo, spazio } from "@/lib/importi";

// Titolo fisso: leggere il nome dal database bloccherebbe la pagina istantanea.
export const metadata = { title: "Server" };

export default function PaginaSchedaServer({ params }: PageProps<"/server/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <TitoloInAttesa />
          <Attesa cifre righe={10} />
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

async function Contenuto({ params }: { params: PageProps<"/server/[id]">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const dati = await schedaServer(Number(id));
  if (!dati) notFound();
  const { server: s, servizi, oggi } = dati;
  const vivi = servizi.filter((x) => x.statoVero !== "disdetto");
  const siti = vivi.filter((x) => x.tipo === "hosting");
  const usato = vivi.reduce((somma, x) => somma + (x.spazioUsatoMb ?? 0), 0);
  const quote = vivi.reduce((somma, x) => somma + (x.quotaMb ?? 0), 0);
  // Solo quello che fatturo davvero: non i servizi che non fatturo o compresi in un altro.
  const ricavi = fatturoAllAnno(vivi);
  const costo = annuo(s.costoCentesimi, s.costoCiclo);
  const ordinati = [...servizi].sort((a, b) => (b.spazioUsatoMb ?? -1) - (a.spazioUsatoMb ?? -1) || a.nome.localeCompare(b.nome));
  const massimo = Math.max(1, ...servizi.map((x) => x.spazioUsatoMb ?? 0));

  return (
    <>
      <div className="testa">
        <div>
          <span className="sopra">
            <Link href="/server" className="link">
              Server
            </Link>
            {s.nomeFornitore ? ` · ${s.nomeFornitore}` : ""}
          </span>
          <h1>
            {s.nome} <DaVerificare si={s.daVerificare} />
          </h1>
        </div>
        <div className="azioni">
          <Link href={`/server/${s.id}/modifica`} className="pulsante">
            Modifica
          </Link>
          <Link href={`/servizi/nuovo?server=${s.id}`} className="pulsante primo">
            Nuovo servizio qui
          </Link>
        </div>
      </div>

      <div className="cifre">
        <div className="cifra">
          <span className="etichetta">Siti ospitati</span>
          <span className="valore">{siti.length}</span>
        </div>
        <div className="cifra">
          <span className="etichetta">Spazio usato</span>
          <span className="valore">{usato ? spazio(usato) : "—"}</span>
          <span className="nota">
            {s.discoGb ? `su ${s.discoGb} GB di disco` : quote ? `quote assegnate: ${spazio(quote)}` : " "}
          </span>
        </div>
        <div className="cifra">
          <span className="etichetta">Costo annuo</span>
          <span className="valore">{euroTondo(costo)}</span>
        </div>
        <div className="cifra">
          <span className="etichetta">Ricavi dei servizi qui</span>
          <span className="valore">{euroTondo(ricavi)}</span>
        </div>
        <div className="cifra">
          <span className="etichetta">Margine</span>
          <span className="valore">{euroTondo(ricavi - costo)}</span>
        </div>
      </div>

      <section className="sezione">
        <dl className="dati">
          <Dato etichetta="Indirizzo IP"><span className="mono">{s.ip}</span></Dato>
          <Dato etichetta="Nome host"><span className="mono">{s.hostname}</span></Dato>
          <Dato etichetta="Tipo">{TIPI_SERVER[s.tipo]}</Dato>
          <Dato etichetta="Stato">
            {STATI_SERVER[s.stato]}
            {s.dismissione ? ` · dismissione il ${dataBreve(s.dismissione)}` : ""}
          </Dato>
          <Dato etichetta="Datacenter">{s.datacenter}</Dato>
          <Dato etichetta="Sistema operativo">{s.sistema}</Dato>
          <Dato etichetta="Pannello">{s.pannello}</Dato>
          <Dato etichetta="Costo">{s.costoCentesimi !== null ? `${euro(s.costoCentesimi)} ${s.costoCiclo ? CICLI[s.costoCiclo] : ""}` : null}</Dato>
          <Dato etichetta="Prossimo rinnovo">
            {s.scadenza ? (
              <>
                {dataBreve(s.scadenza)}
                {s.rinnovoAutomatico ? " · si rinnova da solo" : ""}
              </>
            ) : null}
          </Dato>
          <Dato etichetta="Di un cliente">{s.clienteId ? <Link className="link" href={`/clienti/${s.clienteId}`}>{s.nomeCliente}</Link> : null}</Dato>
          <Dato etichetta="Accesso (1Password)">{s.voce1Password}</Dato>
          <Dato etichetta="Origine del dato">{FONTI[s.fonte]}</Dato>
        </dl>
        {s.note ? <p className="testo-lungo" style={{ marginTop: 14 }}>{s.note}</p> : null}
      </section>

      <section className="sezione">
        <div className="testa-sezione">
          <h2>Servizi su questo server · {servizi.length}</h2>
          <Link href={`/servizi?server=${s.id}`} className="link">
            Apri nei servizi
          </Link>
        </div>
        {servizi.length === 0 ? (
          <p className="vuoto">Nessun servizio collegato a questo server.</p>
        ) : (
          <table className="tabella a-elenco">
            <thead>
              <tr>
                <th>Sito</th>
                <th>Cliente</th>
                <th className="num">Spazio usato</th>
                <th className="num">Quota</th>
                <th className="num">Caselle</th>
                <th>Scadenza</th>
                <th>Stato</th>
                <th className="num">Lo fatturo</th>
              </tr>
            </thead>
            <tbody>
              {ordinati.map((x) => (
                <tr key={x.id}>
                  <td className="principale">
                    <Link href={`/servizi/${x.id}`}>{x.nome}</Link>
                    <span className="sotto">
                      {TIPI_SERVIZIO[x.tipo]}
                      {x.utenteServer ? ` · ${x.utenteServer}` : ""} <DaVerificare si={x.daVerificare} />
                    </span>
                  </td>
                  <td>{x.nomeCliente ?? <span className="t3">Senza cliente</span>}</td>
                  <td className="num" data-etichetta="Spazio">
                    {spazio(x.spazioUsatoMb)}
                    {x.spazioUsatoMb ? (
                      <span className="barra-uso" style={{ marginLeft: "auto" }}>
                        <span style={{ width: `${Math.round(((x.spazioUsatoMb ?? 0) / massimo) * 100)}%` }} />
                      </span>
                    ) : null}
                  </td>
                  <td className="num" data-etichetta="Quota">
                    {x.quotaMb ? spazio(x.quotaMb) : <span className="t3">—</span>}
                  </td>
                  <td className="num" data-etichetta="Caselle">
                    {x.caselle ?? <span className="t3">—</span>}
                  </td>
                  <td>
                    <Scadenza data={x.scadenza} oggi={oggi} stato={x.statoVero} />
                  </td>
                  <td className="lato">
                    <Stato stato={x.statoVero} />
                  </td>
                  <td className="num lato">
                    <LoFatturo s={x} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
