import Link from "next/link";
import { Suspense } from "react";

import { Attesa } from "@/components/Attesa";
import { ElencoDomini } from "@/components/ElencoDomini";
import { compresoInParole } from "@/components/gestione";
import { tuttiIServer, tuttiIServizi } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { oggiIso } from "@/lib/date";
import { leggiIpSito } from "@/lib/sito";

export const metadata = { title: "Domini" };

export default function PaginaDomini() {
  return (
    <>
      <div className="testa">
        <h1>Domini</h1>
        <div className="azioni">
          <Link href="/servizi/nuovo?tipo=dominio" className="pulsante primo">
            Nuovo dominio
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
  const oggi = oggiIso();
  const [servizi, server] = await Promise.all([tuttiIServizi(oggi), tuttiIServer(oggi)]);
  const serverPerIp = new Map(server.filter((s) => s.ip).map((s) => [s.ip!, s.nome]));
  // L'hosting dello stesso dominio dice su che server sta il sito.
  const hosting = new Map(
    servizi.filter((s) => s.tipo === "hosting" && s.nomeServer).map((s) => [s.nome.toLowerCase(), s]),
  );
  const domini = servizi
    .filter((s) => s.tipo === "dominio")
    .map((d) => {
      const h = hosting.get(d.nome.toLowerCase());
      const sito = leggiIpSito(d.ipSito);
      return {
        id: d.id,
        nome: d.nome,
        clienteId: d.clienteId,
        nomeCliente: d.nomeCliente,
        registrar: d.nomeRegistrar ?? d.nomeFornitore,
        account: d.account,
        accountNome: d.accountNome,
        gestione: d.gestione,
        pagaFornitore: d.pagaFornitore,
        fatturazione: d.fatturazione,
        compresoIn: compresoInParole(d),
        scadenza: d.scadenza,
        statoVero: d.statoVero,
        nameserver: d.nameserver,
        dnsPresso: d.dnsPresso,
        ipSito: d.ipSito,
        ip: sito.ip,
        ipDove: sito.dove,
        sitoSu: sito.ip ? (serverPerIp.get(sito.ip) ?? null) : null,
        postaPresso: d.postaPresso,
        mx: d.mx,
        hostingSu: h?.nomeServer ?? d.nomeServer,
        hostingId: h?.id ?? null,
        daVerificare: d.daVerificare,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome));
  return <ElencoDomini domini={domini} oggi={oggi} />;
}
