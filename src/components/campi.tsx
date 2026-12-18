import type { ReactNode } from "react";

import type { Ciclo } from "@/db/schema";
import { NOMI_CICLI, voci } from "@/lib/etichette";
import { importoPerCampo } from "@/lib/importi";

/*
 * I campi dei moduli. Senza stato: i valori di partenza arrivano dal server e il
 * modulo li manda così come sono (vedi `Modulo`).
 *
 * Un campo `nascosto` non si vede ma resta nel modulo: quello che c'è scritto si
 * salva com'è e ricompare quando il campo torna.
 */

interface Base {
  nome: string;
  etichetta: string;
  className?: string;
  aiuto?: ReactNode;
  nascosto?: boolean;
}

function Contorno({ nome, etichetta, className, aiuto, nascosto, children }: Base & { children: ReactNode }) {
  return (
    <div className={className} hidden={nascosto}>
      <label className="etichetta-campo" htmlFor={nome}>
        {etichetta}
      </label>
      {children}
      {aiuto ? <p className="t3" style={{ fontSize: 12.5, marginTop: 4 }}>{aiuto}</p> : null}
    </div>
  );
}

export function Campo({
  valore,
  tipo = "text",
  obbligatorio,
  segnaposto,
  ...base
}: Base & {
  valore?: string | number | null;
  tipo?: string;
  obbligatorio?: boolean;
  segnaposto?: string;
}) {
  return (
    <Contorno {...base}>
      <input
        id={base.nome}
        name={base.nome}
        type={tipo}
        className="campo"
        defaultValue={valore ?? ""}
        required={obbligatorio}
        placeholder={segnaposto}
        autoComplete="off"
        inputMode={tipo === "text" ? undefined : undefined}
      />
    </Contorno>
  );
}

export function Area({ valore, ...base }: Base & { valore?: string | null }) {
  return (
    <Contorno {...base}>
      <textarea id={base.nome} name={base.nome} className="campo" defaultValue={valore ?? ""} rows={3} />
    </Contorno>
  );
}

export function Selezione({
  valore,
  opzioni,
  vuota = "—",
  obbligatorio,
  cambia,
  ...base
}: Base & {
  valore?: string | number | null;
  opzioni: readonly (readonly [string | number, string])[];
  vuota?: string | false;
  obbligatorio?: boolean;
  /** Solo nei moduli client: avvisa quando la scelta cambia. */
  cambia?: (valore: string) => void;
}) {
  return (
    <Contorno {...base}>
      <select
        id={base.nome}
        name={base.nome}
        className="selezione"
        defaultValue={valore === null || valore === undefined ? "" : String(valore)}
        required={obbligatorio}
        onChange={cambia ? (e) => cambia(e.target.value) : undefined}
      >
        {vuota !== false ? <option value="">{vuota}</option> : null}
        {opzioni.map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </Contorno>
  );
}

export function Spunta({
  nome,
  etichetta,
  valore,
  className,
}: {
  nome: string;
  etichetta: string;
  valore?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <span className="etichetta-campo" aria-hidden>
        &nbsp;
      </span>
      <label className="spunta">
        <input type="checkbox" name={nome} value="si" defaultChecked={valore} />
        {etichetta}
      </label>
    </div>
  );
}

/** Importo e ogni quanto si paga, uno accanto all'altro. Senza importo «ogni quanto» resta vuoto. */
export function Importo({
  nome,
  etichetta,
  centesimi,
  ciclo,
  className,
  nascosto,
}: {
  nome: string;
  etichetta: string;
  centesimi?: number | null;
  ciclo?: Ciclo | null;
  className?: string;
  nascosto?: boolean;
}) {
  return (
    <div className={className} hidden={nascosto}>
      <label className="etichetta-campo" htmlFor={`${nome}Centesimi`}>
        {etichetta}
      </label>
      <div className="coppia">
        <input
          id={`${nome}Centesimi`}
          name={`${nome}Centesimi`}
          className="campo"
          inputMode="decimal"
          placeholder="0,00 €"
          defaultValue={importoPerCampo(centesimi)}
          autoComplete="off"
        />
        <select
          name={`${nome}Ciclo`}
          className="selezione"
          aria-label={`${etichetta}: ogni quanto`}
          defaultValue={ciclo ?? ""}
        >
          <option value="">Ogni quanto</option>
          {voci(NOMI_CICLI).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
