import { beforeEach, describe, expect, it } from "vitest";

import type { Db } from "@/db/connessione";
import { improntaPassword, passwordGiusta } from "@/lib/password";
import { creaSessione, sessioneValida } from "@/lib/sessione";
import { ATTESA_MS, chiBussa, contaTentativo, dimenticaTentativi, TENTATIVI_PER_INDIRIZZO } from "@/lib/tentativi";

import { databaseDiProva } from "./db";

describe("password", () => {
  it("riconosce solo la password giusta", async () => {
    const impronta = await improntaPassword("una-password-lunga-di-prova");
    expect(impronta.split(":")).toHaveLength(6);
    expect(impronta).not.toContain("$");
    expect(await passwordGiusta("una-password-lunga-di-prova", impronta)).toBe(true);
    expect(await passwordGiusta("una-password-lunga-di-prov", impronta)).toBe(false);
    expect(await passwordGiusta("x", "malformata")).toBe(false);
    await expect(passwordGiusta("x", undefined)).rejects.toThrow();
  });
});

describe("sessione", () => {
  it("accetta solo cookie firmati e non scaduti", async () => {
    process.env.APP_SECRET = "segreto-di-prova";
    process.env.APP_PASSWORD_HASH = "scrypt:1:1:1:a:b";
    const { valore } = await creaSessione(Date.now());
    expect(await sessioneValida(valore)).toBe(true);
    expect(await sessioneValida(valore, Date.now() + 31 * 86_400_000)).toBe(false);
    const [scadenza, firma] = valore.split(".");
    expect(await sessioneValida(`${Number(scadenza) + 1000}.${firma}`)).toBe(false);
    expect(await sessioneValida("nonsense")).toBe(false);
    expect(await sessioneValida(undefined)).toBe(false);
    // Cambiata la password, le sessioni aperte non valgono più.
    process.env.APP_PASSWORD_HASH = "scrypt:1:1:1:c:d";
    expect(await sessioneValida(valore)).toBe(false);
  });
});

describe("limite ai tentativi", () => {
  let db: Db;
  beforeEach(async () => {
    db = await databaseDiProva();
  });

  it("blocca dopo cinque tentativi per un quarto d'ora, senza allungare il blocco", async () => {
    const t0 = new Date("2026-12-12T10:00:00Z");
    for (let i = 0; i < TENTATIVI_PER_INDIRIZZO; i++) {
      expect(await contaTentativo(db, "1.2.3.4", t0)).toBe(0);
    }
    expect(await contaTentativo(db, "1.2.3.4", t0)).toBe(ATTESA_MS);
    const dopo = new Date(t0.getTime() + 5 * 60_000);
    expect(await contaTentativo(db, "1.2.3.4", dopo)).toBe(10 * 60_000);
    // Un altro indirizzo non è bloccato.
    expect(await contaTentativo(db, "5.6.7.8", dopo)).toBe(0);
    // Passato il quarto d'ora si riparte.
    expect(await contaTentativo(db, "1.2.3.4", new Date(t0.getTime() + ATTESA_MS + 1000))).toBe(0);
  });

  it("riparte da zero dopo un accesso riuscito", async () => {
    const t0 = new Date("2026-12-12T10:00:00Z");
    for (let i = 0; i < 4; i++) await contaTentativo(db, "1.2.3.4", t0);
    await dimenticaTentativi(db, "1.2.3.4");
    for (let i = 0; i < TENTATIVI_PER_INDIRIZZO; i++) {
      expect(await contaTentativo(db, "1.2.3.4", t0)).toBe(0);
    }
  });

  it("conta un IPv6 per la sua prima metà", () => {
    expect(chiBussa("2001:db8:1:2:aaaa:bbbb:cccc:dddd, 10.0.0.1")).toBe("2001:db8:1:2");
    expect(chiBussa("203.0.113.9")).toBe("203.0.113.9");
    expect(chiBussa(null)).toBe("sconosciuto");
  });
});
