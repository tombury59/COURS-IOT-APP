// Outils pour la mesure de latence (ping aller-retour app <-> broker <-> objet).

// Horloge monotone en ms (performance.now si dispo) : insensible aux changements d'heure du telephone.
export const nowMs = () =>
  typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : Date.now();

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

// Statistiques d'une serie de mesures (ms). Les valeurs null = pings perdus.
export function latencyStats(values) {
  const ok = values.filter((v) => typeof v === 'number').sort((a, b) => a - b);
  const round = (v) => (v === null ? null : Math.round(v));
  return {
    count: values.length,
    lost: values.length - ok.length,
    min: round(ok[0] ?? null),
    median: round(percentile(ok, 50)),
    p95: round(percentile(ok, 95)),
    max: round(ok[ok.length - 1] ?? null),
  };
}
