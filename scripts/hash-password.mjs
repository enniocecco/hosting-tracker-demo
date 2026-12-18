/**
 * Calcola l'impronta di una password per APP_PASSWORD_HASH.
 *
 *   npm run password          (la chiede senza mostrarla)
 *   … | npm run password -s   (la legge dall'ingresso)
 *
 * Stampa solo l'impronta, mai la password.
 */

import { randomBytes, scrypt } from "node:crypto";
import { createInterface } from "node:readline";

const N = 2 ** 15;

async function leggiPassword() {
  if (!process.stdin.isTTY) {
    let testo = "";
    for await (const pezzo of process.stdin) testo += pezzo;
    return testo.replace(/\r?\n$/, "");
  }
  process.stderr.write("Password: ");
  const rl = createInterface({ input: process.stdin, output: null, terminal: true });
  const password = await new Promise((risolvi) => rl.question("", risolvi));
  rl.close();
  process.stderr.write("\n");
  return password;
}

const password = await leggiPassword();
if (password.length < 12) {
  console.error("La password deve avere almeno 12 caratteri.");
  process.exit(1);
}
const sale = randomBytes(16);
const impronta = await new Promise((risolvi, rifiuta) =>
  scrypt(password.normalize("NFKC"), sale, 32, { N, r: 8, p: 1, maxmem: 128 * N * 8 * 2 }, (e, k) =>
    e ? rifiuta(e) : risolvi(k),
  ),
);
console.log(["scrypt", N, 8, 1, sale.toString("base64url"), impronta.toString("base64url")].join(":"));
