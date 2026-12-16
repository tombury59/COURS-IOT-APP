import { useEffect, useRef, useState } from 'react';
import { LOCAL_ALERT_DELAY_SEC, STALE_SEC, TEMP_MAX, TEMP_MIN } from '../config/fridge';
import { doorAlertMessage, tempAlertMessage } from '../utils/alerts';

// Libelle d'une alerte temperature calculee localement.
function localTempLabel(t) {
  if (t > TEMP_MAX) return `Température trop haute (${t.toFixed(1).replace('.', ',')} °C)`;
  if (t < TEMP_MIN) return `Température trop basse (${t.toFixed(1).replace('.', ',')} °C)`;
  return `Température hors plage (${t.toFixed(1).replace('.', ',')} °C)`;
}

// Hook : agrege l'etat d'alerte de la chaine du froid.
//
// Priorite a l'OBJET : s'il publie alert/temperature, l'app ne fait que le
// consommer. Mais tant que l'objet n'a jamais publie d'alerte temperature,
// l'app calcule elle-meme un FILET DE SECURITE (hors plage > LOCAL_ALERT_DELAY).
// Elle ajoute aussi deux cas qu'elle seule voit : "capteur muet" (status
// offline) et "mesure perimee" (plus de donnee recente, non notifiee).
export function useColdChainAlerts({ temp, sensorStatus, tempAlert, doorAlert, lastSeen }) {
  const [alerts, setAlerts] = useState([]); // journal (plus recent en tete)
  const [now, setNow] = useState(Date.now());
  const [localTempAlertActive, setLocalTempAlertActive] = useState(false);

  const prevTempKey = useRef('init');
  const prevDoorKey = useRef('init');
  const prevSensor = useRef('inconnu');
  const prevStale = useRef(false);

  // Vrai tant que l'objet signale une alerte temperature ACTIVE.
  // Le filet local tourne sinon (y compris si un alert/temperature retenu
  // "active:false" traine sur le broker).
  const objectActiveRef = useRef(false);
  objectActiveRef.current = !!tempAlert?.active;

  const localOutSinceRef = useRef(null);
  const localActiveRef = useRef(false);
  const latest = useRef({ temp });
  latest.current = { temp };

  function pushAlert(level, message, silent = false) {
    setAlerts((prev) =>
      [{ id: `${Date.now()}-${Math.random()}`, level, message, at: new Date(), silent }, ...prev].slice(0, 50)
    );
  }

  // 1 s : horloge (pour "mesure perimee") + moteur local de secours.
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      if (objectActiveRef.current) {
        // L'objet signale deja une alerte active -> on efface l'etat local.
        localOutSinceRef.current = null;
        if (localActiveRef.current) {
          localActiveRef.current = false;
          setLocalTempAlertActive(false);
        }
        return;
      }
      const t = latest.current.temp;
      if (t === null || t === undefined) return;
      const inRange = t >= TEMP_MIN && t <= TEMP_MAX;
      if (inRange) {
        if (localOutSinceRef.current !== null) localOutSinceRef.current = null;
        if (localActiveRef.current) {
          localActiveRef.current = false;
          setLocalTempAlertActive(false);
          pushAlert('info', 'Température revenue dans la plage');
        }
        return;
      }
      if (localOutSinceRef.current === null) localOutSinceRef.current = Date.now();
      if (!localActiveRef.current && Date.now() - localOutSinceRef.current >= LOCAL_ALERT_DELAY_SEC * 1000) {
        localActiveRef.current = true;
        setLocalTempAlertActive(true);
        pushAlert('danger', localTempLabel(t));
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Alerte temperature publiee par l'objet -> journal.
  useEffect(() => {
    const key = tempAlert ? `${tempAlert.active}-${tempAlert.reason}` : 'none';
    if (key === prevTempKey.current) return;
    const wasInit = prevTempKey.current === 'init';
    prevTempKey.current = key;
    if (tempAlert?.active) pushAlert('danger', tempAlertMessage(tempAlert));
    else if (!wasInit && tempAlert) pushAlert('info', tempAlertMessage(tempAlert));
  }, [tempAlert]);

  // Alerte porte publiee par l'objet -> journal.
  useEffect(() => {
    const key = doorAlert ? `${doorAlert.active}-${doorAlert.reason}` : 'none';
    if (key === prevDoorKey.current) return;
    const wasInit = prevDoorKey.current === 'init';
    prevDoorKey.current = key;
    if (doorAlert?.active) pushAlert('danger', doorAlertMessage(doorAlert));
    else if (!wasInit && doorAlert) pushAlert('info', doorAlertMessage(doorAlert));
  }, [doorAlert]);

  // Transition de statut capteur (online/offline).
  useEffect(() => {
    if (sensorStatus === prevSensor.current) return;
    const prev = prevSensor.current;
    prevSensor.current = sensorStatus;
    if (sensorStatus === 'offline') pushAlert('danger', 'Le frigo ne répond plus');
    else if (sensorStatus === 'online' && prev === 'offline') pushAlert('info', 'Le frigo répond de nouveau');
  }, [sensorStatus]);

  // --- Valeurs derivees ---
  const objectActive = !!tempAlert?.active;
  const sensorOffline = sensorStatus === 'offline';
  // Alerte temperature = celle de l'objet si active, sinon le filet local.
  const tempAlertActive = objectActive || localTempAlertActive;
  const tempAlertLabel = objectActive
    ? tempAlertMessage(tempAlert)
    : temp !== null
    ? localTempLabel(temp)
    : '';
  const doorAlertActive = !!doorAlert?.active;
  const doorAlertLabel = doorAlertMessage(doorAlert);
  const staleSec = lastSeen ? (now - lastSeen.getTime()) / 1000 : null;
  const stale = !sensorOffline && staleSec !== null && staleSec > STALE_SEC;
  const alertActive = tempAlertActive || doorAlertActive || sensorOffline;

  // "Mesure perimee" : journalisee mais SILENCIEUSE (pas de notification).
  useEffect(() => {
    if (stale && !prevStale.current) pushAlert('danger', 'Aucune mesure récente', true);
    prevStale.current = stale;
  }, [stale]);

  return {
    alerts,
    alertActive,
    tempAlertActive,
    tempAlertLabel,
    doorAlertActive,
    doorAlertLabel,
    sensorOffline,
    stale,
    staleSec,
    usingLocalTemp: !objectActive,
  };
}
