import Link from "next/link";

import { salvaFornitore } from "@/actions/fornitori";
import { Area, Campo, Spunta } from "@/components/campi";
import { Modulo } from "@/components/Modulo";
import type { Fornitore } from "@/db/schema";

export function ModuloFornitore({
  fornitore: f,
  extra,
}: {
  fornitore: Partial<Fornitore> & { id?: number };
  extra?: React.ReactNode;
}) {
  return (
    <Modulo
      azione={salvaFornitore.bind(null, f.id ?? null)}
      pulsante={f.id ? "Salva le modifiche" : "Aggiungi il fornitore"}
      annulla={
        <Link href="/fornitori" className="testuale">
          Annulla
        </Link>
      }
      extra={extra}
    >
      <div className="gruppo">
        <div className="righe-campi">
          <Campo nome="nome" etichetta="Nome" valore={f.nome} obbligatorio />
          <Campo nome="categoria" etichetta="Cosa fornisce" valore={f.categoria} segnaposto="Registrar, hosting, email…" />
          <Campo nome="pannello" etichetta="Link al pannello" valore={f.pannello} segnaposto="https://" />
          <Spunta nome="mioAccount" etichetta="Ho un account qui" valore={f.mioAccount ?? false} />
          <Campo
            nome="voce1Password"
            etichetta="Accesso: voce su 1Password"
            valore={f.voce1Password}
            aiuto="Solo il nome della voce, mai la password."
          />
          <Area nome="note" etichetta="Note" valore={f.note} className="largo" />
        </div>
      </div>
    </Modulo>
  );
}
