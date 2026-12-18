import Link from "next/link";

import { salvaServer } from "@/actions/server";
import { Area, Campo, Importo, Selezione, Spunta } from "@/components/campi";
import { Modulo } from "@/components/Modulo";
import type { Server } from "@/db/schema";
import { FONTI, PAGA, STATI_SERVER, TIPI_SERVER, voci } from "@/lib/etichette";

type Opzione = readonly [number, string];

export function ModuloServer({
  server: s,
  opzioni,
  annullaHref,
  extra,
}: {
  server: Partial<Server> & { id?: number };
  opzioni: { clienti: readonly Opzione[]; fornitori: readonly Opzione[] };
  annullaHref: string;
  extra?: React.ReactNode;
}) {
  return (
    <Modulo
      azione={salvaServer.bind(null, s.id ?? null)}
      pulsante={s.id ? "Salva le modifiche" : "Aggiungi il server"}
      annulla={
        <Link href={annullaHref} className="testuale">
          Annulla
        </Link>
      }
      extra={extra}
    >
      <div className="gruppo">
        <div className="righe-campi">
          <Campo nome="nome" etichetta="Nome" valore={s.nome} obbligatorio />
          <Selezione nome="fornitoreId" etichetta="Fornitore" valore={s.fornitoreId} opzioni={opzioni.fornitori} />
          <Selezione nome="tipo" etichetta="Tipo" valore={s.tipo ?? "vps"} opzioni={voci(TIPI_SERVER)} vuota={false} />
          <Campo nome="ip" etichetta="Indirizzo IP" valore={s.ip} />
          <Campo nome="hostname" etichetta="Nome host" valore={s.hostname} />
          <Campo nome="datacenter" etichetta="Datacenter" valore={s.datacenter} />
          <Campo nome="sistema" etichetta="Sistema operativo" valore={s.sistema} />
          <Campo nome="pannello" etichetta="Pannello" valore={s.pannello} segnaposto="Virtualmin" />
          <Campo nome="discoGb" etichetta="Disco (GB)" valore={s.discoGb} />
          <Selezione nome="clienteId" etichetta="Di un cliente" valore={s.clienteId} opzioni={opzioni.clienti} vuota="No, è tuo" />
          <Campo
            nome="voce1Password"
            etichetta="Accesso: voce su 1Password"
            valore={s.voce1Password}
            aiuto="Solo il nome della voce, mai password o chiavi."
            className="doppio"
          />
        </div>
      </div>
      <div className="gruppo">
        <h2>Costo e rinnovo</h2>
        <div className="righe-campi">
          <Importo nome="costo" etichetta="Costo" centesimi={s.costoCentesimi} ciclo={s.costoCiclo ?? "mensile"} />
          <Selezione nome="pagaFornitore" etichetta="Chi paga il fornitore" valore={s.pagaFornitore} opzioni={voci(PAGA)} vuota="Da verificare" />
          <Campo nome="prossimoRinnovo" etichetta="Prossimo rinnovo" tipo="date" valore={s.prossimoRinnovo} />
          <Spunta nome="rinnovoAutomatico" etichetta="Si rinnova da solo" valore={s.rinnovoAutomatico ?? true} />
          <Selezione nome="stato" etichetta="Stato" valore={s.stato ?? "attivo"} opzioni={voci(STATI_SERVER)} vuota={false} />
          <Campo nome="dismissione" etichetta="Dismissione" tipo="date" valore={s.dismissione} />
        </div>
      </div>
      <div className="gruppo">
        <h2>Altro</h2>
        <div className="righe-campi">
          <Selezione nome="fonte" etichetta="Da dove viene il dato" valore={s.fonte ?? "manuale"} opzioni={voci(FONTI)} vuota={false} />
          <Spunta nome="daVerificare" etichetta="Da verificare" valore={s.daVerificare ?? false} />
          <Area nome="note" etichetta="Note" valore={s.note} className="largo" />
        </div>
      </div>
    </Modulo>
  );
}
