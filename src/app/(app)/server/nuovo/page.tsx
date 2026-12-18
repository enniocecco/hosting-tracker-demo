import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { opzioni } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { ModuloServer } from "@/viste/ModuloServer";

export const metadata = { title: "Nuovo server" };

export default function PaginaNuovoServer() {
  return (
    <>
      <div className="testa">
        <h1>Nuovo server</h1>
      </div>
      <Suspense fallback={<Attesa righe={6} />}>
        <Contenuto />
      </Suspense>
    </>
  );
}

async function Contenuto() {
  await richiediAccesso();
  return <ModuloServer server={{}} opzioni={await opzioni()} annullaHref="/server" />;
}
