// Traduit les codes `reason` du contrat MQTT en messages lisibles.

export function tempAlertMessage(a) {
  if (!a) return '';
  const t = typeof a.temp === 'number' ? ` (${a.temp.toFixed(1)} C)` : '';
  switch (a.reason) {
    case 'too_hot':
      return `Temperature trop haute${t}`;
    case 'too_cold':
      return `Temperature trop basse${t}`;
    case 'back_in_range':
      return 'Temperature revenue en plage';
    default:
      return `Alerte temperature${t}`;
  }
}

export function doorAlertMessage(a) {
  if (!a) return '';
  switch (a.reason) {
    case 'door_open_too_long':
      return 'Porte ouverte trop longtemps';
    case 'door_closed':
      return 'Porte refermee';
    default:
      return 'Alerte porte';
  }
}
