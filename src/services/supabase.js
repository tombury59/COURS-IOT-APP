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

// L'app est en LECTURE SEULE : les mesures sont inserees par le service backend-frigo
// (cle service_role cote serveur). La cle anon de l'app n'a plus le droit d'ecrire.

// Lit les dernieres mesures de ce frigo (les plus recentes d'abord).
// Tri par mesure_ts (heure de MESURE sur l'objet) et non recu_le (heure d'arrivee en base) :
// les mesures rejouees apres une coupure arrivent en retard mais doivent rester a leur place.
export async function fetchMesures({ limit = 300 } = {}) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('mesures')
    .select('temp, hum, mesure_ts, recu_le')
    .eq('frigo', TOPIC_BASE)
    .order('mesure_ts', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}
