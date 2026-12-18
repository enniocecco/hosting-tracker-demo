import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { CodaVerifica, type RigaCoda } from "@/components/CodaVerifica";
import { compresoInParole } from "@/components/gestione";
import { PacchettiProposti } from "@/components/PacchettiProposti";
import { codaVerifica, propostePacchettiOre } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { dataBreve } from "@/lib/date";
import { CICLI, TIPI_SERVIZIO } from "@/lib/etichette";
import { clienteSimile, controlli, proposte } from "@/lib/gestione";
import { euro } from "@/lib/importi";

export const metadata = { title: "Da verificare" };

export default function PaginaVerifica({ searchParams }: PageProps<"/verifica">) {
  return (
    <Suspense
      fallback={
        <>
          <div className="testa">
            <h1>Da verificare</h1>
          </div>
          <Attesa righe={12} />
        </>
      }
    >
      <Contenuto searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenuto({ searchParams }: { searchParams: PageProps<"/verifica">["searchParams"] }) {
  await richiediAccesso();
  const [dati, p, pacchetti] = await Promise.all([codaVerifica(), searchParams, propostePacchettiOre()]);
  const clientiVeri = dati.clienti.filter((c) => !c.interno);

  const righe: RigaCoda[] = dati.servizi.map((s) => {
    const haFatture = s.ultimaFattura !== null;
    const prop = proposte(s, {
      tipo: s.tipo,
      haFatture,
      serverMio: s.serverId !== null && s.serverClienteId === null,
      serverDelCliente: s.serverId !== null && s.serverClienteId !== null,
      fornitoreMioAccount: s.fornitoreMioAccount,
    });
    // Da dove viene «lo fatturo»: quanto e l'ultima fattura, o in cosa è compreso.
    const fatturaInParole = haFatture
      ? [s.prezzoCentesimi !== null ? `${euro(s.prezzoCentesimi)} ${s.prezzoCiclo ? CICLI[s.prezzoCiclo] : ""}`.trim() : null, `ultima ${dataBreve(s.ultimaFattura)}`]
          .filter(Boolean)
          .join(", ")
      : "nessuna fattura collegata";
    prop.fatturazione.daDove =
      prop.fatturazione.valore === "compreso" ? (compresoInParole(s) ?? fatturaInParole) : fatturaInParole;
    const simile = s.clienteId === null ? clienteSimile(s.nome, clientiVeri) : null;
    // Nei campi della coda gli importi salvati, anche se ora non contano.
    const salvato = dati.salvati.get(s.id) ?? s;
    const dove = s.nomeServer ?? s.nomeRegistrar ?? s.nomeFornitore;
    return {
      id: s.id,
      nome: s.nome,
      tipo: s.tipo,
      descrizione: [
        TIPI_SERVIZIO[s.tipo],
        s.clienteId ? s.nomeCliente : null,
        dove,
        s.scadenza ? `scade ${dataBreve(s.scadenza)}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      disdetto: s.statoVero === "disdetto",
      clienteId: s.clienteId,
      nomeCliente: s.nomeCliente,
      dove,
      proposte: prop,
      compresoInId: salvato.compresoInId,
      prezzoCentesimi: salvato.prezzoCentesimi,
      prezzoCiclo: salvato.prezzoCiclo,
      costoCentesimi: salvato.costoCentesimi,
      costoCiclo: salvato.costoCiclo,
      clienteProposto: simile?.id ?? null,
      // Le scelte e il cliente si vedono già nella riga: qui solo il resto.
      controlli: controlli(s, dati.oggi).filter((c) => c.startsWith("Non fatturato")),
    };
  });

  const cliente = typeof p.cliente === "string" && /^\d+$/.test(p.cliente) ? Number(p.cliente) : null;
  return (
    <CodaVerifica
      righe={righe}
      clienti={dati.clienti.map((c) => [c.id, c.nome] as const)}
      compresoIn={dati.compresoIn}
      oggiConfermati={dati.oggiConfermati}
      clienteIniziale={cliente}
      prima={
        pacchetti.length > 0 ? (
          <PacchettiProposti proposte={pacchetti} clienti={dati.clienti.map((c) => [c.id, c.nome] as const)} />
        ) : null
      }
    />
  );
}
