"use client";

export function Stampa() {
  return (
    <button type="button" className="pulsante primo" onClick={() => window.print()}>
      Stampa
    </button>
  );
}
