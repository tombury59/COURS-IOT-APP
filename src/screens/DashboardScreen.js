import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Backdrop } from '../components/Backdrop';
import { Banner } from '../components/Banner';
import { Card } from '../components/Card';
import { FridgeIllustration } from '../components/FridgeIllustration';
import { Glass } from '../components/Glass';
import { TAB_BAR_SPACE } from '../components/Tabs';
import { Logo } from '../components/Logo';
import TemperatureChart from '../components/TemperatureChart';
import { TemperatureScale } from '../components/TemperatureScale';
import { STALE_SEC, TEMP_MAX, TEMP_MIN } from '../config/fridge';
import { COLORS, RADII, SCREEN_PADDING, SHADOW, TOUCH_MIN, TYPE } from '../theme/tokens';
import { fmtDateTime, fmtTemp, fmtTime, spokenTemp } from '../utils/format';
import { brokerLabel as toBrokerLabel } from '../utils/labels';
import { fmtDuration } from '../utils/time';


const TONES = {
  ok: { fg: COLORS.ok, bg: COLORS.okSoft },
  warn: { fg: COLORS.warn, bg: COLORS.warnSoft },
  danger: { fg: COLORS.danger, bg: COLORS.dangerSoft },
  neutral: { fg: COLORS.inkSoft, bg: '#EEF1F4' },
};

// Small square card: icon, label, value.
function Tile({ icon, label, value, tone = 'neutral' }) {
  const t = TONES[tone];
  return (
    <Glass style={styles.tile} accessible accessibilityLabel={`${label} : ${value}`}>
      <View style={[styles.tileIcon, { backgroundColor: t.bg }]}>
        <MaterialCommunityIcons name={icon} size={22} color={t.fg} />
      </View>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={[styles.tileValue, tone !== 'neutral' && { color: t.fg }]}>{value}</Text>
    </Glass>
  );
}

// Dashboard: presentation only, all state comes from props.
export default function DashboardScreen({ mqtt, alerts }) {
  const { brokerStatus, temp, hum, measureTs, lastSeen, door, errorMsg, history } = mqtt;
  const { alertActive, tempAlertActive, doorAlertActive, doorAlertLabel, sensorOffline, stale, staleSec } = alerts;

  const hasTemp = typeof temp === 'number';
  const inRange = hasTemp && temp >= TEMP_MIN && temp <= TEMP_MAX;
  const isBrokerLive = brokerStatus === 'connecte';
  const brokerLabel = toBrokerLabel(brokerStatus);

  // ---- Main status: one sentence + one tone ----
  let status;
  if (!hasTemp) status = { text: 'En attente de mesure', tone: 'neutral', icon: 'hourglass-outline' };
  else if (tempAlertActive) status = { text: temp > TEMP_MAX ? 'Trop chaud' : 'Trop froid', tone: 'danger', icon: 'warning' };
  else if (!inRange) status = { text: 'Hors plage', tone: 'warn', icon: 'alert-circle' };
  else if (stale) status = { text: 'Mesure ancienne', tone: 'warn', icon: 'time' };
  else status = { text: 'Dans la plage', tone: 'ok', icon: 'checkmark-circle' };
  const tone = TONES[status.tone];

  // ---- Offline mode: last known state from the phone cache ----
  const { dataSource, cachedAt } = mqtt;
  const showingCache = hasTemp && dataSource === 'cache';
  const knownAt = showingCache ? cachedAt : measureTs || lastSeen;
  const offlineText = !isBrokerLive
    ? `Hors ligne. Dernier état connu : ${fmtDateTime(knownAt)}.`
    : `Dernier état connu : ${fmtDateTime(knownAt)}. Mesure en direct imminente.`;

  // ---- Alarm acknowledgement (device alarms only, see useFridgeMqtt) ----
  const { cmdState, ackAlarm, tempAlert, doorAlert } = mqtt;
  const objTempAlarm = !!tempAlert?.active;
  const objDoorAlarm = !!doorAlert?.active;
  const deviceAlarm = objTempAlarm || objDoorAlarm;
  const buzzerMuted =
    deviceAlarm && (!objTempAlarm || tempAlert.muted === true) && (!objDoorAlarm || doorAlert.muted === true);
  const ackBusy = cmdState === 'envoi' || cmdState === 'envoyee';
  const ackDisabled = !isBrokerLive || ackBusy;
  const ackLabel = !isBrokerLive
    ? 'Connexion requise pour couper l’alarme'
    : cmdState === 'envoi'
    ? 'Envoi au frigo…'
    : cmdState === 'envoyee'
    ? 'En attente du frigo…'
    : 'Couper l’alarme sonore';

  const measuredAt = measureTs ? `Mesurée à ${fmtTime(measureTs, true)}` : lastSeen ? 'Heure de mesure inconnue' : 'Aucune mesure reçue';
  const heroLabel = hasTemp
    ? `${status.text}. Température ${spokenTemp(temp)}, plage autorisée de ${TEMP_MIN} à ${TEMP_MAX} degrés. ${measuredAt}.`
    : status.text;

  return (
    <View style={styles.flex1}>
    <Backdrop tone={status.tone} />
    <ScrollView style={styles.flex1} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <Logo size={40} />
        <Text style={[styles.title, styles.flex1]} accessibilityRole="header">GardeFroid</Text>
        <Glass style={styles.conn} accessible accessibilityLabel={`Connexion : ${brokerLabel}`}>
          <View style={[styles.connDot, { backgroundColor: isBrokerLive ? COLORS.ok : COLORS.inkFaint }]} />
          <Text style={[styles.connText, { color: isBrokerLive ? COLORS.ok : COLORS.inkSoft }]}>{brokerLabel}</Text>
        </Glass>
      </View>

      {/* Messages */}
      {hasTemp && (!isBrokerLive || showingCache) && <Banner level="watch">{offlineText}</Banner>}
      {sensorOffline && <Banner level="danger">Le frigo ne répond plus. Vérifiez son alimentation et son Wi-Fi.</Banner>}
      {doorAlertActive && <Banner level="danger">{`${doorAlertLabel}. Refermez la porte.`}</Banner>}
      {!alertActive && stale && <Banner level="watch">{`Aucune mesure depuis ${fmtDuration(staleSec)} (seuil ${STALE_SEC} s).`}</Banner>}
      {errorMsg && <Banner level="info">{errorMsg}</Banner>}

      {/* Main card: status, reading, gauge */}
      <View style={styles.hero} accessible accessibilityLabel={heroLabel}>
        <View style={styles.heroTop}>
          <View style={styles.flex1}>
            <Glass style={styles.chip}>
              <Ionicons name={status.icon} size={18} color={tone.fg} />
              <Text style={[styles.chipText, { color: tone.fg }]}>{status.text}</Text>
            </Glass>
            <View style={styles.readingRow}>
              <Text style={styles.reading} numberOfLines={1} adjustsFontSizeToFit>
                {hasTemp ? fmtTemp(temp) : '–'}
              </Text>
              <Text style={styles.unit}>°C</Text>
            </View>
            <Text style={styles.measuredAt}>{measuredAt}</Text>
          </View>
          <FridgeIllustration width={92} temp={temp} tone={tone.fg} doorOpen={door.open === true} />
        </View>
        <TemperatureScale value={temp} min={TEMP_MIN} max={TEMP_MAX} tone={tone.fg} />
      </View>

      {/* Alarm acknowledgement */}
      {deviceAlarm &&
        (buzzerMuted ? (
          <Card glass style={styles.mutedCard} accessible accessibilityLiveRegion="polite">
            <View style={styles.mutedRow}>
              <Ionicons name="volume-mute" size={20} color={COLORS.inkSoft} />
              <Text style={styles.mutedText}>Alarme sonore coupée. L’alerte reste active jusqu’au retour à la normale.</Text>
            </View>
          </Card>
        ) : (
          <Pressable
            onPress={ackAlarm}
            disabled={ackDisabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: ackDisabled, busy: ackBusy }}
            accessibilityHint="Coupe le buzzer du frigo. L’alerte reste affichée."
            style={({ pressed }) => [styles.ack, ackDisabled && styles.ackDisabled, pressed && styles.pressed]}
          >
            {ackBusy ? (
              <ActivityIndicator color={COLORS.onColor} />
            ) : (
              <Ionicons name="volume-mute" size={20} color={ackDisabled ? COLORS.inkSoft : COLORS.onColor} />
            )}
            <Text style={[styles.ackText, ackDisabled && { color: COLORS.inkSoft }]}>{ackLabel}</Text>
          </Pressable>
        ))}

      {/* Door + humidity */}
      <View style={styles.tiles}>
        <Tile
          icon={door.open ? 'door-open' : 'door-closed'}
          label="Porte"
          value={door.open === null ? 'Inconnue' : door.open ? 'Ouverte' : 'Fermée'}
          tone={door.open ? 'danger' : door.open === false ? 'ok' : 'neutral'}
        />
        <Tile icon="water-percent" label="Humidité" value={typeof hum === 'number' ? `${Math.round(hum)} %` : '–'} />
      </View>

      {/* Live curve */}
      <Card glass>
        <TemperatureChart points={history} min={TEMP_MIN} max={TEMP_MAX} title="Dernière heure" height={160} />
      </Card>

    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  content: { ...SCREEN_PADDING, paddingBottom: TAB_BAR_SPACE },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  title: { ...TYPE.title, fontSize: 28, color: COLORS.ink },
  conn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADII.pill },
  connDot: { width: 8, height: 8, borderRadius: 4 },
  connText: { ...TYPE.caption, fontWeight: '600' },

  hero: { paddingTop: 8, paddingBottom: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADII.pill },
  chipText: { fontSize: 15, fontWeight: '700' },
  readingRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 10 },
  reading: { fontSize: 96, fontWeight: '200', letterSpacing: -4, color: COLORS.ink, fontVariant: ['tabular-nums'], lineHeight: 104 },
  unit: { fontSize: 28, fontWeight: '300', color: COLORS.inkSoft, marginTop: 18, marginLeft: 4 },
  measuredAt: { ...TYPE.caption, color: COLORS.inkSoft, fontVariant: ['tabular-nums'] },

  ack: {
    minHeight: TOUCH_MIN + 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.danger,
    borderRadius: RADII.lg,
    paddingHorizontal: 16,
    marginBottom: 12,
    ...SHADOW,
  },
  ackDisabled: { backgroundColor: COLORS.card },
  pressed: { opacity: 0.85 },
  ackText: { ...TYPE.body, fontWeight: '700', color: COLORS.onColor },
  mutedCard: { paddingVertical: 14 },
  mutedRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  mutedText: { ...TYPE.body, color: COLORS.inkSoft, flex: 1 },

  tiles: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  tile: { flex: 1, borderRadius: 24, padding: 16 },
  tileIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  tileLabel: { ...TYPE.caption, color: COLORS.inkSoft },
  tileValue: { fontSize: 22, fontWeight: '600', color: COLORS.ink, marginTop: 2, fontVariant: ['tabular-nums'] },

});
