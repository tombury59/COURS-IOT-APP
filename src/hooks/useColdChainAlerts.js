import { useEffect, useRef, useState } from 'react';
import { LOCAL_ALERT_DELAY_SEC, STALE_SEC, TEMP_MAX, TEMP_MIN } from '../config/fridge';
import { doorAlertMessage, tempAlertMessage } from '../utils/alerts';

// Quand le BROKER s'arrete, il publie le "offline" (LWT) de l'objet juste AVANT de
// couper l'app. Un "offline" n'est donc confirme qu'apres OFFLINE_CONFIRM_SEC sans
// coupure de l'app : sinon c'est le broker qui tombe, pas le frigo. (Une vraie panne
// du frigo n'est de toute facon detectee par le broker qu'apres son keepalive.)
const OFFLINE_CONFIRM_SEC = 5;
// Apres la reconnexion, l'objet met jusqu'a 60 s a revenir (backoff). Pendant ce
// delai, on affiche "le frigo se reconnecte" plutot qu'une panne du frigo.
const RECONNECT_GRACE_SEC = 90;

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
export function useColdChainAlerts({ temp, sensorStatus, tempAlert, doorAlert, lastSeen, brokerStatus }) {
  const [alerts, setAlerts] = useState([]); // journal (plus recent en tete)
  const [now, setNow] = useState(Date.now());
  const [localTempAlertActive, setLocalTempAlertActive] = useState(false);

  const prevTempKey = useRef('init');
  const prevDoorKey = useRef('init');
  const prevOffline = useRef(false);
  const prevStale = useRef(false);

  // Coupure du broker vue par l'app : a la reconnexion, on ouvre une periode de grace
  // pour le "offline" retenu. Pas de grace au demarrage (un "offline" retenu y est
  // une vraie information) ni si le frigo etait deja injoignable avant la coupure.
  const brokerLive = brokerStatus === 'connecte';
  const seenLiveRef = useRef(false);
  const brokerLostRef = useRef(false);
  const offlineBeforeLossRef = useRef(false);
  const [graceUntil, setGraceUntil] = useState(0);
  // Depuis quand le statut est "offline" (null sinon).
  const [offlineSince, setOfflineSince] = useState(null);
  const offlineSinceRef = useRef(null);
  offlineSinceRef.current = offlineSince;

  // Depuis quand la chaine app -> broker -> frigo est retablie : on ne peut pas exiger
  // une mesure "recente" avant ce moment (le frigo vide d'abord sa file d'attente).
  const [linkSince, setLinkSince] = useState(0);

  useEffect(() => {
    setOfflineSince(sensorStatus === 'offline' ? Date.now() : null);
    if (sensorStatus === 'online') setLinkSince(Date.now());
  }, [sensorStatus]);

  useEffect(() => {
    if (brokerLive) {
      setLinkSince(Date.now());
      if (brokerLostRef.current && !offlineBeforeLossRef.current) {
        setGraceUntil(Date.now() + RECONNECT_GRACE_SEC * 1000);
      }
      brokerLostRef.current = false;
      seenLiveRef.current = true;
    } else if (seenLiveRef.current && !brokerLostRef.current && brokerStatus !== 'en pause') {
      // "en pause" = coupure volontaire en arriere-plan, pas une panne du broker.
      brokerLostRef.current = true;
      // Frigo deja injoignable AVANT la coupure = "offline" confirme, pas celui que
      // le broker vient de publier en s'arretant.
      const since = offlineSinceRef.current;
      offlineBeforeLossRef.current = since !== null && Date.now() - since >= OFFLINE_CONFIRM_SEC * 1000;
    }
  }, [brokerLive, brokerStatus]);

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

  // --- Valeurs derivees ---
  const objectActive = !!tempAlert?.active;
  const statusOffline = sensorStatus === 'offline';
  const inGrace = now < graceUntil;
  const offlineConfirmed = offlineSince !== null && now - offlineSince >= OFFLINE_CONFIRM_SEC * 1000;
  // Broker injoignable : on ne sait rien de l'etat du frigo, la banniere "Hors ligne" suffit.
  // Frigo qui se reconnecte apres une coupure du broker (pas une panne du frigo).
  const sensorReconnecting = brokerLive && statusOffline && inGrace;
  // Vraie panne : offline confirme, broker joignable, hors periode de grace.
  const sensorOffline = brokerLive && statusOffline && offlineConfirmed && !inGrace;

  // Transition "frigo injoignable" -> journal + notification.
  useEffect(() => {
    // Broker coupe : etat inconnu, on garde le dernier etat journalise (pas de doublon au retour).
    if (!brokerLive) return;
    if (sensorOffline && !prevOffline.current) pushAlert('danger', 'Le frigo ne répond plus');
    else if (!sensorOffline && prevOffline.current && sensorStatus === 'online') {
      pushAlert('info', 'Le frigo répond de nouveau');
    }
    prevOffline.current = sensorOffline;
  }, [sensorOffline, sensorStatus, brokerLive]);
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
  // Seulement broker joignable : sinon "aucune mesure" s'explique par la coupure elle-meme.
  // Le delai court depuis la derniere mesure OU le retour de la liaison (le plus recent),
  // pour ne pas crier "mesure ancienne" pendant les quelques secondes de rattrapage.
  const silentSec = lastSeen ? (now - Math.max(lastSeen.getTime(), linkSince)) / 1000 : null;
  const stale = brokerLive && !statusOffline && silentSec !== null && silentSec > STALE_SEC;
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
    sensorReconnecting,
    stale,
    staleSec,
    usingLocalTemp: !objectActive,
  };
}
