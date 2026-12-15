import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, RADII } from '../theme/tokens';

// Barre de navigation flottante en bas d'ecran.
// - tabs   : [{ key, label, icon, activeIcon, badge, badgeDanger }]
// - value  : cle de l'onglet actif
// - onChange(key)
export function Tabs({ tabs, value, onChange }) {
  return (
    <View style={styles.dockWrap} pointerEvents="box-none">
      <View style={styles.dock}>
        {tabs.map((t) => {
          const active = t.key === value;
          const iconName = active ? t.activeIcon || t.icon : t.icon;
          const activeTint = t.badgeDanger ? COLORS.danger : COLORS.primary;

          return (
            <TouchableOpacity
              key={t.key}
              activeOpacity={0.78}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => onChange(t.key)}
            >
              <View style={styles.iconWrap}>
                {iconName && (
                  <Ionicons
                    name={iconName}
                    size={20}
                    color={active ? activeTint : COLORS.textMuted}
                  />
                )}
                {!!t.badge && (
                  <View style={[styles.badge, t.badgeDanger && styles.badgeDanger]}>
                    <Text style={styles.badgeText}>{t.badge > 99 ? '99+' : t.badge}</Text>
                  </View>
                )}
              </View>
              <Text
                numberOfLines={1}
                style={[styles.tabText, active && { color: COLORS.text, fontWeight: '700' }]}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dockWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: Platform.OS === 'ios' ? 24 : 16,
    alignItems: 'center',
  },
  dock: {
    flexDirection: 'row',
    width: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.96)',
    borderRadius: 24,
    padding: 6,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 14,
  },
  tab: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabActive: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -13,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  badgeDanger: {
    backgroundColor: COLORS.danger,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  tabText: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
