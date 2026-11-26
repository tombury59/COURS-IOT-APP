import { useCallback, useEffect, useState } from 'react';
import { fetchMesures, supabaseConfigured } from '../services/supabase';

// Hook : charge l'historique des mesures depuis Supabase (avec rafraichissement).
export function useRemoteHistory() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    if (!supabaseConfigured) {
      setError('Supabase non configure (.env)');
      return;
    }
    setLoading(true);
    try {
      const data = await fetchMesures({ limit: 300 });
      setRows(data);
      setError(null);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { rows, loading, error, reload };
}
