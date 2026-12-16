// backend-frigo: subscribes to every fridge's measurements on the MQTT broker and stores
// them in Supabase (table `mesures`), even when no mobile app is open.
// Read-only on MQTT (ACL: `topic read frigo/#`), write-only on the database.
import mqtt from 'mqtt';
import { createClient } from '@supabase/supabase-js';

const {
  MQTT_URL = 'mqtts://mqtt.romain-gore.fr:8883',
  MQTT_USER = 'backend-frigo',
  MQTT_PASS,
  SUPABASE_URL,
  SUPABASE_SERVICE_KEY,
} = process.env;

for (const [name, value] of Object.entries({ MQTT_PASS, SUPABASE_URL, SUPABASE_SERVICE_KEY })) {
  if (!value || value === 'REPLACE_ME') {
    console.error(`[config] missing environment variable ${name}`);
    process.exit(1);
  }
}

// Batched inserts: the device replays up to 240 queued measurements at once after an outage.
const FLUSH_EVERY_MS = 2000;
const MAX_BATCH = 100;
// If the database is unreachable, keep rows in memory (bounded) and retry on next flush.
const MAX_PENDING = 5000;

const log = (...args) => console.log(new Date().toISOString(), ...args);
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

let pending = [];
const stats = { received: 0, replayed: 0, inserted: 0, failedFlushes: 0, dropped: 0, invalid: 0 };

// "frigo/1/temperature" -> "frigo/1" (same value the app used to store in `frigo`).
const fridgeOf = (topic) => topic.split('/').slice(0, -1).join('/');
const tsToIso = (ts) => (typeof ts === 'number' && ts > 0 ? new Date(ts * 1000).toISOString() : null);

function toRow(topic, payload) {
  let data;
  try {
    data = JSON.parse(payload.toString());
  } catch {
    return null;
  }
  if (typeof data.temp !== 'number') return null;
  return {
    frigo: fridgeOf(topic),
    temp: data.temp,
    hum: typeof data.hum === 'number' ? data.hum : null,
    mesure_ts: tsToIso(data.ts), // device timestamp (original time, even for replayed rows)
    replayed: data.replay === true, // kept in memory for stats only, removed before insert
  };
}

async function flush() {
  if (pending.length === 0) return;
  const batch = pending.slice(0, MAX_BATCH);
  const rows = batch.map(({ replayed, ...row }) => row);
  const { error } = await supabase.from('mesures').insert(rows);
  if (error) {
    stats.failedFlushes += 1;
    log(`[db] insert failed (${batch.length} rows kept for retry): ${error.message}`);
    return;
  }
  pending = pending.slice(batch.length);
  stats.inserted += batch.length;
}

const client = mqtt.connect(MQTT_URL, {
  username: MQTT_USER,
  password: MQTT_PASS,
  clientId: `backend-frigo-${process.pid}`,
  clean: true,
  reconnectPeriod: 5000,
  connectTimeout: 10000,
  rejectUnauthorized: true, // verify the broker certificate (Let's Encrypt)
});

client.on('connect', () => {
  log('[mqtt] connected');
  // `+` = any fridge: frigo/1, frigo/2... QoS 1 between broker and backend.
  client.subscribe('frigo/+/temperature', { qos: 1 }, (err, granted) => {
    if (err) log('[mqtt] subscribe error', err.message);
    else log('[mqtt] subscribed', JSON.stringify(granted));
  });
});
client.on('reconnect', () => log('[mqtt] reconnecting...'));
client.on('offline', () => log('[mqtt] offline'));
client.on('error', (err) => {
  log('[mqtt] error', err.message);
  // Refused CONNACK (bad credentials, ACL): mqtt.js v5 stops retrying. Exit and let
  // Docker restart us with its own back-off instead of staying silently disconnected.
  if (err.code === 4 || err.code === 5 || /not authori[sz]ed|bad user/i.test(err.message)) process.exit(1);
});

client.on('message', (topic, payload) => {
  const row = toRow(topic, payload);
  if (!row) {
    stats.invalid += 1;
    return;
  }
  stats.received += 1;
  if (row.replayed) stats.replayed += 1;
  pending.push(row);
  if (pending.length > MAX_PENDING) {
    const extra = pending.length - MAX_PENDING;
    pending = pending.slice(extra); // database down for a long time: drop the oldest
    stats.dropped += extra;
  }
});

const flushTimer = setInterval(() => flush().catch((e) => log('[db] flush error', e.message)), FLUSH_EVERY_MS);
const statsTimer = setInterval(() => log('[stats]', JSON.stringify({ ...stats, pending: pending.length })), 60000);

async function shutdown(signal) {
  log(`[app] ${signal} received, flushing ${pending.length} rows before exit`);
  clearInterval(flushTimer);
  clearInterval(statsTimer);
  while (pending.length) {
    const before = pending.length;
    await flush();
    if (pending.length === before) break; // database unreachable: give up
  }
  client.end(false, {}, () => process.exit(0));
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

log(`[app] backend-frigo starting, broker ${MQTT_URL}, user ${MQTT_USER}`);
