import { useEffect, useRef, useState } from 'react';
import { STALE_SEC } from '../config/fridge';
import { doorAlertMessage, tempAlertMessage } from '../utils/alerts';

// Hook : agrege l'etat d'alerte de la chaine du froid.
//
// Depuis le contrat MQTT, c'est l'OBJET qui calcule les alertes temperature
// et porte (avec sa temporisation) et les publie (topics retenus). L'app ne
// recalcule donc plus rien : elle ECOUTE ces alertes, tient un journal des
// transitions, et y ajoute deux cas qu'elle seule voit :
//   - "capteur muet"   : status == offline (LWT du broker)
//   - "mesure perimee"  : plus aucune mesure recue depuis STALE_SEC
export function useColdChainAlerts({ sensorStatus, tempAlert, doorAlert, lastSeen }) {
  const [alerts, setAlerts] = useState([]); // journal (plus recent en tete)
  const [now, setNow] = useState(Date.now()); // horloge pour la detection "perimee"

  const prevTempKey = useRef('init');
  const prevDoorKey = useRef('init');
  const prevSensor = useRef('inconnu');
  const prevStale = useRef(false);

  function pushAlert(level, message) {
    setAlerts((prev) =>
      [{ id: `${Date.now()}-${Math.random()}`, level, message, at: new Date() }, ...prev].slice(0, 50)
    );
  }

  // Horloge 1 s (uniquement pour "mesure perimee" et l'affichage relatif).
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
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
    if (sensorStatus === 'offline') pushAlert('danger', 'Capteur muet (statut offline)');
    else if (sensorStatus === 'online' && prev === 'offline') pushAlert('info', 'Capteur retabli (online)');
  }, [sensorStatus]);

  // --- Valeurs derivees ---
  const sensorOffline = sensorStatus === 'offline';
  const tempAlertActive = !!tempAlert?.active;
  const doorAlertActive = !!doorAlert?.active;
  const staleSec = lastSeen ? (now - lastSeen.getTime()) / 1000 : null;
  const stale = !sensorOffline && staleSec !== null && staleSec > STALE_SEC;
  const alertActive = tempAlertActive || doorAlertActive || sensorOffline;

  // Journalise l'entree en "mesure perimee".
  useEffect(() => {
    if (stale && !prevStale.current) pushAlert('danger', 'Mesure perimee (aucune donnee recente)');
    prevStale.current = stale;
  }, [stale]);

  return { alerts, alertActive, tempAlertActive, doorAlertActive, sensorOffline, stale, staleSec };
}
