// User-facing labels for internal states (shared by several screens).

export const BROKER_LABELS = {
  connecte: 'Connecté',
  'connexion...': 'Connexion…',
  'reconnexion...': 'Reconnexion…',
  deconnecte: 'Déconnecté',
  'hors ligne': 'Hors ligne',
  'en pause': 'En pause',
};

export const brokerLabel = (status) => BROKER_LABELS[status] || status;

// State of the device's last over-the-air update (frigo/1/info "ota" field).
export const OTA_LABELS = {
  pret: 'À jour',
  telechargement: 'Téléchargement…',
  installation: 'Installation…',
  deja_a_jour: 'Déjà à jour',
  refusee_source: 'Refusée (source non autorisée)',
  refusee_url: 'Refusée (adresse invalide)',
};

export const otaLabel = (state) =>
  !state ? 'Inconnu' : OTA_LABELS[state] || (state.startsWith('echec_') ? `Échec (${state.slice(6)})` : state);
