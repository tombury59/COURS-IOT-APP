import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import TemperatureChart from '../components/TemperatureChart';
import { TEMP_MAX, TEMP_MIN } from '../config/fridge';
import { useRemoteHistory } from '../hooks/useRemoteHistory';
import { COLORS, RADII } from '../theme/tokens';

// Ecran "Historique" : lit les mesures persistees dans Supabase (tracabilite).
export default function HistoryScreen() {
  const { rows, loading, error, reload } = useRemoteHistory();

  // Les lignes arrivent du plus recent au plus ancien -> on inverse pour la courbe.
  const points = useMemo(
    // Heure de mesure de l'objet ; a defaut (heure inconnue), heure d'arrivee en base.
    () => [...rows].reverse().map((r) => ({ value: r.temp, at: new Date(r.mesure_ts ?? r.recu_le) })),
    [rows]
  );

  const summary = useMemo(() => {
    const valid = rows.filter((r) => typeof r.temp === 'number');
    if (!valid.length) return null;
    const inRangeCount = valid.filter((r) => r.temp >= TEMP_MIN && r.temp <= TEMP_MAX).length;
    const avg = valid.reduce((acc, r) => acc + r.temp, 0) / valid.length;
    const compliancePct = Math.round((inRangeCount / valid.length) * 100);
    return { count: valid.length, avg, compliancePct };
  }, [rows]);

  return (
    <ScrollView
      style={styles.flex1}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={reload} tintColor={COLORS.primary} />
      }
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Historique</Text>
          <Text style={styles.subtitle}>Traçabilité cloud • Supabase</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.8}
          style={[styles.btn, loading && styles.btnDisabled]}
          onPress={reload}
          disabled={loading}
        >
          <Ionicons name="refresh" size={15} color={COLORS.primary} />
          <Text style={styles.btnText}>{loading ? 'Sync…' : 'Rafraîchir'}</Text>
        </TouchableOpacity>
      </View>

      {summary && (
        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>CONFORMITÉ</Text>
            <Text
              style={[
                styles.summaryValue,
                {
                  color:
                    summary.compliancePct >= 95
                      ? COLORS.success
                      : summary.compliancePct >= 80
                      ? COLORS.warning
                      : COLORS.danger,
                },
              ]}
            >
              {summary.compliancePct}%
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>MOYENNE</Text>
            <Text style={styles.summaryValue}>{summary.avg.toFixed(1)}°C</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>RELEVÉS</Text>
            <Text style={styles.summaryValue}>{summary.count}</Text>
          </View>
        </View>
      )}

      <TemperatureChart points={points} min={TEMP_MIN} max={TEMP_MAX} title="TENDANCE CLOUD" />

      <View style={styles.listHeader}>
        <Text style={styles.sectionLabel}>DERNIERS RELEVÉS</Text>
        <Text style={styles.count}>{rows.length} mesure(s)</Text>
      </View>

      {error && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle" size={16} color={COLORS.dangerText} />
          <Text style={styles.error}>{error}</Text>
        </View>
      )}

      {!error && !loading && rows.length === 0 && (
        <View style={styles.emptyBox}>
          <Ionicons name="cloud-offline-outline" size={24} color={COLORS.textMuted} />
          <Text style={styles.emptyText}>Aucune mesure archivée pour le moment.</Text>
        </View>
      )}

      {rows.slice(0, 30).map((r, i) => {
        const isNum = typeof r.temp === 'number';
        const inRange = isNum && r.temp >= TEMP_MIN && r.temp <= TEMP_MAX;
        const badgeColor = !isNum ? COLORS.textMuted : inRange ? COLORS.success : COLORS.danger;
        const dt = new Date(r.mesure_ts ?? r.recu_le);

        return (
          <View key={r.id ?? `${r.recu_le}-${i}`} style={styles.row}>
            <View style={styles.rowLeft}>
              <View style={[styles.dot, { backgroundColor: badgeColor }]} />
              <Text style={styles.rowTemp}>{isNum ? `${r.temp.toFixed(1)} °C` : '--'}</Text>
              {isNum && (
                <View
                  style={[
                    styles.statusTag,
                    { backgroundColor: inRange ? COLORS.successSoft : COLORS.dangerSoft },
                  ]}
                >
                  <Text style={[styles.statusTagText, { color: badgeColor }]}>
                    {inRange ? 'Conforme' : 'Hors plage'}
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.timeCol}>
              <Text style={styles.rowTime}>
                {dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </Text>
              <Text style={styles.rowDate}>{dt.toLocaleDateString()}</Text>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  content: { paddingBottom: 112 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: RADII.pill,
    paddingVertical: 8,
    paddingHorizontal: 14,
    gap: 6,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  btnText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 12.5,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.cardSm,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    marginTop: 2,
    paddingHorizontal: 2,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 1,
  },
  count: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    padding: 12,
    borderRadius: RADII.row,
    marginBottom: 12,
    gap: 8,
  },
  error: {
    flex: 1,
    color: COLORS.dangerText,
    fontSize: 12.5,
    fontWeight: '600',
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.cardSm,
    paddingVertical: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.row,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  rowTemp: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
    minWidth: 64,
  },
  statusTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  statusTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  timeCol: {
    alignItems: 'flex-end',
  },
  rowTime: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  rowDate: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
});
