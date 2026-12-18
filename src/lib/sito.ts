/**
 * Il record A si legge come «203.0.113.10 (server web-01)»: l'indirizzo e, fra
 * parentesi, dove porta. Per riconoscere il server serve il solo indirizzo.
 */
export function leggiIpSito(valore: string | null): { ip: string | null; dove: string | null } {
  if (!valore) return { ip: null, dove: null };
  const ip = valore.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b|[0-9a-f]*:[0-9a-f:]+/i)?.[0] ?? null;
  const dove = valore.match(/\(([^)]+)\)/)?.[1]?.trim() ?? null;
  return { ip, dove };
}
