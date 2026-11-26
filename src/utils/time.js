// Formate une duree en secondes -> "45s" ou "2 min 10s".
export function fmtDuration(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m > 0) return `${m} min${r ? ` ${r}s` : ''}`;
  return `${r}s`;
}

// Convertit un `ts` du contrat (secondes Unix UTC) en Date.
// ts absent / 0 => heure inconnue cote objet => on renvoie null.
export function tsToDate(ts) {
  if (typeof ts !== 'number' || ts <= 0) return null;
  return new Date(ts * 1000);
}
