import { Suspense } from "react";

import { esci } from "@/actions/accesso";
import { AggiornaFic } from "@/components/AggiornaFic";
import { Attesa } from "@/components/Attesa";
import { SceltaTema } from "@/components/SceltaTema";
import { conteggi, ultimeImportazioni } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { fonteCollegata } from "@/lib/fic/fonte";
import { modalitaDemo } from "@/lib/modalita";

export const metadata = { title: "Impostazioni" };

export default function PaginaImpostazioni() {
  return (
    <>
      <div className="testa">
        <h1>Impostazioni</h1>
      </div>

      <section className="gruppo" style={{ maxWidth: 720 }}>
        <h2>Tema</h2>
        <SceltaTema />
      </section>

      <Suspense fallback={<Attesa righe={4} />}>
        <Contenuto />
      </Suspense>

      <section className="gruppo" style={{ maxWidth: 720 }}>
        <h2>Accesso</h2>
        {modalitaDemo() ? (
          <p className="t2">Nella demo si entra senza password: i dati sono inventati.</p>
        ) : (
          <form action={esci}>
            <button type="submit" className="pulsante">
              Esci
            </button>
          </form>
        )}
      </section>
    </>
  );
}

async function Contenuto() {
  await richiediAccesso();
  const [numeri, importazioni] = await Promise.all([conteggi(), ultimeImportazioni()]);
  const formato = new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" });
  return (
    <>
      <section className="gruppo" style={{ maxWidth: 720 }}>
        <h2>Fatture in Cloud</h2>
        <p className="t2" style={{ marginBottom: 12 }}>
          Clienti e fatture si leggono e basta. Ripetere l&apos;aggiornamento non crea doppioni.
        </p>
        <AggiornaFic configurato={fonteCollegata() !== null} />
        {importazioni.length > 0 ? (
          <table className="tabella" style={{ marginTop: 16 }}>
            <thead>
              <tr>
                <th>Quando</th>
                <th>Esito</th>
              </tr>
            </thead>
            <tbody>
              {importazioni.map((i) => (
                <tr key={i.id}>
                  <td className="nowrap">{formato.format(i.iniziata)}</td>
                  <td>
                    {i.esito === "ok" && i.conteggi
                      ? `${i.conteggi.fatture} fatture, ${i.conteggi.clienti} clienti, ${i.conteggi.serviziNuovi} servizi nuovi`
                      : (i.esito ?? "In corso")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>
      <section className="gruppo" style={{ maxWidth: 720 }}>
        <h2>Nel database</h2>
        <dl className="dati">
          <div>
            <dt>Clienti</dt>
            <dd>{numeri.clienti}</dd>
          </div>
          <div>
            <dt>Servizi</dt>
            <dd>{numeri.servizi}</dd>
          </div>
          <div>
            <dt>Domini</dt>
            <dd>{numeri.domini}</dd>
          </div>
          <div>
            <dt>Server</dt>
            <dd>{numeri.server}</dd>
          </div>
          <div>
            <dt>Servizi da verificare</dt>
            <dd>{numeri.daVerificare}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
