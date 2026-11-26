import { useEffect, useRef, useState } from 'react';
import { SYNC_THROTTLE_SEC } from '../config/fridge';
import { insertMesure, supabaseConfigured } from '../services/supabase';

// Hook : enregistre les mesures dans Supabase, de facon throttlee.
// Declenche a chaque nouvelle mesure (via lastSeen), mais au plus une fois
// toutes les SYNC_THROTTLE_SEC secondes.
export function useMeasureSync({ temp, hum, measureTs, lastSeen }) {
  const [savedCount, setSavedCount] = useState(0);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [error, setError] = useState(null);

  const lastInsertRef = useRef(0);
  // Dernieres valeurs, lues au moment de l'insertion (evite les closures obsoletes).
  const latest = useRef({ temp, hum, measureTs });
  latest.current = { temp, hum, measureTs };

  useEffect(() => {
    if (!supabaseConfigured || !lastSeen) return;
    const now = Date.now();
    if (now - lastInsertRef.current < SYNC_THROTTLE_SEC * 1000) return; // throttle
    const { temp: t, hum: h, measureTs: ts } = latest.current;
    if (t === null || t === undefined) return;
    lastInsertRef.current = now;
    insertMesure({ temp: t, hum: h, mesureTs: ts })
      .then(() => {
        setSavedCount((c) => c + 1);
        setLastSavedAt(new Date());
        setError(null);
      })
      .catch((e) => setError(e.message || String(e)));
  }, [lastSeen]);

  return { savedCount, lastSavedAt, error, enabled: supabaseConfigured };
}
