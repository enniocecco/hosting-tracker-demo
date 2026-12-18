import Link from "next/link";
import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { ElencoClienti } from "@/components/ElencoClienti";
import { elencoClienti } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { oggiIso } from "@/lib/date";

export const metadata = { title: "Clienti" };

export default function PaginaClienti() {
  return (
    <>
      <div className="testa">
        <h1>Clienti</h1>
        <div className="azioni">
          <Link href="/clienti/nuovo" className="pulsante primo">
            Nuovo cliente
          </Link>
        </div>
      </div>
      <Suspense fallback={<Attesa righe={12} />}>
        <Contenuto />
      </Suspense>
    </>
  );
}

async function Contenuto() {
  await richiediAccesso();
  const elenco = await elencoClienti();
  return (
    <ElencoClienti
      annoScorso={Number(oggiIso().slice(0, 4)) - 1}
      clienti={elenco.map((c) => ({
        id: c.id,
        nome: c.nome,
        referente: c.referente,
        email: c.email,
        interno: c.interno,
        servizi: c.servizi,
        fatturoAnno: c.fatturoAnno,
        prossimaFattura: c.prossimaFattura?.data ?? null,
        daFatturare: c.daFatturare,
        daFatturareQuanti: c.daFatturareQuanti,
        scaduti: c.scaduti,
        daVerificare: c.daVerificare,
        daVerificareServizi: c.daVerificareServizi,
        fatturatoRecente: c.fatturatoRecente,
      }))}
    />
  );
}
