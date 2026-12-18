import { describe, expect, it } from "vitest";

import { cella, perNomeFile, testoCsv } from "@/lib/csv";

describe("CSV", () => {
  it("mette tra virgolette solo quando serve e non lascia passare formule", () => {
    expect(cella("Aggiornamento plugin")).toBe("Aggiornamento plugin");
    expect(cella('Testo con ; e "virgolette"')).toBe('"Testo con ; e ""virgolette"""');
    expect(cella("=SOMMA(A1)")).toBe("'=SOMMA(A1)");
    expect(cella(null)).toBe("");
  });

  it("scrive righe con il punto e virgola e il BOM per Excel", () => {
    expect(testoCsv([["Data", "Ore"], ["01/12/2026", "1,5"]])).toBe("﻿Data;Ore\r\n01/12/2026;1,5\r\n");
  });

  it("fa un nome di file pulito", () => {
    expect(perNomeFile("Caffè dell'Òpera & C.")).toBe("caffe-dell-opera-c");
    expect(perNomeFile("***")).toBe("cliente");
  });
});
