// Polyfill d'URL requis par supabase-js en environnement React Native.
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL, TOPIC_BASE } from '../config/fridge';

// On ne cree le client que si les variables sont presentes (sinon l'app
// tourne quand meme, juste sans historique distant).
// persistSession:false -> pas d'auth, donc pas besoin d'AsyncStorage.
export const supabase =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } })
    : null;

export const supabaseConfigured = !!supabase;

// Enregistre une mesure dans la table `mesures`.
export async function insertMesure({ temp, hum, mesureTs }) {
  if (!supabase) return;
  const { error } = await supabase.from('mesures').insert({
    frigo: TOPIC_BASE,
    temp,
    hum,
    // mesure_ts = horodatage de l'objet (ISO), null si inconnu (ts=0).
    mesure_ts: mesureTs ? mesureTs.toISOString() : null,
  });
  if (error) throw error;
}

// Lit les dernieres mesures (les plus recentes d'abord).
export async function fetchMesures({ limit = 300 } = {}) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('mesures')
    .select('temp, hum, mesure_ts, recu_le')
    .order('recu_le', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}
