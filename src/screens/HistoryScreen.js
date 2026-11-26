import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import TemperatureChart from '../components/TemperatureChart';
import { TEMP_MAX, TEMP_MIN } from '../config/fridge';
import { useRemoteHistory } from '../hooks/useRemoteHistory';

// Ecran "Historique" : lit les mesures persistees dans Supabase (tracabilite).
export default function HistoryScreen() {
  const { rows, loading, error, reload } = useRemoteHistory();

  // Les lignes arrivent du plus recent au plus ancien -> on inverse pour la courbe.
  const points = useMemo(
    () => [...rows].reverse().map((r) => ({ value: r.temp, at: new Date(r.recu_le) })),
    [rows]
  );

  return (
    <ScrollView style={styles.flex1} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Historique</Text>
      <Text style={styles.subtitle}>Mesures enregistrees (Supabase)</Text>

      <TemperatureChart points={points} min={TEMP_MIN} max={TEMP_MAX} />

      <TouchableOpacity style={styles.btn} onPress={reload} disabled={loading}>
        <Text style={styles.btnText}>{loading ? 'Chargement...' : 'Rafraichir'}</Text>
      </TouchableOpacity>

      <Text style={styles.count}>{rows.length} mesure(s) chargee(s)</Text>
      {error && <Text style={styles.error}>{error}</Text>}

      {rows.slice(0, 30).map((r, i) => (
        <View key={i} style={styles.row}>
          <Text style={styles.rowTemp}>{typeof r.temp === 'number' ? `${r.temp.toFixed(1)} C` : '--'}</Text>
          <Text style={styles.rowTime}>{new Date(r.recu_le).toLocaleString()}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  content: { paddingBottom: 24 },
  title: { fontSize: 26, fontWeight: '800', color: '#1a1a1a' },
  subtitle: { fontSize: 14, color: '#666', marginBottom: 20 },
  btn: { backgroundColor: '#1f6feb', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 12 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  count: { fontSize: 13, color: '#666', marginBottom: 8 },
  error: { color: '#ffd', backgroundColor: '#8e1b1b', padding: 8, borderRadius: 8, marginBottom: 10, fontSize: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 6 },
  rowTemp: { fontSize: 15, fontWeight: '700', color: '#1a1a1a' },
  rowTime: { fontSize: 12, color: '#888' },
});
