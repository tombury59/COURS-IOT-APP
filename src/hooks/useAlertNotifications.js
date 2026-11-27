import { useEffect, useRef } from 'react';
import { ensureNotificationPermission, notify } from '../services/notifications';

// Hook : envoie une notification systeme quand une NOUVELLE alerte "danger"
// apparait dans le journal. Fonctionne meme app en arriere-plan.
//
// On ignore les alertes deja presentes au demarrage (topics retenus) grace a
// une fenetre de grace apres le montage, pour ne pas spammer a l'ouverture.
export function useAlertNotifications(alerts) {
  const granted = useRef(false);
  const lastId = useRef(null);
  const mountAt = useRef(Date.now());

  useEffect(() => {
    ensureNotificationPermission().then((g) => {
      granted.current = g;
    });
  }, []);

  useEffect(() => {
    const latest = alerts[0];
    if (!latest || latest.id === lastId.current) return;
    lastId.current = latest.id;

    const isFresh = latest.at.getTime() > mountAt.current + 1500; // pas l'historique de demarrage
    // On ne notifie pas les alertes "silencieuses" (ex: mesure perimee).
    if (latest.level === 'danger' && !latest.silent && granted.current && isFresh) {
      notify('Frigo Pharmacie', latest.message);
    }
  }, [alerts]);
}
