/** Se una migrazione contiene istruzioni che cancellano dati. */
export function cancellaDati(sql) {
  return /\b(DROP\s+(TABLE|COLUMN|TYPE|SCHEMA)|TRUNCATE|DELETE\s+FROM)\b/i.test(sql);
}
