// Traduit les codes `reason` du contrat MQTT en messages lisibles.

export function tempAlertMessage(a) {
  if (!a) return '';
  const t = typeof a.temp === 'number' ? ` (${a.temp.toFixed(1).replace('.', ',')} °C)` : '';
  switch (a.reason) {
    case 'too_hot':
      return `Température trop haute${t}`;
    case 'too_cold':
      return `Température trop basse${t}`;
    case 'back_in_range':
      return 'Température revenue dans la plage';
    default:
      return `Alerte température${t}`;
  }
}

export function doorAlertMessage(a) {
  if (!a) return '';
  switch (a.reason) {
    case 'door_open_too_long':
      return 'Porte ouverte trop longtemps';
    case 'door_closed':
      return 'Porte refermée';
    default:
      return 'Alerte porte';
  }
}
