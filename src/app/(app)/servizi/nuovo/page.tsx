import Link from "next/link";
import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { opzioni, servizioDaCopiare } from "@/db/dati";
import { tipoServizio, type TipoServizio } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { servizioSimile } from "@/lib/simile";
import { ModuloServizio } from "@/viste/ModuloServizio";

export const metadata = { title: "Nuovo servizio" };

export default function PaginaNuovoServizio({ searchParams }: PageProps<"/servizi/nuovo">) {
  return (
    <Suspense
      fallback={
        <>
          <div className="testa">
            <h1>Nuovo servizio</h1>
          </div>
          <Attesa righe={6} />
        </>
      }
    >
      <Contenuto searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenuto({ searchParams }: { searchParams: PageProps<"/servizi/nuovo">["searchParams"] }) {
  await richiediAccesso();
  const [scelte, p] = await Promise.all([opzioni(), searchParams]);
  const numero = (v: unknown) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null);

  // «Crea simile»: parte da un servizio esistente. Niente si salva prima di «Aggiungi».
  const da = numero(p.da);
  const origine = da ? await servizioDaCopiare(da) : null;
  if (origine) {
    const o = origine.servizio;
    return (
      <>
        <div className="testa">
          <div>
            <span className="sopra">
              Simile a{" "}
              <Link href={`/servizi/${o.id}`} className="link">
                {o.nome}
              </Link>
            </span>
            <h1>Nuovo servizio</h1>
          </div>
        </div>
        <ModuloServizio
          servizio={servizioSimile(o)}
          opzioni={scelte}
          compresoIn={origine.compresoIn}
          annullaHref={`/servizi/${o.id}`}
        />
      </>
    );
  }

  const tipo = (tipoServizio.enumValues as readonly string[]).includes(String(p.tipo))
    ? (p.tipo as TipoServizio)
    : "hosting";
  const clienteId = numero(p.cliente);
  return (
    <>
      <div className="testa">
        <h1>Nuovo servizio</h1>
      </div>
      <ModuloServizio
        servizio={{ tipo, clienteId, serverId: numero(p.server), fonte: "manuale" }}
        opzioni={scelte}
        annullaHref={clienteId ? `/clienti/${clienteId}` : "/servizi"}
      />
    </>
  );
}
