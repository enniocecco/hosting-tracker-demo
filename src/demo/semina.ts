import { and, eq, isNull } from "drizzle-orm";

import type { Db } from "@/db/connessione";
import { confermaProposta, propostePacchetti } from "@/db/ore";
import { attivita, clienti, fornitori, pacchettiOre, server, servizi } from "@/db/schema";
import { aggiungiGiorni, giorniTra } from "@/lib/date";
import { aggiornaDaFic } from "@/lib/fic/aggiorna";
import type { FonteFic } from "@/lib/fic/fonte";

type NuovoServizio = typeof servizi.$inferInsert;

/**
 * Riempie un database vuoto con l'agenzia inventata.
 *
 * Clienti, fatture e servizi ricorrenti passano dall'import vero, letti dalla fonte
 * finta. Qui si aggiunge quello che le fatture non dicono e che nell'uso vero scrive
 * l'utente: dove sta ogni sito, chi paga cosa, i domini, i server, le ore lavorate.
 */
export async function semina(db: Db, fonte: FonteFic, oggi: string): Promise<void> {
  const fra = (giorni: number) => aggiungiGiorni(oggi, giorni);
  const verificato = new Date(`${fra(-40)}T09:00:00Z`);

  const [aruba, ovh, netcup, scaleway, digitalocean, cloudflare, google] = await db
    .insert(fornitori)
    .values([
      { nome: "Aruba", categoria: "Registrar, email", pannello: "https://admin.aruba.it", mioAccount: true },
      { nome: "OVHcloud", categoria: "Registrar", pannello: "https://www.ovhcloud.com", mioAccount: true },
      { nome: "netcup", categoria: "Server", pannello: "https://www.netcup.com", mioAccount: true },
      { nome: "Scaleway", categoria: "Server", pannello: "https://console.scaleway.com", mioAccount: true },
      { nome: "DigitalOcean", categoria: "Server", pannello: "https://cloud.digitalocean.com" },
      { nome: "Cloudflare", categoria: "DNS e CDN", pannello: "https://dash.cloudflare.com", mioAccount: true },
      { nome: "Google Workspace", categoria: "Email", pannello: "https://admin.google.com" },
    ])
    .returning();

  await aggiornaDaFic(db, fonte, oggi);

  const REFERENTI: Record<string, string> = {
    "101": "Francesca",
    "102": "Elena",
    "103": "Giulia",
    "104": "Marco",
    "105": "Paolo",
    "106": "Sara",
    "107": "Luca",
    "108": "Chiara",
    "109": "Andrea",
    "110": "Davide",
    "111": "Anna",
  };
  for (const [ficId, referente] of Object.entries(REFERENTI)) {
    await db.update(clienti).set({ referente }).where(eq(clienti.ficId, ficId));
  }
  const idCliente = new Map((await db.select().from(clienti)).map((c) => [c.ficId, c.id]));

  // Indirizzi delle reti riservate alla documentazione (RFC 5737): non portano a nessuno.
  const [web1, web2, vecchio, negozio] = await db
    .insert(server)
    .values([
      {
        nome: "web-01",
        fornitoreId: netcup.id,
        tipo: "dedicato",
        ip: "203.0.113.10",
        hostname: "web-01.example.net",
        datacenter: "Norimberga",
        sistema: "Debian 12",
        pannello: "Plesk",
        voce1Password: "web-01, amministrazione",
        discoGb: 1000,
        costoCentesimi: 5400,
        costoCiclo: "mensile",
        pagaFornitore: "io",
        prossimoRinnovo: fra(9),
      },
      {
        nome: "web-02",
        fornitoreId: scaleway.id,
        tipo: "vps",
        ip: "198.51.100.24",
        hostname: "web-02.example.net",
        datacenter: "Parigi",
        sistema: "Debian 13",
        pannello: "Plesk",
        discoGb: 240,
        costoCentesimi: 1890,
        costoCiclo: "mensile",
        pagaFornitore: "io",
        prossimoRinnovo: fra(16),
      },
      {
        nome: "web-00 (da spegnere)",
        fornitoreId: digitalocean.id,
        tipo: "vps",
        stato: "in_dismissione",
        ip: "192.0.2.55",
        sistema: "Ubuntu 20.04",
        costoCentesimi: 2400,
        costoCiclo: "mensile",
        pagaFornitore: "io",
        prossimoRinnovo: fra(20),
        dismissione: fra(20),
        rinnovoAutomatico: false,
        daVerificare: true,
        note: "Resta un sito solo: prima di spegnerlo va capito di chi è.",
      },
      {
        nome: "Negozio Ottica Meridiana",
        fornitoreId: netcup.id,
        clienteId: idCliente.get("107"),
        tipo: "vps",
        ip: "198.51.100.80",
        datacenter: "Vienna",
        sistema: "Debian 12",
        pannello: "Plesk",
        discoGb: 160,
        pagaFornitore: "cliente",
        prossimoRinnovo: fra(38),
      },
    ])
    .returning();

  // I servizi ricavati dalle fatture, completati. Quelli che mancano restano «da verificare».
  const confermato = { gestione: "io", account: "io", pagaFornitore: "io", daVerificare: false, verificato } as const;
  const sito = (dove: typeof web1, cms: string, cmsVersione: string, spazioUsatoMb: number, caselle: number) => ({
    ...confermato,
    serverId: dove.id,
    costoCentesimi: 0, // Sta nel costo del server.
    costoCiclo: "annuale" as const,
    cms,
    cmsVersione,
    php: "8.3",
    spazioUsatoMb,
    quotaMb: 10240,
    caselle,
    databaseN: 1,
  });
  const manutenzione = (nome: string) => ({ ...confermato, nome, pagaFornitore: "nessuno" as const });
  const COMPLETATI: Record<string, Partial<NuovoServizio>> = {
    "101:hosting:hotelbelvedereallago.it": sito(web1, "WordPress", "6.9", 5480, 0),
    "101:manutenzione:manutenzione ordinaria sito": manutenzione("Manutenzione ordinaria"),
    "101:email:google workspace caselle": {
      ...confermato,
      nome: "Google Workspace",
      fornitoreId: google.id,
      caselle: 8,
      postaPresso: "Google Workspace",
      costoCentesimi: 5440,
      costoCiclo: "mensile",
      prossimoRinnovo: fra(13),
      rinnovoAutomatico: true,
    },
    "102:hosting:cantinacolleventoso.it": sito(web1, "WordPress", "6.9", 3120, 5),
    "102:dns:cantinacolleventoso.it": {
      ...confermato,
      nome: "Cloudflare Pro cantinacolleventoso.it",
      fornitoreId: cloudflare.id,
      costoCentesimi: 2300,
      costoCiclo: "mensile",
      prossimoRinnovo: fra(26),
      rinnovoAutomatico: true,
    },
    "103:hosting:fornotrespighe.it": sito(web2, "WordPress", "6.9", 940, 2),
    "104:hosting:studiovalmorin.it": sito(web1, "WordPress", "6.8", 1210, 0),
    "104:email:studiovalmorin.it": {
      ...confermato,
      nome: "PEC e posta studiovalmorin.it",
      fornitoreId: aruba.id,
      caselle: 5,
      postaPresso: "Aruba",
      costoCentesimi: 4200,
      costoCiclo: "annuale",
      prossimoRinnovo: fra(28),
      rinnovoAutomatico: true,
    },
    // Il sito è ancora sul server: è attivo e andrebbe fatturato, anche se non succede da anni.
    "105:hosting:officinarotabile.it": {
      ...sito(web2, "Joomla", "4.4", 610, 3),
      php: "8.1",
      stato: "attivo",
      fatturazione: "si",
    },
    "106:hosting:agriturismosettequerce.it": sito(web1, "WordPress", "6.9", 4350, 4),
    "106:manutenzione:manutenzione aggiornamenti trimestrale": manutenzione("Manutenzione e aggiornamenti"),
    "107:hosting:otticameridiana.it": {
      ...sito(negozio, "PrestaShop", "8.2", 7900, 6),
      account: "cliente",
      pagaFornitore: "cliente",
    },
    "107:licenza:licenza plugin pagamenti": {
      ...confermato,
      nome: "Licenza plugin pagamenti",
      costoCentesimi: 9900,
      costoCiclo: "annuale",
      prossimoRinnovo: fra(-3),
    },
    "108:hosting:palestrabaricentro.it": sito(web2, "WordPress", "6.9", 2280, 3),
    "108:manutenzione:manutenzione ordinaria sito": manutenzione("Manutenzione ordinaria"),
    "109:hosting:libreriasegnalibroblu.it": sito(web2, "WordPress", "6.8", 1730, 2),
    "110:dominio:ferramentavitebuona.it": {
      ...confermato,
      registrarId: aruba.id,
      fornitoreId: aruba.id,
      intestatario: "cliente",
      costoCentesimi: 1290,
      costoCiclo: "annuale",
    },
    "111:hosting:falegnameriatruciolo.it": { serverId: web2.id, cms: "WordPress", spazioUsatoMb: 1980 },
    "112:hosting:gelateriapolonord.it": { daVerificare: false, verificato },
  };
  for (const [chiave, valori] of Object.entries(COMPLETATI)) {
    await db.update(servizi).set(valori).where(eq(servizi.chiaveImport, `fattura:${chiave}`));
  }

  // I domini, che di solito nelle fatture stanno dentro l'hosting.
  const dominio = (
    cliente: string,
    nome: string,
    registrar: typeof aruba,
    giorni: number,
    altro: Partial<NuovoServizio> = {},
  ): NuovoServizio => ({
    clienteId: idCliente.get(cliente),
    tipo: "dominio",
    nome,
    registrarId: registrar.id,
    fornitoreId: registrar.id,
    nameserver: "ada.ns.cloudflare.com, bob.ns.cloudflare.com",
    dnsPresso: "Cloudflare",
    gestione: "io",
    intestatario: "cliente",
    account: "io",
    pagaFornitore: "io",
    fatturazione: "compreso",
    costoCentesimi: registrar === ovh ? 1090 : 1290,
    costoCiclo: "annuale",
    prossimoRinnovo: fra(giorni),
    fonte: "pubblica",
    verificato,
    ...altro,
  });
  const delCliente = { account: "cliente", pagaFornitore: "cliente", fatturazione: "no" } as const;
  /** Il sito punta a quel server; la posta sta lì o dove si dice. */
  const punta = (dove: typeof web1, postaPresso = dove.nome) => ({ ipSito: dove.ip, postaPresso });
  await db.insert(servizi).values([
    dominio("101", "hotelbelvedereallago.it", aruba, 18, punta(web1, "Google Workspace")),
    dominio("101", "hotelbelvedereallago.com", ovh, 63, { ipSito: web1.ip, rinnovoAutomatico: true }),
    dominio("102", "cantinacolleventoso.it", ovh, 12, { ...punta(web1), ipSito: "192.0.2.80 (Cloudflare)" }),
    dominio("103", "fornotrespighe.it", aruba, 44, punta(web2)),
    dominio("104", "studiovalmorin.it", aruba, 21, { ...punta(web1, "Aruba"), ...delCliente }),
    dominio("105", "officinarotabile.it", aruba, -8, punta(web2)),
    dominio("106", "agriturismosettequerce.it", ovh, 71, { ...punta(web1), rinnovoAutomatico: true }),
    dominio("107", "otticameridiana.it", ovh, 5, { ...punta(negozio), ...delCliente, rinnovoAutomatico: true }),
    dominio("108", "palestrabaricentro.it", aruba, 29, {
      ...punta(web2),
      ...delCliente,
      gestione: "altri",
      gestoreNome: "Studio Tre Pixel",
      nameserver: "dns.example.net, dns2.example.net",
      dnsPresso: "Aruba",
    }),
    // Letto dal registro pubblico: non si sa ancora chi lo paga.
    dominio("109", "libreriasegnalibroblu.it", aruba, 16, {
      ...punta(web2),
      gestione: null,
      account: null,
      pagaFornitore: null,
      fatturazione: null,
      costoCentesimi: null,
      costoCiclo: null,
      daVerificare: true,
      verificato: null,
    }),
    dominio("111", "falegnameriatruciolo.it", ovh, 95, { ...punta(web2), rinnovoAutomatico: true }),
    {
      clienteId: idCliente.get("106"),
      tipo: "ssl",
      nome: "Certificato agriturismosettequerce.it",
      serverId: web1.id,
      prossimoRinnovo: fra(51),
      costoCentesimi: 0,
      costoCiclo: "trimestrale",
      rinnovoAutomatico: true,
      gestione: "io",
      pagaFornitore: "nessuno",
      fatturazione: "compreso",
      verificato,
    },
    // Trovati sui server, senza un cliente. Per il primo l'app ne propone uno dal nome simile.
    {
      tipo: "hosting",
      nome: "gelateriapolonord.com",
      serverId: web2.id,
      spazioUsatoMb: 420,
      cms: "WordPress",
      fonte: "server",
      daVerificare: true,
    },
    {
      tipo: "hosting",
      nome: "vecchiocatalogo.it",
      serverId: vecchio.id,
      spazioUsatoMb: 2300,
      fonte: "server",
      daVerificare: true,
      note: "Trovato sul server, non si sa di chi sia.",
    },
  ]);

  // «Compreso»: il dominio e il certificato stanno dentro l'hosting dello stesso cliente.
  const hosting = await db.select().from(servizi).where(eq(servizi.tipo, "hosting"));
  for (const h of hosting) {
    if (!h.clienteId) continue;
    await db
      .update(servizi)
      .set({ compresoInId: h.id })
      .where(and(eq(servizi.clienteId, h.clienteId), eq(servizi.fatturazione, "compreso"), isNull(servizi.compresoInId)));
  }

  // Le cose dell'agenzia: un cliente interno, fuori dai totali.
  const [interno] = await db.insert(clienti).values({ nome: "Cose mie", interno: true }).returning();
  await db.insert(servizi).values({
    ...dominio("", "studiotrepixel.it", ovh, 75, { rinnovoAutomatico: true, intestatario: "io", fatturazione: "no" }),
    clienteId: interno.id,
  });

  await seminaOre(db, idCliente, oggi);
}

const LAVORI: readonly [descrizione: string, minuti: number][] = [
  ["Aggiornamento WordPress e plugin", 45],
  ["Nuova pagina «Servizi» con foto", 150],
  ["Correzione del modulo contatti", 40],
  ["Controllo dei backup", 30],
  ["Testi della home page cambiati", 60],
  ["Immagini più leggere nella galleria", 75],
  ["Assistenza al telefono per la posta", 20],
  ["Banner per la promozione", 90],
  ["Nuovo articolo nel blog", 50],
  ["Orari aggiornati in tutto il sito", 25],
  ["Pagina privacy aggiornata", 35],
];

/**
 * I pacchetti ore venduti nelle fatture: confermati come farebbe l'utente dalla coda,
 * tranne quello della libreria (109), e con le attività che li scalano.
 */
async function seminaOre(db: Db, idCliente: Map<string | null, number>, oggi: string): Promise<void> {
  // Per cliente, dal pacchetto più vecchio: i minuti usati e fra quanti giorni scade.
  const USATI: Record<string, { minuti: number; scade?: number }[]> = {
    "101": [{ minuti: 1040 }],
    "102": [{ minuti: 690 }],
    "104": [{ minuti: 600 }, { minuti: 810, scade: 195 }],
    "108": [{ minuti: 300, scade: -275 }],
  };
  const proposte = (await propostePacchetti(db)).toReversed();
  for (const [ficId, usati] of Object.entries(USATI)) {
    const clienteId = idCliente.get(ficId)!;
    const [sito] = await db
      .select({ id: servizi.id })
      .from(servizi)
      .where(and(eq(servizi.clienteId, clienteId), eq(servizi.tipo, "hosting")));
    const sue = proposte.filter((p) => p.clienteId === clienteId);
    for (const [i, { minuti, scade }] of usati.entries()) {
      const scadenza = scade === undefined ? null : aggiungiGiorni(oggi, scade);
      const pacchettoId = await confermaProposta(db, sue[i].rigaId, { clienteId, minuti: sue[i].minuti, scadenza });
      const fine = scadenza && scadenza < oggi ? scadenza : oggi;
      await db.insert(attivita).values(attivitaFinte(sue[i].dataFattura, fine, minuti).map((a) => ({ ...a, pacchettoId, servizioId: sito.id })));
      if (i < usati.length - 1) await db.update(pacchettiOre).set({ chiuso: fine }).where(eq(pacchettiOre.id, pacchettoId));
    }
  }
}

/** Lavori per i minuti richiesti, distribuiti fra l'acquisto e la fine. */
function attivitaFinte(acquistato: string, fine: string, minuti: number) {
  const elenco: { descrizione: string; minuti: number }[] = [];
  for (let i = 0, resto = minuti; resto > 0; i++) {
    const [descrizione, durata] = LAVORI[i % LAVORI.length];
    elenco.push({ descrizione, minuti: Math.min(durata, resto) });
    resto -= durata;
  }
  const passo = giorniTra(acquistato, fine) / (elenco.length + 1);
  return elenco.map((a, i) => ({ ...a, data: aggiungiGiorni(acquistato, Math.round(passo * (i + 1))) }));
}
