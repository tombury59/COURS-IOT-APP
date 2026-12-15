// Pentest: can the mobile app's public (anon) key WRITE into the `mesures` table?
// Run from the app folder so its .env and node_modules are used:
//   node --env-file=.env tools/anon-write-test.mjs
// Expected since the fix: write REFUSED (42501), read OK.
// Prints only the outcome, never the key.
import { createRequire } from 'node:module';

const require = createRequire(`${process.cwd()}/package.json`);
const { createClient } = require('@supabase/supabase-js');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.log('Variables EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY introuvables dans .env');
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false } });
const stamp = new Date().toISOString();

const { error: insertError } = await supabase
  .from('mesures')
  .insert({ frigo: 'pentest/faille', temp: 99, hum: 0, mesure_ts: stamp });
console.log(
  `[${stamp}] ÉCRITURE avec la clé anon de l'app : ` +
    (insertError ? `REFUSÉE (${insertError.code} ${insertError.message})` : 'ACCEPTÉE -> faille : fausse mesure 99 °C insérée')
);

const { data, error: readError } = await supabase.from('mesures').select('temp').eq('frigo', 'frigo/1').limit(1);
console.log(
  `[${stamp}] LECTURE avec la clé anon de l'app : ` +
    (readError ? `REFUSÉE (${readError.code} ${readError.message})` : `OK (${data.length} ligne lue)`)
);
