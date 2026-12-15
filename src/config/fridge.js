// Configuration centrale de l'app (lue depuis le .env via les variables EXPO_PUBLIC_).
// Tout ce qui est "parametre du projet" vit ici : aucun autre fichier ne lit process.env.

export const USE_CLOUD = process.env.EXPO_PUBLIC_USE_CLOUD === 'true';
const CLOUD_URL = process.env.EXPO_PUBLIC_BROKER_URL || '';
export const CLOUD_USERNAME = process.env.EXPO_PUBLIC_CLOUD_USERNAME || 'app-frigo';
export const CLOUD_PASSWORD = process.env.EXPO_PUBLIC_CLOUD_PASSWORD || '';

// Base des topics = tout ce qui precede le dernier segment (ex: frigo/1).
export const TOPIC_BASE = process.env.EXPO_PUBLIC_TOPIC_BASE || 'frigo/1';
export const TOPIC_WILDCARD = `${TOPIC_BASE}/#`;
// Topics du contrat MQTT.
export const TOPIC_TEMPERATURE = `${TOPIC_BASE}/temperature`;
export const TOPIC_STATUS = `${TOPIC_BASE}/status`;
export const TOPIC_DOOR = `${TOPIC_BASE}/door`;
export const TOPIC_ALERT_TEMP = `${TOPIC_BASE}/alert/temperature`;
export const TOPIC_ALERT_DOOR = `${TOPIC_BASE}/alert/door`;
export const TOPIC_CONFIG = `${TOPIC_BASE}/config`; // prevu (app -> ESP32)
// Commandes app -> objet. Seul topic ou l'ACL du broker autorise l'app a ecrire.
export const TOPIC_CMD = `${TOPIC_BASE}/cmd`;
// Reponse de l'objet a une commande d'acquittement {action, applied, ts}.
export const TOPIC_ALERT_ACK = `${TOPIC_BASE}/alert/ack`;

// URL du broker en WebSocket securise (wss), port + chemin inclus.
export const BROKER_URL = USE_CLOUD ? CLOUD_URL : 'wss://broker.hivemq.com:8884/mqtt';

// Plage metier de la chaine du froid (affichage / bande de la courbe).
// Le DECLENCHEMENT de l'alerte est calcule par l'objet, pas par l'app.
export const TEMP_MIN = 2;
export const TEMP_MAX = 8;

// Nombre de points conserves pour la courbe (historique glissant).
export const HISTORY_SIZE = 60;

// "Mesure perimee" : si aucune mesure recue depuis ce delai (alors que le
// capteur se dit online), on signale que les donnees ne sont plus fraiches.
export const STALE_SEC = Number(process.env.EXPO_PUBLIC_STALE_SEC) || 30;

// --- Supabase (historique / tracabilite) ---
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
// Intervalle minimum entre deux enregistrements en base (anti-spam : une
// mesure arrive toutes les 5 s, inutile de tout stocker).
export const SYNC_THROTTLE_SEC = Number(process.env.EXPO_PUBLIC_SYNC_THROTTLE_SEC) || 30;

// Filet de securite : si l'objet ne publie PAS alert/temperature, l'app
// declenche elle-meme une alerte apres ce delai passe hors plage (secondes).
// Des que l'objet publie ses alertes, c'est lui qui fait foi (ce filet s'efface).
export const LOCAL_ALERT_DELAY_SEC = Number(process.env.EXPO_PUBLIC_ALERT_DELAY_SEC) || 30;
