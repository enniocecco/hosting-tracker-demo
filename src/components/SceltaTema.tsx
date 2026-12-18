"use client";

import { useState } from "react";

const TEMI = [
  ["chiaro", "Chiaro"],
  ["scuro", "Scuro"],
  ["automatico", "Automatico"],
] as const;

type Tema = (typeof TEMI)[number][0];

/** Chiaro · Scuro · Automatico (come il dispositivo). Cambia subito, e si ricorda. */
export function SceltaTema() {
  const [tema, segna] = useState<Tema>(() =>
    typeof document === "undefined" ? "chiaro" : ((document.documentElement.dataset.tema as Tema) ?? "chiaro"),
  );
  return (
    <div className="tema" role="group" aria-label="Tema" suppressHydrationWarning>
      {TEMI.map(([valore, nome]) => (
        <button
          key={valore}
          type="button"
          aria-pressed={tema === valore}
          suppressHydrationWarning
          onClick={() => {
            segna(valore);
            document.documentElement.dataset.tema = valore;
            void fetch("/api/tema", { method: "POST", body: valore, keepalive: true });
          }}
        >
          {nome}
        </button>
      ))}
    </div>
  );
}
