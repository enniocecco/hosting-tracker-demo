import { tuttiIServizi } from "@/db/dati";
import { accessoConsentito } from "@/lib/auth";
import { testoCsv } from "@/lib/csv";
import { oggiIso } from "@/lib/date";
import {
  ACCOUNT,
  CICLI,
  FATTURAZIONE,
  FONTI,
  GESTIONE,
  INTESTATARIO,
  PAGA,
  STATI_SERVIZIO,
  TIPI_SERVIZIO,
} from "@/lib/etichette";
import { filtraServizi, leggiFiltri } from "@/lib/filtri";
import { annuo, importoPerCampo } from "@/lib/importi";

/** I servizi con gli stessi filtri della tabella, per Excel o Numbers (separatore `;`). */
export async function GET(request: Request) {
  if (!(await accessoConsentito())) return new Response("Accesso richiesto", { status: 401 });
  const oggi = oggiIso();
  const filtri = leggiFiltri(new URL(request.url).searchParams);
  const elenco = filtraServizi(await tuttiIServizi(oggi), filtri, oggi);

  const intestazione = [
    "Nome",
    "Tipo",
    "Cliente",
    "Fornitore",
    "Registrar",
    "Server",
    "Stato",
    "Chi lo gestisce",
    "Intestato a",
    "Su che account",
    "Paga il fornitore",
    "Lo fatturo",
    "Compreso in",
    "Prossima fattura",
    "Ultima fattura",
    "Scadenza",
    "Rinnovo automatico",
    "Costo",
    "Ciclo costo",
    "Prezzo",
    "Ciclo prezzo",
    "Costo annuo",
    "Prezzo annuo",
    "Inizio",
    "Fonte",
    "Da verificare",
    "Note",
  ];
  const righe = elenco.map((s) => [
    s.nome,
    TIPI_SERVIZIO[s.tipo],
    s.nomeCliente,
    s.nomeFornitore,
    s.nomeRegistrar,
    s.nomeServer,
    STATI_SERVIZIO[s.statoVero],
    s.gestione ? (s.gestione === "altri" && s.gestoreNome ? s.gestoreNome : GESTIONE[s.gestione]) : "",
    s.intestatario ? (s.intestatario === "altri" && s.intestatarioNome ? s.intestatarioNome : INTESTATARIO[s.intestatario]) : "",
    s.account ? (s.account === "altri" && s.accountNome ? s.accountNome : ACCOUNT[s.account]) : "",
    s.pagaFornitore ? PAGA[s.pagaFornitore] : "",
    s.fatturazione ? FATTURAZIONE[s.fatturazione] : "",
    s.nomeCompresoIn,
    s.prossimaFattura,
    s.ultimaFattura,
    s.scadenza,
    s.rinnovoAutomatico ? "sì" : "no",
    importoPerCampo(s.costoCentesimi),
    s.costoCiclo ? CICLI[s.costoCiclo] : "",
    importoPerCampo(s.prezzoCentesimi),
    s.prezzoCiclo ? CICLI[s.prezzoCiclo] : "",
    importoPerCampo(annuo(s.costoCentesimi, s.costoCiclo)),
    importoPerCampo(annuo(s.prezzoCentesimi, s.prezzoCiclo)),
    s.dataInizio,
    FONTI[s.fonte],
    s.daVerificare ? "sì" : "no",
    s.note,
  ]);
  const corpo = testoCsv([intestazione, ...righe]);
  return new Response(corpo, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="servizi-${oggi}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
