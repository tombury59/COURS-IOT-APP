import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII } from '../theme/tokens';

function normalizeText(v) {
  return String(v ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// Ligne "icone + libelle ....... badge valeur" avec couleur semantique automatique.
export function StatusRow({ label, value, icon, isLast = false }) {
  const strVal = normalizeText(value);
  // Mot entier (evite que "deconnecte" matche "connecte", etc.)
  const hasWord = (word) => new RegExp(`\\b${word}\\b`).test(strVal);
  const hasAny = (words) => words.some(hasWord);

  let badgeColor = COLORS.textSecondary;
  let badgeBg = 'rgba(148, 163, 184, 0.12)';

  // L'ordre compte : on teste d'abord les etats critiques.
  if (hasAny(['erreur', 'error', 'offline', 'deconnecte', 'ouverte', 'hors'])) {
    badgeColor = COLORS.danger;
    badgeBg = COLORS.dangerSoft;
  } else if (hasAny(['connecte', 'connected', 'online', 'fermee', 'objet'])) {
    badgeColor = COLORS.success;
    badgeBg = COLORS.successSoft;
  } else if (hasAny(['reconnexion', 'connexion', 'secours', 'cloud', 'enreg'])) {
    badgeColor = COLORS.primary;
    badgeBg = COLORS.primarySoft;
  }

  return (
    <View style={[styles.row, isLast && styles.rowLast]}>
      <View style={styles.labelWrap}>
        {icon && (
          <View style={styles.iconWrap}>
            <Ionicons name={icon} size={15} color={COLORS.textMuted} />
          </View>
        )}
        <Text style={styles.label}>{label}</Text>
      </View>
      <View style={[styles.pill, { backgroundColor: badgeBg }]}>
        <View style={[styles.dot, { backgroundColor: badgeColor }]} />
        <Text style={[styles.value, { color: badgeColor }]}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.08)',
  },
  rowLast: {
    borderBottomWidth: 0,
    paddingBottom: 4,
  },
  labelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  iconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  value: {
    fontSize: 12,
    fontWeight: '700',
  },
});
