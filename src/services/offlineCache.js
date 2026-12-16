import AsyncStorage from '@react-native-async-storage/async-storage';

// Cache local du "dernier etat connu" du frigo, pour le mode hors ligne.
// AsyncStorage n'est PAS chiffre : on n'y met que des mesures, jamais d'identifiants.
const KEY = 'frigo:last-state:v1';

// Les Date ne survivent pas a JSON : on les stocke en ISO et on les reconstruit.
const toIso = (d) => (d instanceof Date ? d.toISOString() : null);
const toDate = (s) => (s ? new Date(s) : null);

export async function saveSnapshot({ temp, hum, measureTs, door, tempAlert, doorAlert, sensorStatus, history }) {
  try {
    const snapshot = {
      savedAt: new Date().toISOString(),
      temp,
      hum,
      measureTs: toIso(measureTs),
      door: { open: door.open, ts: toIso(door.ts) },
      tempAlert,
      doorAlert,
      sensorStatus,
      history: history.map((p) => ({ value: p.value, at: toIso(p.at) })),
    };
    await AsyncStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch (e) {
    console.warn('Cache hors ligne : echec sauvegarde', e);
  }
}

export async function loadSnapshot() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return {
      ...s,
      savedAt: toDate(s.savedAt),
      measureTs: toDate(s.measureTs),
      door: { open: s.door?.open ?? null, ts: toDate(s.door?.ts) },
      history: (s.history || []).map((p) => ({ value: p.value, at: toDate(p.at) })),
    };
  } catch (e) {
    console.warn('Cache hors ligne : echec lecture', e);
    return null;
  }
}
