import { useCallback, useEffect, useRef, useState } from 'react';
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
  TOPIC_STATUS,
  TOPIC_TEMPERATURE,
  TOPIC_WILDCARD,
  USE_CLOUD,
} from '../config/fridge';
import { tsToDate } from '../utils/time';

// Delai max d'attente de la reponse de l'objet a une commande.
const ACK_TIMEOUT_MS = 8000;

// Hook : encapsule TOUTE la logique MQTT et expose l'etat "brut" du frigo,
// tel que decrit par le contrat. L'app CONSOMME ces topics (y compris les
// alertes calculees par l'objet), elle ne recalcule pas les regles.
export function useFridgeMqtt() {
  const [brokerStatus, setBrokerStatus] = useState('deconnecte'); // lien app <-> broker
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
  const [cmdState, setCmdState] = useState('idle'); // idle | envoi | envoyee | erreur
  const clientRef = useRef(null);
  const ackTimerRef = useRef(null);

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
    client.on('close', () => setBrokerStatus('deconnecte'));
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
          if (typeof data.temp === 'number') {
            setTemp(data.temp);
            const at = tsToDate(data.ts) || new Date();
            setMeasureTs(tsToDate(data.ts));
            setHistory((prev) => [...prev, { value: data.temp, at }].slice(-HISTORY_SIZE));
          }
          if (typeof data.hum === 'number') setHum(data.hum);
          setLastSeen(new Date());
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
        if (topic === TOPIC_ALERT_ACK) {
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
  };
}
