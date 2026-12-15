import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, TOUCH_MIN } from '../theme/tokens';
import { Glass } from './Glass';

// Floating glass tab bar: the content scrolls underneath it.
// - tabs   : [{ key, label, icon, activeIcon, badge, badgeDanger }]
// - value  : active tab key
// - onChange(key)
export const TAB_BAR_SPACE = 104; // bottom padding screens need so content is not hidden

export function Tabs({ tabs, value, onChange }) {
  return (
    <View style={styles.dock} pointerEvents="box-none">
      <Glass style={styles.bar} interactive accessibilityRole="tablist">
        {tabs.map((t) => {
          const active = t.key === value;
          const color = active ? COLORS.accent : COLORS.inkSoft;
          const badgeText = t.badge > 99 ? '99+' : String(t.badge || '');
          return (
            <Pressable
              key={t.key}
              onPress={() => onChange(t.key)}
              style={[styles.tab, active && styles.tabActive]}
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
            </Pressable>
          );
        })}
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: Platform.OS === 'ios' ? 28 : 16,
  },
  bar: {
    flexDirection: 'row',
    borderRadius: 32,
    padding: 6,
  },
  tab: {
    flex: 1,
    minHeight: TOUCH_MIN + 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    gap: 2,
  },
  tabActive: { backgroundColor: 'rgba(11, 110, 153, 0.12)' },
  label: { fontSize: 12, fontWeight: '500' },
  labelActive: { fontWeight: '700' },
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
