"use client";

import { useActionState } from "react";

import { accedi } from "@/actions/accesso";

export function ModuloAccesso({ da }: { da: string }) {
  const [stato, azione, inCorso] = useActionState(accedi, { errore: null });
  return (
    <form action={azione}>
      <span className="marchio">Hosting</span>
      <input type="hidden" name="da" value={da} />
      <div>
        <label className="etichetta-campo" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          className="campo"
          autoComplete="current-password"
          autoFocus
          required
        />
      </div>
      {stato.errore ? (
        <p className="errore" aria-live="polite">
          {stato.errore}
        </p>
      ) : null}
      <button type="submit" className="pulsante primo" disabled={inCorso}>
        {inCorso ? "Controllo…" : "Entra"}
      </button>
    </form>
  );
}
