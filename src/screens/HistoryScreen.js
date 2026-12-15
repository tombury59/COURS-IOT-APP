import { useMemo } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Banner } from '../components/Banner';
import { Card } from '../components/Card';
import { TAB_BAR_SPACE } from '../components/Tabs';
import TemperatureChart from '../components/TemperatureChart';
import { TEMP_MAX, TEMP_MIN } from '../config/fridge';
import { useRemoteHistory } from '../hooks/useRemoteHistory';
import { COLORS, RADII, SCREEN_PADDING, TOUCH_MIN, TYPE } from '../theme/tokens';
import { fmtDateTime, fmtTemp, spokenTemp } from '../utils/format';

// History: measurements stored by the server (traceability).
export default function HistoryScreen() {
  const { rows, loading, error, reload } = useRemoteHistory();

  // Rows come newest first; the chart wants oldest first.
  const points = useMemo(
    () => [...rows].reverse().map((r) => ({ value: r.temp, at: new Date(r.mesure_ts ?? r.recu_le) })),
    [rows]
  );

  const summary = useMemo(() => {
    const valid = rows.filter((r) => typeof r.temp === 'number');
    if (!valid.length) return null;
    const inRange = valid.filter((r) => r.temp >= TEMP_MIN && r.temp <= TEMP_MAX).length;
    return { count: valid.length, compliance: Math.round((inRange / valid.length) * 100), out: valid.length - inRange };
  }, [rows]);

  const complianceTone = !summary ? COLORS.ink : summary.compliance >= 95 ? COLORS.ok : summary.compliance >= 80 ? COLORS.warn : COLORS.danger;

  return (
    <ScrollView
      style={styles.flex1}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={COLORS.accent} />}
    >
      <View style={styles.header}>
        <View style={styles.flex1}>
          <Text style={styles.title} accessibilityRole="header">Historique</Text>
          <Text style={styles.subtitle}>Mesures enregistrées par le serveur</Text>
        </View>
        <Pressable
          onPress={reload}
          disabled={loading}
          accessibilityRole="button"
          accessibilityState={{ disabled: loading, busy: loading }}
          style={({ pressed }) => [styles.refresh, pressed && styles.pressed]}
        >
          {loading ? <ActivityIndicator color={COLORS.accent} /> : <Text style={styles.refreshText}>Actualiser</Text>}
        </Pressable>
      </View>

      {error && <Banner level="info">{`Historique indisponible : ${error}`}</Banner>}

      {summary && (
        <Card
          big
          accessible
          accessibilityLabel={`${summary.compliance} % des ${summary.count} dernières mesures dans la plage, ${summary.out} hors plage`}
        >
          <Text style={styles.summaryLabel}>Conformité</Text>
          <Text style={[styles.compliance, { color: complianceTone }]}>{`${summary.compliance} %`}</Text>
          <Text style={styles.summaryText}>
            {`des ${summary.count} dernières mesures dans la plage ${TEMP_MIN} à ${TEMP_MAX} °C, ${summary.out} hors plage.`}
          </Text>
        </Card>
      )}

      <Card>
        <TemperatureChart points={points} min={TEMP_MIN} max={TEMP_MAX} title="Tendance" height={160} />
      </Card>

      <Card title="Derniers relevés">
        {!error && !loading && rows.length === 0 && (
          <Text style={styles.empty}>Aucune mesure enregistrée pour le moment. Elles apparaissent dès que le frigo envoie ses relevés.</Text>
        )}
        {rows.slice(0, 30).map((r, i, arr) => {
          const isNum = typeof r.temp === 'number';
          const ok = isNum && r.temp >= TEMP_MIN && r.temp <= TEMP_MAX;
          const at = new Date(r.mesure_ts ?? r.recu_le);
          return (
            <View
              key={`${r.mesure_ts ?? r.recu_le}-${i}`}
              style={[styles.row, i === arr.length - 1 && styles.rowLast]}
              accessible
              accessibilityLabel={`${fmtDateTime(at)} : ${spokenTemp(r.temp)}, ${ok ? 'dans la plage' : 'hors plage'}`}
            >
              <View style={[styles.dot, { backgroundColor: ok ? COLORS.ok : COLORS.danger }]} />
              <Text style={styles.rowTime}>{fmtDateTime(at)}</Text>
              <Text style={[styles.rowTemp, !ok && { color: COLORS.danger }]}>{isNum ? `${fmtTemp(r.temp)} °C` : '–'}</Text>
            </View>
          );
        })}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  content: { ...SCREEN_PADDING, paddingBottom: TAB_BAR_SPACE },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  title: { ...TYPE.title, fontSize: 28, color: COLORS.ink },
  subtitle: { ...TYPE.caption, color: COLORS.inkSoft, marginTop: 2 },
  refresh: { minHeight: TOUCH_MIN, minWidth: 96, justifyContent: 'center', alignItems: 'center', borderRadius: RADII.pill, paddingHorizontal: 14, backgroundColor: COLORS.card },
  pressed: { backgroundColor: COLORS.accentSoft },
  refreshText: { ...TYPE.body, fontWeight: '600', color: COLORS.accent },
  summaryLabel: { ...TYPE.caption, color: COLORS.inkSoft },
  compliance: { fontSize: 48, fontWeight: '300', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  summaryText: { ...TYPE.body, color: COLORS.inkSoft },
  empty: { ...TYPE.body, color: COLORS.inkSoft, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TOUCH_MIN,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.line,
    gap: 10,
  },
  rowLast: { borderBottomWidth: 0 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rowTime: { ...TYPE.body, color: COLORS.inkSoft, flex: 1, fontVariant: ['tabular-nums'] },
  rowTemp: { ...TYPE.body, fontWeight: '600', color: COLORS.ink, fontVariant: ['tabular-nums'] },
});
