import type { Servizio } from "@/db/schema";

/**
 * «Crea simile»: il servizio nuovo parte da uno esistente. Si copiano cliente, tipo,
 * fornitore e server, gestione e fatturazione, importi e cicli, note. Tutto il resto
 * parte da capo: nome (di solito il dominio, da scrivere), date, fatture, dati
 * tecnici e accesso. Il nuovo è da verificare finché l'utente non lo conferma.
 */
export function servizioSimile(s: Servizio): Partial<Servizio> {
  return {
    tipo: s.tipo,
    clienteId: s.clienteId,
    fornitoreId: s.fornitoreId,
    registrarId: s.registrarId,
    serverId: s.serverId,
    gestione: s.gestione,
    gestoreNome: s.gestoreNome,
    intestatario: s.intestatario,
    intestatarioNome: s.intestatarioNome,
    account: s.account,
    accountNome: s.accountNome,
    pagaFornitore: s.pagaFornitore,
    fatturazione: s.fatturazione,
    compresoInId: s.compresoInId,
    prezzoCentesimi: s.prezzoCentesimi,
    prezzoCiclo: s.prezzoCiclo,
    costoCentesimi: s.costoCentesimi,
    costoCiclo: s.costoCiclo,
    rinnovoAutomatico: s.rinnovoAutomatico,
    note: s.note,
    nome: "",
    stato: "attivo",
    fonte: "manuale",
    daVerificare: true,
  };
}
