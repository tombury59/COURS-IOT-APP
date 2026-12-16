import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
// Build "dist" de mqtt v4 : utilise le WebSocket global de React Native,
// sans les modules Node (stream, buffer...) qu'exigerait la v5.
import mqtt from 'mqtt/dist/mqtt';
import {
  BROKER_URL,
  CLOUD_PASSWORD,
  CLOUD_USERNAME,
  HISTORY_SIZE,
  TOPIC_ALERT_ACK,
  TOPIC_ALERT_DOOR,
  TOPIC_ALERT_TEMP,
  TOPIC_CMD,
  TOPIC_DOOR,
  TOPIC_INFO,
  TOPIC_STATUS,
  TOPIC_TEMPERATURE,
  TOPIC_WILDCARD,
  USE_CLOUD,
} from '../config/fridge';
import { loadSnapshot, saveSnapshot } from '../services/offlineCache';
import { latencyStats, nowMs, sleep } from '../utils/latency';
import { tsToDate } from '../utils/time';

// Delai max d'attente de la reponse de l'objet a une commande.
const ACK_TIMEOUT_MS = 8000;
// Cycle de vie : en arriere-plan, on coupe proprement la connexion apres ce delai
// (un simple aller-retour vers une autre app ne coupe donc rien). L'OS suspendrait
// de toute facon le JS : autant fermer nous-memes, proprement, et economiser batterie/data.
const BACKGROUND_GRACE_MS = 30000;
// Mode hors ligne : on sauvegarde le dernier etat connu au plus toutes les X ms
// (une mesure arrive toutes les 5 s : inutile d'ecrire a chaque message).
const CACHE_SAVE_DEBOUNCE_MS = 3000;
// Mesure de latence : nombre de pings par niveau de QoS, pause entre deux pings, delai de perte.
const PINGS_PER_QOS = 20;
const PING_GAP_MS = 150;
const PING_TIMEOUT_MS = 3000;
// Rattrapage : l'objet renvoie sa file d'attente par paquets de 10. On considere le
// rattrapage termine quand plus aucune mesure rejouee n'arrive pendant ce delai,
// puis on affiche le bilan pendant REPLAY_NOTICE_MS.
const REPLAY_SETTLE_MS = 1500;
const REPLAY_NOTICE_MS = 12000;

function logLifecycle(msg) {
  console.log(`[cycle de vie ${new Date().toLocaleTimeString()}] ${msg}`);
}

// Hook : encapsule TOUTE la logique MQTT et expose l'etat "brut" du frigo,
// tel que decrit par le contrat. L'app CONSOMME ces topics (y compris les
// alertes calculees par l'objet), elle ne recalcule pas les regles.
export function useFridgeMqtt() {
  const [brokerStatus, setBrokerStatus] = useState('connexion...'); // lien app <-> broker (la connexion demarre au montage)
  const [sensorStatus, setSensorStatus] = useState('inconnu'); // online / offline (LWT)
  const [temp, setTemp] = useState(null);
  const [hum, setHum] = useState(null);
  const [measureTs, setMeasureTs] = useState(null); // horodatage objet de la derniere mesure (Date|null)
  const [lastSeen, setLastSeen] = useState(null); // heure de RECEPTION (pour "mesure perimee")
  const [door, setDoor] = useState({ open: null, ts: null }); // frigo/1/door
  const [tempAlert, setTempAlert] = useState(null); // frigo/1/alert/temperature {active,reason,temp,ts}
  const [doorAlert, setDoorAlert] = useState(null); // frigo/1/alert/door
  const [history, setHistory] = useState([]); // points { value, at } pour la courbe
  const [errorMsg, setErrorMsg] = useState(null);
  // Commande "acquitter l'alarme" : etat de l'envoi. L'etat "acquitte" lui-meme
  // vient du champ `muted` des alertes retenues (tempAlert / doorAlert).
  const [deviceInfo, setDeviceInfo] = useState(null); // frigo/1/info {fw, wifi_fw, ota, ts}
  const [cmdState, setCmdState] = useState('idle'); // idle | envoi | envoyee | erreur
  const [appState, setAppState] = useState(AppState.currentState); // active | background | inactive
  const clientRef = useRef(null);
  const ackTimerRef = useRef(null);
  const pausedRef = useRef(false); // vrai quand NOUS avons coupe la connexion (arriere-plan)
  // Origine des donnees affichees : 'aucune' | 'cache' (telephone) | 'direct' (broker).
  const [dataSource, setDataSource] = useState('aucune');
  const [cachedAt, setCachedAt] = useState(null); // date de sauvegarde du cache affiche
  const liveRef = useRef(false); // vrai des qu'une mesure est arrivee en direct
  // Latence : pings en cours (id -> {t0, echo, resolve}) et resultat du dernier test.
  const pingsRef = useRef(new Map());
  const [latency, setLatency] = useState({ running: false, progress: 0, total: 0, results: null });
  // Bilan du dernier rattrapage apres coupure : { count, at } pendant REPLAY_NOTICE_MS, sinon null.
  const [replayed, setReplayed] = useState(null);
  const replayCountRef = useRef(0);
  const replaySettleRef = useRef(null);
  const replayNoticeRef = useRef(null);

  useEffect(
    () => () => {
      clearTimeout(replaySettleRef.current);
      clearTimeout(replayNoticeRef.current);
    },
    []
  );

  // Demarrage : on affiche le dernier etat connu (cache), sans ecraser ce qui
  // serait deja arrive du broker entre-temps (messages retenus).
  useEffect(() => {
    loadSnapshot().then((s) => {
      if (!s || liveRef.current) return;
      setTemp((prev) => prev ?? s.temp);
      setHum((prev) => prev ?? s.hum);
      setMeasureTs((prev) => prev ?? s.measureTs);
      setDoor((prev) => (prev.open === null ? s.door : prev));
      setTempAlert((prev) => prev ?? s.tempAlert);
      setDoorAlert((prev) => prev ?? s.doorAlert);
      setSensorStatus((prev) => (prev === 'inconnu' ? s.sensorStatus : prev));
      setHistory((prev) => (prev.length ? prev : s.history));
      setCachedAt(s.savedAt);
      setDataSource('cache');
      console.log(`[hors ligne] dernier etat connu restaure (sauvegarde du ${s.savedAt?.toLocaleString()})`);
    });
  }, []);

  useEffect(() => {
    const options = {
      clientId: `app-frigo-${Math.random().toString(16).slice(2, 10)}`,
      clean: true,
      connectTimeout: 8000,
      reconnectPeriod: 4000, // reconnexion automatique
    };
    if (USE_CLOUD) {
      options.username = CLOUD_USERNAME;
      options.password = CLOUD_PASSWORD;
    }

    setBrokerStatus('connexion...');
    const client = mqtt.connect(BROKER_URL, options);
    clientRef.current = client;

    client.on('connect', () => {
      setBrokerStatus('connecte');
      setErrorMsg(null);
      // Un seul abonnement wildcard : on recoit tous les topics du frigo,
      // y compris les retenus (status, door, alert/*) des la connexion.
      client.subscribe(TOPIC_WILDCARD, { qos: 1 }, (err) => {
        if (err) setErrorMsg(`Echec abonnement : ${err.message}`);
      });
    });
    client.on('reconnect', () => setBrokerStatus('reconnexion...'));
    // "en pause" = coupure volontaire (arriere-plan), a distinguer d'une vraie panne.
    client.on('close', () => setBrokerStatus(pausedRef.current ? 'en pause' : 'deconnecte'));
    client.on('offline', () => setBrokerStatus('hors ligne'));
    client.on('error', (err) => setErrorMsg(err?.message || String(err)));

    client.on('message', (topic, payload) => {
      const text = payload.toString();
      try {
        if (topic === TOPIC_STATUS) {
          setSensorStatus(text); // texte brut: "online" / "offline"
          return;
        }
        if (topic === TOPIC_TEMPERATURE) {
          const data = JSON.parse(text);
          if (data.replay) {
            // Mesure rejouee par la file d'attente de l'objet apres une coupure :
            // on la range a sa place dans la courbe, sans en faire la valeur "actuelle".
            const at = tsToDate(data.ts);
            if (typeof data.temp === 'number' && at) {
              setHistory((prev) =>
                [...prev, { value: data.temp, at, replay: true }].sort((a, b) => a.at - b.at).slice(-HISTORY_SIZE)
              );
            }
            // L'objet est vivant : une mesure rejouee compte pour la detection "mesure perimee".
            setLastSeen(new Date());
            // Bilan visible du rattrapage, une fois le dernier paquet recu.
            replayCountRef.current += 1;
            clearTimeout(replaySettleRef.current);
            replaySettleRef.current = setTimeout(() => {
              const count = replayCountRef.current;
              replayCountRef.current = 0;
              console.log(`[file d'attente] ${count} mesures rattrapees apres coupure`);
              setReplayed({ count, at: new Date() });
              clearTimeout(replayNoticeRef.current);
              replayNoticeRef.current = setTimeout(() => setReplayed(null), REPLAY_NOTICE_MS);
            }, REPLAY_SETTLE_MS);
            return;
          }
          if (typeof data.temp === 'number') {
            setTemp(data.temp);
            const at = tsToDate(data.ts) || new Date();
            setMeasureTs(tsToDate(data.ts));
            setHistory((prev) => [...prev, { value: data.temp, at }].slice(-HISTORY_SIZE));
          }
          if (typeof data.hum === 'number') setHum(data.hum);
          setLastSeen(new Date());
          liveRef.current = true;
          setDataSource('direct');
          return;
        }
        if (topic === TOPIC_DOOR) {
          const d = JSON.parse(text);
          setDoor({ open: !!d.open, ts: tsToDate(d.ts) });
          return;
        }
        if (topic === TOPIC_ALERT_TEMP) {
          setTempAlert(JSON.parse(text)); // {active, reason, muted, temp, ts}
          return;
        }
        if (topic === TOPIC_ALERT_DOOR) {
          setDoorAlert(JSON.parse(text)); // {active, reason, muted, temp, ts}
          return;
        }
        if (topic === TOPIC_INFO) {
          setDeviceInfo(JSON.parse(text));
          return;
        }
        if (topic === TOPIC_CMD) {
          // L'app est abonnee a frigo/1/# : elle recoit l'ECHO de ses propres commandes.
          // Pour un ping, cet echo mesure l'aller-retour app <-> broker seul.
          const c = JSON.parse(text);
          const p = c.action === 'ping' ? pingsRef.current.get(c.id) : null;
          if (p && p.echo === null) p.echo = nowMs() - p.t0;
          return;
        }
        if (topic === TOPIC_ALERT_ACK) {
          const a = JSON.parse(text);
          if (a.action === 'pong') {
            // Reponse de l'objet a un ping : aller-retour complet app -> broker -> objet -> broker -> app.
            const p = pingsRef.current.get(a.id);
            if (p) p.resolve({ broker: p.echo, full: nowMs() - p.t0 });
            return;
          }
          // Reponse de l'objet {action, applied, ts} : la commande a ete traitee.
          clearTimeout(ackTimerRef.current);
          setCmdState('idle');
          return;
        }
      } catch (e) {
        setErrorMsg(`Message illisible sur ${topic} : ${text}`);
      }
    });

    return () => {
      clearTimeout(ackTimerRef.current);
      client.end(true);
      clientRef.current = null;
    };
  }, []);

  // Sauvegarde du dernier etat connu, seulement pour des donnees recues en direct.
  useEffect(() => {
    if (dataSource !== 'direct') return;
    const id = setTimeout(() => {
      saveSnapshot({ temp, hum, measureTs, door, tempAlert, doorAlert, sensorStatus, history });
    }, CACHE_SAVE_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [dataSource, temp, hum, measureTs, door, tempAlert, doorAlert, sensorStatus, history]);

  // Cycle de vie : premier plan -> connecte ; arriere-plan -> coupe apres BACKGROUND_GRACE_MS ;
  // arret (demontage) -> client.end() dans le nettoyage de l'effet ci-dessus.
  useEffect(() => {
    let pauseTimer = null;
    const sub = AppState.addEventListener('change', (next) => {
      setAppState(next);
      const client = clientRef.current;
      if (!client) return;

      if (next === 'active') {
        clearTimeout(pauseTimer);
        // Filet de securite : une fermeture restee bloquee ("disconnecting" sans jamais
        // aboutir) empecherait toute reconnexion. On la force avant de se reconnecter.
        const stuck = client.disconnecting && !client.disconnected;
        if (pausedRef.current || stuck) {
          pausedRef.current = false;
          logLifecycle(stuck ? 'premier plan -> fermeture bloquee, reconnexion forcee' : 'premier plan -> reconnexion MQTT');
          setBrokerStatus('connexion...');
          if (stuck) client.disconnecting = false; // end() ignore l'appel si deja "disconnecting"
          // (si un reconnect() avait ete reporte, mqtt.js le relance lui-meme a la fermeture :
          // on ne reconnecte que s'il ne l'a pas deja fait, pour eviter deux connexions)
          if (stuck) client.end(true, () => client.disconnected && client.reconnect());
          else client.reconnect(); // les messages retenus (status, door, alertes) reviennent aussitot
        } else {
          logLifecycle('premier plan (connexion conservee)');
        }
      } else if (next === 'background') {
        logLifecycle(`arriere-plan -> deconnexion dans ${BACKGROUND_GRACE_MS / 1000} s si pas de retour`);
        clearTimeout(pauseTimer);
        pauseTimer = setTimeout(() => {
          pausedRef.current = true;
          // Les anciennes mesures ne sont plus "fraiches" : on oublie l'heure de reception
          // pour ne pas declencher une fausse alerte "mesure perimee" au retour.
          setLastSeen(null);
          logLifecycle('arriere-plan prolonge -> connexion MQTT fermee');
          // Fermeture FORCEE : iOS suspend souvent l'app avant ce delai et la socket meurt
          // en silence. Une fermeture "polie" (end(false)) attendrait alors une reponse qui
          // ne vient jamais : mqtt.js resterait bloque en "disconnecting" et reconnect()
          // serait reporte indefiniment (app hors ligne pour toujours). L'app n'a pas de LWT :
          // ne pas envoyer le paquet DISCONNECT n'a aucun effet cote broker.
          client.end(true);
        }, BACKGROUND_GRACE_MS);
      }
    });
    return () => {
      clearTimeout(pauseTimer);
      sub.remove();
    };
  }, []);

  // Un ping : resout {broker, full} en ms, ou {broker: null, full: null} si perdu (timeout).
  const pingOnce = useCallback((qos) => {
    const client = clientRef.current;
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        const p = pingsRef.current.get(id);
        pingsRef.current.delete(id);
        resolve({ broker: p?.echo ?? null, full: null });
      }, PING_TIMEOUT_MS);
      pingsRef.current.set(id, {
        t0: nowMs(),
        echo: null,
        resolve: (r) => {
          clearTimeout(timer);
          pingsRef.current.delete(id);
          resolve(r);
        },
      });
      client.publish(TOPIC_CMD, JSON.stringify({ action: 'ping', id }), { qos });
    });
  }, []);

  // Test complet : PINGS_PER_QOS pings en QoS 0, puis autant en QoS 1, l'un apres l'autre.
  const runLatencyTest = useCallback(async () => {
    const client = clientRef.current;
    if (!client || !client.connected) {
      setErrorMsg('Mesure impossible : broker non connecte');
      return;
    }
    const total = PINGS_PER_QOS * 2;
    let done = 0;
    setLatency({ running: true, progress: 0, total, results: null });
    const results = {};
    for (const qos of [0, 1]) {
      const raw = [];
      for (let i = 0; i < PINGS_PER_QOS; i++) {
        raw.push(await pingOnce(qos));
        done += 1;
        setLatency((s) => ({ ...s, progress: done }));
        await sleep(PING_GAP_MS);
      }
      results[`qos${qos}`] = {
        broker: latencyStats(raw.map((r) => r.broker)),
        full: latencyStats(raw.map((r) => r.full)),
      };
    }
    const at = new Date();
    setLatency({ running: false, progress: total, total, results: { ...results, at } });
    // Trace complete dans les logs Expo : c'est la preuve a garder pour le dossier.
    console.log(`[latence ${at.toISOString()}] ${JSON.stringify(results)}`);
  }, [pingOnce]);

  // Demande a l'objet de couper son buzzer. L'alerte, elle, reste active
  // (pas d'effet de bord) : seul l'objet decide quand elle se termine.
  // QoS 1 : le broker confirme la reception (PUBACK), la commande ne se perd pas en route.
  const ackAlarm = useCallback(() => {
    const client = clientRef.current;
    if (!client || !client.connected) {
      setCmdState('erreur');
      setErrorMsg('Commande impossible : broker non connecte');
      return;
    }
    setCmdState('envoi');
    client.publish(TOPIC_CMD, JSON.stringify({ action: 'ack_alarm' }), { qos: 1 }, (err) => {
      if (err) {
        setCmdState('erreur');
        setErrorMsg(`Echec envoi commande : ${err.message}`);
      } else {
        setCmdState('envoyee'); // recu par le broker ; on attend la reponse de l'objet (alert/ack)
        // Sans reponse de l'objet (ex. carte hors ligne), on debloque le bouton.
        // Le minuteur est annule des que la reponse alert/ack arrive.
        clearTimeout(ackTimerRef.current);
        ackTimerRef.current = setTimeout(() => {
          setCmdState('erreur');
          setErrorMsg('Pas de réponse du frigo à la commande (objet hors ligne ?)');
        }, ACK_TIMEOUT_MS);
      }
    });
  }, []);

  return {
    brokerStatus,
    sensorStatus,
    temp,
    hum,
    measureTs,
    lastSeen,
    door,
    tempAlert,
    doorAlert,
    history,
    errorMsg,
    cmdState,
    ackAlarm,
    appState,
    dataSource,
    cachedAt,
    latency,
    runLatencyTest,
    deviceInfo,
    replayed,
  };
}
