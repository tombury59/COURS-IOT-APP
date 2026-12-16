// MQTT push vs HTTP polling, measured side by side on the same machine and clock.
// Run from the app folder (uses its .env and node_modules, never prints secrets):
//   node --env-file=.env tools/compare-mqtt-http.mjs
import https from 'node:https';
import { createRequire } from 'node:module';

const mqtt = createRequire(`${process.cwd()}/package.json`)('mqtt');

const env = process.env;
const BASE = env.EXPO_PUBLIC_TOPIC_BASE || 'frigo/1';
const BROKER_HOST = new URL(env.EXPO_PUBLIC_BROKER_URL).hostname;
const SUPA = env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
const KEY = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const DURATION_MS = 60000;
const POLL_MS = 5000;

const now = () => performance.now();
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? Math.round(s[Math.floor((s.length - 1) / 2)]) : null;
};

// ---- MQTT: push, one long-lived TLS connection ----
const seenMqtt = new Map(); // device ts (s) -> arrival time (ms)
let windowStart = Infinity;
const client = mqtt.connect(`mqtts://${BROKER_HOST}:8883`, {
  username: env.EXPO_PUBLIC_CLOUD_USERNAME || 'app-frigo',
  password: env.EXPO_PUBLIC_CLOUD_PASSWORD,
  clientId: `cmp-mqtt-${Math.random().toString(16).slice(2, 8)}`,
  reconnectPeriod: 0,
});
client.on('message', (_t, payload) => {
  const d = JSON.parse(payload.toString());
  if (d.replay || !d.ts) return;
  if (now() >= windowStart && !seenMqtt.has(d.ts)) seenMqtt.set(d.ts, now());
});
const mqttConnected = new Promise((resolve, reject) => {
  client.on('connect', () => client.subscribe(`${BASE}/temperature`, { qos: 1 }, resolve));
  client.on('error', reject);
});
const mqttBytes = () => (client.stream?.bytesRead ?? 0) + (client.stream?.bytesWritten ?? 0);

// ---- HTTP: polling the Supabase REST API, keep-alive connection ----
const agent = new https.Agent({ keepAlive: true, maxSockets: 1 });
const sockets = new Set();
const seenHttp = new Map();
let httpRequests = 0;
let httpEmpty = 0; // polls that returned nothing new
const httpBytes = () => [...sockets].reduce((n, s) => n + s.bytesRead + s.bytesWritten, 0);
const url = `${SUPA}/rest/v1/mesures?select=mesure_ts&frigo=eq.${encodeURIComponent(BASE)}&order=mesure_ts.desc.nullslast&limit=1`;
let httpErrorShown = false;

function poll() {
  return new Promise((resolve) => {
    const req = https.request(url, { agent, headers: { apikey: KEY } }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        httpRequests += 1;
        if (res.statusCode !== 200 && !httpErrorShown) {
          httpErrorShown = true;
          console.log(`HTTP ${res.statusCode} : ${body.slice(0, 120)}`);
        }
        const parsed = JSON.parse(body);
        const row = Array.isArray(parsed) ? parsed[0] : null;
        const ts = row?.mesure_ts ? Math.round(Date.parse(row.mesure_ts) / 1000) : null;
        if (ts && now() >= windowStart && !seenHttp.has(ts)) seenHttp.set(ts, now());
        else httpEmpty += 1;
        resolve();
      });
    });
    req.on('socket', (s) => sockets.add(s));
    req.on('error', () => resolve());
    req.end();
  });
}

// ---- Run ----
await mqttConnected;
await poll(); // opens the HTTP keep-alive connection (TLS handshake), like the MQTT one above
const setup = { mqtt: mqttBytes(), http: httpBytes() };
httpRequests = 0;
httpEmpty = 0;
const base = { mqtt: mqttBytes(), http: httpBytes() };
windowStart = now();
console.log(`Mesure en cours pendant ${DURATION_MS / 1000} s (polling HTTP toutes les ${POLL_MS / 1000} s)...`);
const timer = setInterval(poll, POLL_MS);
await new Promise((r) => setTimeout(r, DURATION_MS));
clearInterval(timer);
await new Promise((r) => setTimeout(r, 3000)); // let the last HTTP poll / backend flush land

const delays = [...seenHttp.keys()].filter((k) => seenMqtt.has(k)).map((k) => seenHttp.get(k) - seenMqtt.get(k));
const result = {
  duree_s: DURATION_MS / 1000,
  mesures_recues: { mqtt: seenMqtt.size, http: seenHttp.size },
  mesures_ratees_par_http: [...seenMqtt.keys()].filter((k) => !seenHttp.has(k)).length,
  delai_http_vs_mqtt_ms: { mediane: median(delays), min: delays.length ? Math.round(Math.min(...delays)) : null, max: delays.length ? Math.round(Math.max(...delays)) : null },
  requetes_http: httpRequests,
  requetes_http_sans_nouveaute: httpEmpty,
  octets_pendant_mesure: { mqtt: mqttBytes() - base.mqtt, http: httpBytes() - base.http },
  octets_par_mesure_recue: {
    mqtt: seenMqtt.size ? Math.round((mqttBytes() - base.mqtt) / seenMqtt.size) : null,
    http: seenHttp.size ? Math.round((httpBytes() - base.http) / seenHttp.size) : null,
  },
  octets_ouverture_connexion_tls: setup,
};
console.log(`[comparaison ${new Date().toISOString()}] ${JSON.stringify(result)}`);
client.end(true);
agent.destroy();
