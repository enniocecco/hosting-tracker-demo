import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { collegaRiga } from "@/actions/fatture";
import { eliminaServizio, segnaVerificato } from "@/actions/servizi";
import { Attesa, TitoloInAttesa } from "@/components/Attesa";
import { Elimina } from "@/components/Elimina";
import { ChiGestisce, ChiPaga, IntestatoA, LoFatturo, ProssimaFattura } from "@/components/gestione";
import { DaVerificare, Stato } from "@/components/pezzi";
import { PulsanteAzione } from "@/components/PulsanteAzione";
import { opzioni, servizio } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { dataBreve, distanza } from "@/lib/date";
import { FONTI, TIPI_SERVIZIO } from "@/lib/etichette";
import { controlli } from "@/lib/gestione";
import { euro } from "@/lib/importi";
import { campiVisibili } from "@/lib/visibili";
import { ModuloServizio } from "@/viste/ModuloServizio";

// Titolo fisso: leggere il nome dal database bloccherebbe la pagina istantanea.
export const metadata = { title: "Servizio" };

export default function PaginaServizio({ params }: PageProps<"/servizi/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <TitoloInAttesa />
          <Attesa righe={10} />
        </>
      }
    >
      <Contenuto params={params} />
    </Suspense>
  );
}

async function Contenuto({ params }: { params: PageProps<"/servizi/[id]">["params"] }) {
  await richiediAccesso();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [dati, scelte] = await Promise.all([servizio(Number(id)), opzioni()]);
  if (!dati) notFound();
  const { servizio: s, salvato, oggi, righe, daCollegare, compresoIn } = dati;
  const daControllare = controlli(s, oggi);
  const vedo = campiVisibili(s);

  return (
    <>
      <div className="testa">
        <div>
          <span className="sopra">
            {TIPI_SERVIZIO[s.tipo]}
            {s.clienteId ? (
              <>
                {" · "}
                <Link href={`/clienti/${s.clienteId}`} className="link">
                  {s.nomeCliente}
                </Link>
              </>
            ) : (
              " · senza cliente"
            )}
          </span>
          <h1>
            {s.nome} <DaVerificare si={s.daVerificare} />
          </h1>
        </div>
        <div className="azioni">
          <Link href={`/servizi/nuovo?da=${s.id}`} className="pulsante">
            Crea simile
          </Link>
          {s.daVerificare ? (
            <PulsanteAzione azione={segnaVerificato.bind(null, s.id)} etichetta="Confermo" fatto="Confermato." primo />
          ) : null}
        </div>
      </div>

      <dl className="dati riassunto">
        <div>
          <dt>Chi lo gestisce</dt>
          <dd>
            <ChiGestisce s={s} />
          </dd>
        </div>
        <div>
          <dt>Intestato a · account</dt>
          <dd>
            <IntestatoA s={s} />
          </dd>
        </div>
        <div>
          <dt>Paga il fornitore</dt>
          <dd>
            <ChiPaga s={s} />
          </dd>
        </div>
        <div>
          <dt>Lo fatturo</dt>
          <dd>
            <LoFatturo s={s} />
          </dd>
        </div>
        {vedo.prossimaFattura ? (
          <div>
            <dt>Prossima fattura</dt>
            <dd>
              <ProssimaFattura s={s} />
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Scadenza</dt>
          <dd>
            {s.scadenza ? (
              <>
                <span className={s.scadenza < oggi && s.statoVero !== "disdetto" ? "rosso" : undefined}>{dataBreve(s.scadenza)}</span>
                <span className="t2"> · {s.rinnovoAutomatico ? "si rinnova da solo" : "non si rinnova da solo"}</span>
                {s.statoVero !== "disdetto" ? <span className="sotto">{distanza(oggi, s.scadenza)}</span> : null}
              </>
            ) : (
              <span className="t3">Nessuna</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Stato</dt>
          <dd>
            <Stato stato={s.statoVero} />
          </dd>
        </div>
        {daControllare.length > 0 ? (
          <div>
            <dt>Da controllare</dt>
            <dd>{daControllare.join(" · ")}</dd>
          </div>
        ) : null}
      </dl>

      <ModuloServizio
        servizio={salvato}
        opzioni={scelte}
        compresoIn={compresoIn}
        annullaHref={s.clienteId ? `/clienti/${s.clienteId}` : "/servizi"}
        extra={<Elimina azione={eliminaServizio} id={s.id} cosa="questo servizio" conseguenze={
          s.chiaveImport
            ? "Le righe di fattura collegate restano. Il servizio era stato creato in automatico: i prossimi aggiornamenti non lo ricreeranno."
            : "Le righe di fattura collegate restano, senza collegamento."
        } />}
        fatture={
          <>
            <section className="sezione">
              <div className="testa-sezione">
                <h2>Righe di fattura collegate · {righe.length}</h2>
                <span className="t3">Origine del dato: {FONTI[s.fonte].toLowerCase()}</span>
              </div>
              {righe.length === 0 ? (
                <p className="vuoto">Nessuna riga collegata.</p>
              ) : (
                <table className="tabella a-elenco">
                  <thead>
                    <tr>
                      <th>Fattura</th>
                      <th>Descrizione</th>
                      <th className="num">Importo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {righe.map((r) => (
                      <tr key={r.id}>
                        <td className="principale nowrap">
                          <Link href={`/fatture/${r.fatturaId}`}>
                            {r.numero ? `N. ${r.numero}` : "Fattura"} del {dataBreve(r.data)}
                          </Link>
                        </td>
                        <td className="testo-lungo">{r.descrizione}</td>
                        <td className="num lato">{euro(r.importo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {daCollegare.length > 0 ? (
              <section className="sezione">
                <div className="testa-sezione">
                  <h2>Righe dello stesso cliente senza servizio · {daCollegare.length}</h2>
                </div>
                <table className="tabella a-elenco">
                  <thead>
                    <tr>
                      <th>Fattura</th>
                      <th>Descrizione</th>
                      <th className="num">Importo</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {daCollegare.map((r) => (
                      <tr key={r.id}>
                        <td className="principale nowrap">
                          <Link href={`/fatture/${r.fatturaId}`}>
                            {r.numero ? `N. ${r.numero}` : "Fattura"} del {dataBreve(r.data)}
                          </Link>
                        </td>
                        <td className="testo-lungo">{r.descrizione}</td>
                        <td className="num lato">{euro(r.importo)}</td>
                        <td className="num">
                          <PulsanteAzione
                            azione={collegaRiga.bind(null, r.id, s.id)}
                            etichetta="Collega qui"
                            fatto="Collegata."
                            piccolo
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : null}
          </>
        }
      />
    </>
  );
}
