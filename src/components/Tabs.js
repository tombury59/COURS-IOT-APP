import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, TOUCH_MIN } from '../theme/tokens';

// Flat bottom tab bar.
// - tabs   : [{ key, label, icon, activeIcon, badge, badgeDanger }]
// - value  : active tab key
// - onChange(key)
export function Tabs({ tabs, value, onChange }) {
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {tabs.map((t) => {
        const active = t.key === value;
        const color = active ? COLORS.accent : COLORS.inkSoft;
        const badgeText = t.badge > 99 ? '99+' : String(t.badge || '');
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t.badge ? `${t.label}, ${t.badge} ${t.badgeDanger ? 'dont une alerte active' : 'événements'}` : t.label}
          >
            <View>
              <Ionicons name={active ? t.activeIcon || t.icon : t.icon} size={24} color={color} />
              {!!t.badge && (
                <View style={[styles.badge, t.badgeDanger && styles.badgeDanger]}>
                  <Text style={styles.badgeText}>{badgeText}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.label, { color }, active && styles.labelActive]} numberOfLines={1}>
              {t.label}
            </Text>
            <View style={[styles.indicator, active && { backgroundColor: COLORS.accent }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.lineStrong,
    backgroundColor: COLORS.card,
    paddingBottom: Platform.OS === 'ios' ? 22 : 6,
  },
  tab: {
    flex: 1,
    minHeight: TOUCH_MIN + 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 8,
    gap: 2,
  },
  label: { fontSize: 12, fontWeight: '500' },
  labelActive: { fontWeight: '700' },
  indicator: { marginTop: 4, width: 20, height: 2, borderRadius: 1, backgroundColor: 'transparent' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -12,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: COLORS.inkSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDanger: { backgroundColor: COLORS.danger },
  badgeText: { color: COLORS.onColor, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
