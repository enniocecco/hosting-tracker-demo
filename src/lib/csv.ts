/** Una cella CSV: tra virgolette se serve; mai una formula per il foglio di calcolo. */
export function cella(valore: unknown): string {
  let testo = valore === null || valore === undefined ? "" : String(valore);
  if (/^[=+\-@\t\r]/.test(testo)) testo = `'${testo}`;
  return /[";\n\r]/.test(testo) ? `"${testo.replace(/"/g, '""')}"` : testo;
}

/** Il file per Excel o Numbers: separatore `;` e BOM, che fa capire a Excel che è UTF-8 (accenti compresi). */
export function testoCsv(righe: readonly (readonly unknown[])[]): string {
  return "﻿" + righe.map((r) => r.map(cella).join(";")).join("\r\n") + "\r\n";
}

/** Un pezzo di nome file: «Cantina Colle Alto» → «cantina-colle-alto». */
export function perNomeFile(testo: string): string {
  return (
    testo
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "cliente"
  );
}
