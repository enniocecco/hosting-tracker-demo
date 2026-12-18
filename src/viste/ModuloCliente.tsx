import Link from "next/link";

import { salvaCliente } from "@/actions/clienti";
import { Area, Campo, Spunta } from "@/components/campi";
import { Modulo } from "@/components/Modulo";
import type { Cliente } from "@/db/schema";

export function ModuloCliente({
  cliente,
  annullaHref,
  extra,
}: {
  cliente: Partial<Cliente> & { id?: number };
  annullaHref: string;
  extra?: React.ReactNode;
}) {
  const c = cliente;
  return (
    <Modulo
      azione={salvaCliente.bind(null, c.id ?? null)}
      pulsante={c.id ? "Salva le modifiche" : "Aggiungi il cliente"}
      annulla={
        <Link href={annullaHref} className="testuale">
          Annulla
        </Link>
      }
      extra={extra}
    >
      <div className="gruppo">
        <div className="righe-campi">
          <Campo nome="nome" etichetta="Nome o ragione sociale" valore={c.nome} obbligatorio className="doppio" />
          <Campo nome="referente" etichetta="Referente" valore={c.referente} />
          <Campo nome="partitaIva" etichetta="Partita IVA" valore={c.partitaIva} />
          <Campo nome="codiceFiscale" etichetta="Codice fiscale" valore={c.codiceFiscale} />
          <Campo nome="ficId" etichetta="Id su Fatture in Cloud" valore={c.ficId} />
          <Campo nome="email" etichetta="Email" tipo="email" valore={c.email} />
          <Campo nome="telefono" etichetta="Telefono" tipo="tel" valore={c.telefono} />
          <Campo nome="indirizzo" etichetta="Indirizzo" valore={c.indirizzo} />
          <Area nome="note" etichetta="Note" valore={c.note} className="largo" />
          <Spunta nome="daVerificare" etichetta="Da verificare" valore={c.daVerificare ?? false} />
        </div>
      </div>
    </Modulo>
  );
}
