import type { ServizioInElenco } from "@/db/dati";
import { dataBreve } from "@/lib/date";
import { GESTIONE, NEL_TIPO, PAGA } from "@/lib/etichette";
import { controlli, DOMANDE_IN_COLONNA } from "@/lib/gestione";
import { valePrezzo } from "@/lib/visibili";

import { Importo } from "./pezzi";

/*
 * Le celle «chi lo gestisce, di chi è, chi paga, lo fatturo»: uguali nella scheda
 * cliente, nel servizio e negli elenchi. Un campo vuoto si legge «—»: da verificare.
 * Un campo che non serve (la prossima fattura di un servizio che non fatturo) resta
 * bianco.
 */

const vuoto = <span className="t3">—</span>;

export function ChiGestisce({ s }: { s: ServizioInElenco }) {
  if (!s.gestione) return vuoto;
  return (
    <>
      {GESTIONE[s.gestione]}
      {s.gestione === "altri" && s.gestoreNome ? <span className="sotto">{s.gestoreNome}</span> : null}
    </>
  );
}

/** «sul tuo account Aruba», «account del cliente»… */
export function accountInParole(s: ServizioInElenco): string | null {
  const dove = s.nomeRegistrar ?? s.nomeFornitore;
  if (s.account === "io") {
    // Il nome del server si legge già sotto il nome del servizio.
    if (s.serverId && s.serverClienteId === null) return "sul tuo server";
    return dove ? `sul tuo account ${dove}` : "sul tuo account";
  }
  if (s.account === "cliente") return dove ? `account ${dove} del cliente` : "account del cliente";
  if (s.account === "altri") return s.accountNome ? `account di ${s.accountNome}` : "account di un altro";
  return null;
}

export function IntestatoA({ s }: { s: ServizioInElenco }) {
  const account = accountInParole(s);
  if (!s.intestatario && !account) return vuoto;
  const chi = s.intestatario
    ? s.intestatario === "altri"
      ? (s.intestatarioNome ?? GESTIONE.altri)
      : GESTIONE[s.intestatario]
    : null;
  return (
    <>
      {chi ?? <span className="t3">—</span>}
      {account ? <span className="sotto">{account}</span> : null}
    </>
  );
}

export function ChiPaga({ s }: { s: ServizioInElenco }) {
  if (!s.pagaFornitore) return vuoto;
  if (s.pagaFornitore === "nessuno") return <>Nessuno<span className="sotto">gratis</span></>;
  return <>{PAGA[s.pagaFornitore]}</>;
}

/** «nell'hosting», o «nell'hosting esempio.it» se ha un altro nome. */
export function compresoInParole(s: Pick<ServizioInElenco, "nome" | "nomeCompresoIn" | "tipoCompresoIn">): string | null {
  if (!s.nomeCompresoIn || !s.tipoCompresoIn) return null;
  const nel = NEL_TIPO[s.tipoCompresoIn];
  return s.nomeCompresoIn.toLowerCase() === s.nome.toLowerCase() ? nel : `${nel} ${s.nomeCompresoIn}`;
}

export function LoFatturo({
  s,
}: {
  s: Pick<ServizioInElenco, "nome" | "fatturazione" | "prezzoCentesimi" | "prezzoCiclo" | "nomeCompresoIn" | "tipoCompresoIn">;
}) {
  if (s.fatturazione === "no") return <>No</>;
  if (s.fatturazione === "compreso") {
    const dove = compresoInParole(s);
    return (
      <>
        Compreso
        {dove ? <span className="sotto">{dove}</span> : null}
      </>
    );
  }
  if (s.fatturazione === "si") {
    return s.prezzoCentesimi === null ? <>Sì<span className="sotto">quanto?</span></> : <Importo centesimi={s.prezzoCentesimi} ciclo={s.prezzoCiclo} />;
  }
  // Non ancora scelto: si mostra il prezzo, se c'è.
  return s.prezzoCentesimi === null ? vuoto : <Importo centesimi={s.prezzoCentesimi} ciclo={s.prezzoCiclo} />;
}

export function ProssimaFattura({ s }: { s: ServizioInElenco }) {
  if (!valePrezzo(s)) return null;
  const ultima = s.ultimaFattura ? <span className="sotto">ultima {dataBreve(s.ultimaFattura)}</span> : null;
  if (s.fatturazione !== "si" || s.statoVero === "disdetto" || !s.prossimaFattura) {
    return ultima ? <span className="t2">—{ultima}</span> : vuoto;
  }
  if (s.fattura === "da_fatturare" || s.fattura === "fermo") {
    return (
      <span className="nowrap">
        <span className="nero">da fatturare</span>
        <span className="sotto">dal {dataBreve(s.prossimaFattura)}</span>
        {ultima}
      </span>
    );
  }
  return (
    <span className="nowrap">
      {dataBreve(s.prossimaFattura)}
      {ultima}
    </span>
  );
}

/** Quello che le colonne non dicono già: «Non fatturato dal 2023», «Chi paga il rinnovo?»… */
export function DaControllare({ s, oggi }: { s: ServizioInElenco; oggi: string }) {
  const elenco = controlli(s, oggi).filter((c) => !DOMANDE_IN_COLONNA.has(c));
  if (elenco.length === 0) return null;
  return <>{elenco.join(" · ")}</>;
}
