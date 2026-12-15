import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, RADII } from '../theme/tokens';

// Ecran "journal des alertes".
export default function AlertsScreen({ alerts }) {
  const [filter, setFilter] = useState('all'); // 'all' | 'danger' | 'info'

  const dangerCount = useMemo(
    () => alerts.filter((a) => a.level === 'danger').length,
    [alerts]
  );

  const visibleAlerts = useMemo(() => {
    if (filter === 'all') return alerts;
    return alerts.filter((a) => a.level === filter);
  }, [alerts, filter]);

  return (
    <View style={styles.flex1}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Alertes</Text>
          <Text style={styles.subtitle}>Journal des incidents (session en cours)</Text>
        </View>
        <View
          style={[
            styles.counterBadge,
            dangerCount > 0 && {
              backgroundColor: COLORS.dangerSoft,
              borderColor: COLORS.dangerBorder,
            },
          ]}
        >
          <Text
            style={[
              styles.counterText,
              dangerCount > 0 && { color: COLORS.dangerText },
            ]}
          >
            {alerts.length}
          </Text>
        </View>
      </View>

      {alerts.length > 0 && (
        <View style={styles.filterBar}>
          {[
            { key: 'all', label: `Toutes (${alerts.length})` },
            { key: 'danger', label: `Critiques (${dangerCount})` },
            { key: 'info', label: `Infos (${alerts.length - dangerCount})` },
          ].map((f) => {
            const active = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                activeOpacity={0.8}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilter(f.key)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {alerts.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyGlowRing}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="shield-checkmark-outline" size={34} color={COLORS.success} />
            </View>
          </View>
          <Text style={styles.emptyTitle}>Chaîne du froid conforme</Text>
          <Text style={styles.empty}>
            Aucun incident ni dépassement thermique détecté sur cette session.
          </Text>
        </View>
      ) : visibleAlerts.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Aucun événement dans ce filtre</Text>
          <Text style={styles.empty}>Sélectionnez « Toutes » pour afficher le journal complet.</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        >
          {visibleAlerts.map((a) => {
            const isDanger = a.level === 'danger';
            const accentColor = isDanger ? COLORS.danger : COLORS.success;

            return (
              <View key={a.id} style={[styles.item, { borderLeftColor: accentColor }]}>
                <View style={[styles.iconBadge, { backgroundColor: `${accentColor}1F` }]}>
                  <Ionicons
                    name={isDanger ? 'warning-outline' : 'checkmark-circle-outline'}
                    size={19}
                    color={accentColor}
                  />
                </View>
                <View style={styles.flex1}>
                  <View style={styles.itemTop}>
                    <View
                      style={[
                        styles.severityPill,
                        { backgroundColor: isDanger ? COLORS.dangerSoft : COLORS.successSoft },
                      ]}
                    >
                      <Text style={[styles.severityText, { color: accentColor }]}>
                        {isDanger ? 'INCIDENT' : 'RÉTABLI'}
                      </Text>
                    </View>
                    <Text style={styles.time}>
                      {a.at.toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </Text>
                  </View>
                  <Text style={styles.message}>{a.message}</Text>
                  <Text style={styles.date}>{a.at.toLocaleDateString()}</Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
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
  counterBadge: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  counterText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  filterBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingVertical: 46,
    paddingHorizontal: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 8,
  },
  emptyGlowRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(16, 185, 129, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyIconWrap: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },
  empty: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  list: { paddingBottom: 112 },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.cardSm,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderLeftWidth: 4,
    gap: 12,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  severityPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  severityText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  message: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.text,
    lineHeight: 20,
  },
  time: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  date: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 4,
  },
});
