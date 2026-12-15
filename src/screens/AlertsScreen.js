import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { TAB_BAR_SPACE } from '../components/Tabs';
import { COLORS, RADII, SCREEN_PADDING, SHADOW, TOUCH_MIN, TYPE } from '../theme/tokens';
import { fmtTime } from '../utils/format';

const FILTERS = [
  { key: 'all', label: 'Tout' },
  { key: 'danger', label: 'Incidents' },
  { key: 'info', label: 'Rétablis' },
];

// Alert log for the current session.
export default function AlertsScreen({ alerts }) {
  const [filter, setFilter] = useState('all');
  const visible = useMemo(() => (filter === 'all' ? alerts : alerts.filter((a) => a.level === filter)), [alerts, filter]);
  const count = (key) => (key === 'all' ? alerts.length : alerts.filter((a) => a.level === key).length);

  return (
    <View style={[styles.flex1, SCREEN_PADDING]}>
      <Text style={styles.title} accessibilityRole="header">Alertes</Text>
      <Text style={styles.subtitle}>Depuis l’ouverture de l’application</Text>

      {alerts.length > 0 && (
        <View style={styles.filters} accessibilityRole="tablist">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${f.label}, ${count(f.key)}`}
                style={[styles.filter, active && styles.filterActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {`${f.label} ${count(f.key)}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {alerts.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="checkmark-circle-outline" size={32} color={COLORS.ok} />
          <Text style={styles.emptyTitle}>Aucun incident</Text>
          <Text style={styles.emptyText}>Les dépassements de température, porte ouverte et pertes de connexion s’afficheront ici.</Text>
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(a) => a.id}
          style={styles.listCard}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.emptyText}>Rien dans ce filtre.</Text>}
          renderItem={({ item: a }) => {
            const danger = a.level === 'danger';
            const color = danger ? COLORS.danger : COLORS.ok;
            return (
              <View
                style={styles.item}
                accessible
                accessibilityLabel={`${danger ? 'Incident' : 'Retour à la normale'} à ${fmtTime(a.at, true)} : ${a.message}`}
              >
                <Ionicons name={danger ? 'warning-outline' : 'checkmark-circle-outline'} size={20} color={color} style={styles.itemIcon} />
                <View style={styles.flex1}>
                  <Text style={styles.message}>{a.message}</Text>
                  <Text style={styles.time}>{fmtTime(a.at, true)}</Text>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  title: { ...TYPE.title, fontSize: 28, color: COLORS.ink },
  subtitle: { ...TYPE.caption, color: COLORS.inkSoft, marginTop: 2, marginBottom: 16 },
  // segmented control
  filters: { flexDirection: 'row', backgroundColor: '#E4E9EF', borderRadius: RADII.md, padding: 3, marginBottom: 12 },
  filter: { flex: 1, minHeight: 40, justifyContent: 'center', alignItems: 'center', borderRadius: RADII.sm, paddingHorizontal: 6 },
  filterActive: { backgroundColor: COLORS.card, ...SHADOW },
  filterText: { ...TYPE.caption, fontWeight: '600', color: COLORS.inkSoft, textAlign: 'center' },
  filterTextActive: { color: COLORS.ink },
  listCard: { flexGrow: 0, flexShrink: 1, backgroundColor: COLORS.card, borderRadius: RADII.lg, ...SHADOW, marginBottom: TAB_BAR_SPACE },
  list: { paddingHorizontal: 16 },
  item: {
    flexDirection: 'row',
    gap: 12,
    minHeight: TOUCH_MIN,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.line,
  },
  itemIcon: { marginTop: 1 },
  message: { ...TYPE.body, color: COLORS.ink },
  time: { ...TYPE.caption, color: COLORS.inkSoft, marginTop: 2, fontVariant: ['tabular-nums'] },
  empty: { alignItems: 'center', backgroundColor: COLORS.card, borderRadius: RADII.lg, paddingVertical: 40, paddingHorizontal: 24, gap: 8, ...SHADOW },
  emptyTitle: { ...TYPE.section, color: COLORS.ink },
  emptyText: { ...TYPE.body, color: COLORS.inkSoft, textAlign: 'center', paddingVertical: 12 },
});
