// French number and time formatting for readings.

// 4.6 -> "4,6"
export const fmtTemp = (v, digits = 1) =>
  typeof v === 'number' && !Number.isNaN(v) ? v.toFixed(digits).replace('.', ',') : '–';

// Spoken form for screen readers: 4.6 -> "4,6 degrés"
export const spokenTemp = (v) => (typeof v === 'number' ? `${fmtTemp(v)} degrés` : 'inconnue');

export const fmtTime = (d, withSeconds = false) =>
  d instanceof Date && !Number.isNaN(d.getTime())
    ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', ...(withSeconds && { second: '2-digit' }) })
    : '–';

export const fmtDateTime = (d) =>
  d instanceof Date && !Number.isNaN(d.getTime())
    ? d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : '–';
