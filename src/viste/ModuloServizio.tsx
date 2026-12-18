"use client";

import Link from "next/link";
import { useState } from "react";

import { salvaServizio } from "@/actions/servizi";
import { Area, Campo, Importo, Selezione, Spunta } from "@/components/campi";
import { Modulo } from "@/components/Modulo";
import type { Fatturazione, Pagatore, Parte, Servizio, TipoServizio } from "@/db/schema";
import {
  ACCOUNT,
  FATTURAZIONE,
  FONTI,
  GESTIONE,
  INTESTATARIO,
  PAGA,
  STATI_SERVIZIO,
  TIPI_SERVIZIO,
  voci,
} from "@/lib/etichette";
import { campiVisibili } from "@/lib/visibili";

type Opzione = readonly [number, string];

/** Una scelta del menu: vuota vuol dire «da verificare». */
function scelta<T extends string>(valore: string): T | null {
  return valore === "" ? null : (valore as T);
}

function mbInCampo(mb: number | null | undefined): string {
  if (mb === null || mb === undefined) return "";
  return mb >= 1024 ? `${(mb / 1024).toFixed(1).replace(/\.0$/, "").replace(".", ",")} GB` : `${mb} MB`;
}

/**
 * Il modulo del servizio: nuovo, modifica e «Crea simile».
 *
 * Si vedono solo i campi che servono per le scelte fatte (lib/visibili): il tipo
 * decide registrar o fornitore, server e sezioni tecniche; «Lo fatturo» i campi della
 * fattura; «Chi paga il fornitore» il costo. Un campo che sparisce resta nel modulo,
 * nascosto: si salva com'era e torna con il suo valore se la scelta cambia.
 *
 * Un campo che dipende da un altro viene dopo, nello stesso gruppo: quando compare o
 * sparisce, il campo appena cambiato resta fermo.
 */
export function ModuloServizio({
  servizio,
  opzioni,
  compresoIn = [],
  annullaHref,
  extra,
  fatture,
}: {
  servizio: Partial<Servizio> & { id?: number };
  opzioni: { clienti: readonly Opzione[]; fornitori: readonly Opzione[]; server: readonly Opzione[] };
  /** In cosa può essere compreso: gli altri servizi dello stesso cliente. */
  compresoIn?: readonly Opzione[];
  annullaHref: string;
  extra?: React.ReactNode;
  /** Sotto il modulo: le righe di fattura collegate e da collegare. Spariscono con «Lo fatturo: No». */
  fatture?: React.ReactNode;
}) {
  const s = servizio;
  const [tipo, segnaTipo] = useState<TipoServizio>(s.tipo ?? "hosting");
  const [gestione, segnaGestione] = useState(s.gestione ?? null);
  const [intestatario, segnaIntestatario] = useState(s.intestatario ?? null);
  const [account, segnaAccount] = useState(s.account ?? null);
  const [pagaFornitore, segnaPaga] = useState(s.pagaFornitore ?? null);
  const [fatturazione, segnaFatturazione] = useState(s.fatturazione ?? null);
  const vedo = campiVisibili({ tipo, gestione, intestatario, account, pagaFornitore, fatturazione });

  return (
    <>
      <Modulo
        azione={salvaServizio.bind(null, s.id ?? null)}
        pulsante={s.id ? "Salva le modifiche" : "Aggiungi il servizio"}
        annulla={
          <Link href={annullaHref} className="testuale">
            Annulla
          </Link>
        }
        extra={extra}
      >
        <div className="gruppo">
          <div className="righe-campi">
            <Selezione
              nome="tipo"
              etichetta="Tipo"
              valore={tipo}
              opzioni={voci(TIPI_SERVIZIO)}
              vuota={false}
              cambia={(v) => segnaTipo(v as TipoServizio)}
            />
            <Campo nome="nome" etichetta="Nome (per esempio il dominio)" valore={s.nome} obbligatorio className="doppio" />
            <Selezione nome="clienteId" etichetta="Cliente" valore={s.clienteId} opzioni={opzioni.clienti} vuota="Senza cliente" />
            <Campo nome="prossimoRinnovo" etichetta="Scadenza" tipo="date" valore={s.prossimoRinnovo} />
            <Spunta nome="rinnovoAutomatico" etichetta="Si rinnova da solo" valore={s.rinnovoAutomatico ?? false} />
            {/* Registrar e fornitore stanno nello stesso posto: se ne vede uno. */}
            <Selezione
              nome="registrarId"
              etichetta="Registrar"
              valore={s.registrarId ?? (s.tipo === "dominio" ? s.fornitoreId : null)}
              opzioni={opzioni.fornitori}
              nascosto={!vedo.registrar}
            />
            <Selezione
              nome="fornitoreId"
              etichetta="Fornitore"
              valore={s.fornitoreId}
              opzioni={opzioni.fornitori}
              nascosto={!vedo.fornitore}
            />
            <Selezione
              nome="serverId"
              etichetta="Server su cui sta"
              valore={s.serverId}
              opzioni={opzioni.server}
              nascosto={!vedo.server}
            />
          </div>
        </div>

        <div className="gruppo">
          <h2>Gestione e fatturazione</h2>
          <div className="righe-campi">
            {/* Ogni nome sta sotto la sua scelta: quando compare, gli altri campi non si spostano. */}
            <div className="pila">
              <Selezione
                nome="gestione"
                etichetta="Chi lo gestisce"
                valore={gestione}
                opzioni={voci(GESTIONE)}
                vuota="Da verificare"
                cambia={(v) => segnaGestione(scelta<Parte>(v))}
              />
              <Campo
                nome="gestoreNome"
                etichetta="Chi è"
                valore={s.gestoreNome}
                segnaposto="Studio, agenzia, persona"
                nascosto={!vedo.gestoreNome}
              />
            </div>
            <div className="pila">
              <Selezione
                nome="intestatario"
                etichetta="Intestato a"
                valore={intestatario}
                opzioni={voci(INTESTATARIO)}
                vuota="Da verificare"
                cambia={(v) => segnaIntestatario(scelta<Parte>(v))}
              />
              <Campo nome="intestatarioNome" etichetta="A chi" valore={s.intestatarioNome} nascosto={!vedo.intestatarioNome} />
            </div>
            <div className="pila">
              <Selezione
                nome="account"
                etichetta="Su che account"
                valore={account}
                opzioni={voci(ACCOUNT)}
                vuota="Da verificare"
                cambia={(v) => segnaAccount(scelta<Parte>(v))}
              />
              <Campo nome="accountNome" etichetta="Di chi è l'account" valore={s.accountNome} nascosto={!vedo.accountNome} />
            </div>
            <Selezione
              nome="fatturazione"
              etichetta="Lo fatturo"
              valore={fatturazione}
              opzioni={voci(FATTURAZIONE)}
              vuota="Da verificare"
              cambia={(v) => segnaFatturazione(scelta<Fatturazione>(v))}
              className="a-capo"
            />
            {/* «Compreso in» e il prezzo non si vedono mai insieme: stanno nello stesso posto. */}
            <Selezione
              nome="compresoInId"
              etichetta="Compreso in"
              valore={s.compresoInId}
              opzioni={compresoIn}
              nascosto={!vedo.compresoIn}
            />
            <Importo
              nome="prezzo"
              etichetta="Quanto lo fatturo"
              centesimi={s.prezzoCentesimi}
              ciclo={s.prezzoCiclo}
              nascosto={!vedo.prezzo}
            />
            <Campo
              nome="prossimaFattura"
              etichetta="Prossima fattura"
              tipo="date"
              valore={s.prossimaFattura}
              nascosto={!vedo.prossimaFattura}
            />
          </div>
        </div>

        <div className="gruppo">
          <h2>Presso il fornitore</h2>
          <div className="righe-campi">
            <Selezione
              nome="pagaFornitore"
              etichetta="Chi paga il fornitore"
              valore={pagaFornitore}
              opzioni={voci(PAGA)}
              vuota="Da verificare"
              cambia={(v) => segnaPaga(scelta<Pagatore>(v))}
            />
            <Importo
              nome="costo"
              etichetta="Costo per me"
              centesimi={s.costoCentesimi}
              ciclo={s.costoCiclo}
              nascosto={!vedo.costo}
            />
            <Selezione
              nome="stato"
              etichetta="Stato"
              valore={s.stato ?? "attivo"}
              opzioni={voci(STATI_SERVIZIO)}
              vuota={false}
              className="a-capo"
            />
            <Campo nome="dataInizio" etichetta="Inizio" tipo="date" valore={s.dataInizio} />
          </div>
        </div>

        <details className="gruppo" open={tipo === "dominio" || tipo === "dns"} hidden={!vedo.dominio}>
          <summary>
            <h2 style={{ display: "inline" }}>Dominio</h2>
          </summary>
          <div className="righe-campi" style={{ marginTop: 12 }}>
            <Campo nome="nameserver" etichetta="Nameserver" valore={s.nameserver} className="doppio" />
            <Campo nome="dnsPresso" etichetta="DNS gestiti da" valore={s.dnsPresso} />
            <Campo nome="ipSito" etichetta="Il sito punta a (record A)" valore={s.ipSito} />
            <Campo nome="mx" etichetta="Record MX (dove va la posta)" valore={s.mx} className="doppio" />
          </div>
        </details>

        <details className="gruppo" open={tipo === "hosting"} hidden={!vedo.hosting}>
          <summary>
            <h2 style={{ display: "inline" }}>Hosting</h2>
          </summary>
          <div className="righe-campi" style={{ marginTop: 12 }}>
            <Campo nome="utenteServer" etichetta="Utente sul server" valore={s.utenteServer} />
            <Campo nome="spazioUsato" etichetta="Spazio usato" valore={mbInCampo(s.spazioUsatoMb)} segnaposto="es. 850 MB" />
            <Campo nome="quota" etichetta="Quota" valore={mbInCampo(s.quotaMb)} segnaposto="es. 10 GB" />
            <Campo nome="php" etichetta="PHP" valore={s.php} />
            <Campo nome="cms" etichetta="CMS" valore={s.cms} segnaposto="WordPress" />
            <Campo nome="cmsVersione" etichetta="Versione del CMS" valore={s.cmsVersione} />
            <Campo nome="databaseN" etichetta="Database" valore={s.databaseN} />
          </div>
        </details>

        <details className="gruppo" open={tipo === "email" || tipo === "dominio"} hidden={!vedo.email}>
          <summary>
            <h2 style={{ display: "inline" }}>Email</h2>
          </summary>
          <div className="righe-campi" style={{ marginTop: 12 }}>
            <Campo nome="caselle" etichetta="Caselle" valore={s.caselle} />
            <Campo nome="postaPresso" etichetta="La posta sta da" valore={s.postaPresso} />
          </div>
        </details>

        <div className="gruppo">
          <h2>Altro</h2>
          <div className="righe-campi">
            <Campo
              nome="voce1Password"
              etichetta="Accesso: voce su 1Password"
              valore={s.voce1Password}
              aiuto="Solo il nome della voce, mai la password."
            />
            <Selezione nome="fonte" etichetta="Da dove viene il dato" valore={s.fonte ?? "manuale"} opzioni={voci(FONTI)} vuota={false} />
            <Spunta nome="daVerificare" etichetta="Da verificare" valore={s.daVerificare ?? false} />
            <Area nome="note" etichetta="Note" valore={s.note} className="largo" />
          </div>
        </div>
      </Modulo>
      {fatture ? <div hidden={!vedo.fatture}>{fatture}</div> : null}
    </>
  );
}
