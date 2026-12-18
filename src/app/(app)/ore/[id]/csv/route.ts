import { riepilogoPacchetto } from "@/db/dati";
import { accessoConsentito } from "@/lib/auth";
import { perNomeFile, testoCsv } from "@/lib/csv";
import { dataBreve } from "@/lib/date";
import { ore, tempoPerCampo } from "@/lib/ore";

/** Le attività del pacchetto e le ore rimaste, da mandare al cliente. Niente prezzi né note. */
export async function GET(_request: Request, { params }: RouteContext<"/ore/[id]/csv">) {
  if (!(await accessoConsentito())) return new Response("Accesso richiesto", { status: 401 });
  const { id } = await params;
  const dati = /^\d+$/.test(id) ? await riepilogoPacchetto(Number(id)) : null;
  if (!dati) return new Response("Pacchetto non trovato", { status: 404 });
  const { pacchetto: p, attivita, saldo: s } = dati;

  const righe: unknown[][] = [
    ["Data", "Attività", "Sito", "Tempo", "Ore"],
    ...attivita.map((a) => [dataBreve(a.data), a.descrizione, a.sito ?? "", tempoPerCampo(a.minuti), ore(a.minuti)]),
    [],
    ["", "Ore comprate", "", "", ore(p.minuti)],
    ["", "Ore usate", "", "", ore(s.usati)],
    s.inPiu > 0 ? ["", "Ore in più", "", "", ore(s.inPiu)] : ["", "Ore rimaste", "", "", ore(s.rimasti)],
  ];
  return new Response(testoCsv(righe), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ore-${perNomeFile(p.nomeCliente)}-${p.acquistato}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
