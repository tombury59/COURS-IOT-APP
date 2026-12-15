import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Banner } from '../components/Banner';
import { LatencyCard } from '../components/LatencyCard';
import { StatusRow } from '../components/StatusRow';
import TemperatureChart from '../components/TemperatureChart';
import { STALE_SEC, TEMP_MAX, TEMP_MIN, TOPIC_WILDCARD, USE_CLOUD } from '../config/fridge';
import { COLORS, RADII } from '../theme/tokens';
import { fmtDuration } from '../utils/time';

// Ecran "tableau de bord" : purement presentatif, il recoit l'etat en props.
export default function DashboardScreen({ mqtt, alerts, sync }) {
  const { brokerStatus, sensorStatus, temp, hum, measureTs, lastSeen, door, errorMsg, history } = mqtt;
  const {
    alertActive,
    tempAlertActive,
    tempAlertLabel,
    doorAlertActive,
    doorAlertLabel,
    sensorOffline,
    stale,
    staleSec,
    usingLocalTemp,
  } = alerts;

  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.35, duration: 950, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 950, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  const hasTemp = temp !== null && temp !== undefined;
  const inRange = hasTemp && temp >= TEMP_MIN && temp <= TEMP_MAX;

  const statusColor = !hasTemp
    ? COLORS.textMuted
    : alertActive || !inRange
    ? COLORS.danger
    : stale
    ? COLORS.warning
    : COLORS.success;

  const statusLabel = !hasTemp
    ? 'EN ATTENTE'
    : alertActive || !inRange
    ? 'ALERTE'
    : stale
    ? 'PÉRIMÉ'
    : 'CONFORME';

  const statusHelper = !hasTemp
    ? 'Réception de la première mesure…'
    : alertActive || !inRange
    ? 'Intervention requise sur la chaîne du froid'
    : stale
    ? 'Données potentiellement obsolètes'
    : `Maintenue dans la plage ${TEMP_MIN}–${TEMP_MAX}°C`;

  // Jauge de precision avec zone cible mise en avant (plage etendue)
  const gaugeMin = TEMP_MIN - 3;
  const gaugeMax = TEMP_MAX + 4;
  const gaugeSpan = gaugeMax - gaugeMin;
  const safeLeftPct = ((TEMP_MIN - gaugeMin) / gaugeSpan) * 100;
  const safeWidthPct = ((TEMP_MAX - TEMP_MIN) / gaugeSpan) * 100;
  const clampedTemp = hasTemp ? Math.max(gaugeMin, Math.min(gaugeMax, temp)) : gaugeMin;
  const markerPct = hasTemp ? ((clampedTemp - gaugeMin) / gaugeSpan) * 100 : 0;

  const histoLabel = !sync?.enabled
    ? 'non configuré'
    : sync.error
    ? 'erreur'
    : `${sync.savedCount} enreg.`;

  const mesureLabel = measureTs
    ? measureTs.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : lastSeen
    ? 'heure capteur inconnue'
    : 'aucune mesure';

  const doorLabel = door.open === null ? '--' : door.open ? 'Ouverte' : 'Fermée';
  const doorSubLabel =
    door.open === null ? 'État inconnu' : door.open ? 'Accès en cours' : 'Hermétique';

  const isBrokerLive = brokerStatus === 'connecte';

  // Mode hors ligne : on affiche le dernier etat connu, en le signalant clairement.
  const { dataSource, cachedAt } = mqtt;
  const showingCache = hasTemp && dataSource === 'cache';
  const offlineBanner = hasTemp && (!isBrokerLive || showingCache);
  const knownAt = showingCache ? cachedAt : measureTs || lastSeen;
  const knownAtLabel = knownAt
    ? knownAt.toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : 'heure inconnue';
  const offlineText = !isBrokerLive
    ? `Hors ligne : dernier état connu du ${knownAtLabel}`
    : `Dernier état connu du ${knownAtLabel}, en attente d'une mesure en direct…`;

  // Bouton "Couper l'alarme" : visible seulement pendant une alarme calculee par l'OBJET
  // (pas le filet local de l'app : la carte, elle, ne sonnerait pas).
  // "Acquittee" = chaque alarme active de l'objet porte muted:true (message retenu).
  const { cmdState, ackAlarm, tempAlert, doorAlert } = mqtt;
  const objTempAlarm = !!tempAlert?.active;
  const objDoorAlarm = !!doorAlert?.active;
  const deviceAlarm = objTempAlarm || objDoorAlarm;
  const buzzerMuted =
    deviceAlarm && (!objTempAlarm || tempAlert.muted === true) && (!objDoorAlarm || doorAlert.muted === true);
  const ackBusy = cmdState === 'envoi' || cmdState === 'envoyee';
  const ackDisabled = !isBrokerLive || ackBusy;
  const ackLabel = !isBrokerLive
    ? 'Broker déconnecté'
    : cmdState === 'envoi'
    ? 'Envoi…'
    : cmdState === 'envoyee'
    ? 'En attente du frigo…'
    : "Couper l'alarme sonore";

  return (
    <ScrollView
      style={styles.flex1}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* En-tete */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Ionicons name="snow-outline" size={20} color={COLORS.primary} />
          </View>
          <View>
            <Text style={styles.title}>Frigo Pharmacie</Text>
            <Text style={styles.subtitle}>
              Chaîne du froid • {TEMP_MIN}°C à {TEMP_MAX}°C
            </Text>
          </View>
        </View>
        <View
          style={[
            styles.cloudBadge,
            !isBrokerLive && {
              backgroundColor: 'rgba(148, 163, 184, 0.1)',
              borderColor: COLORS.border,
            },
          ]}
        >
          <View
            style={[
              styles.cloudDot,
              { backgroundColor: isBrokerLive ? COLORS.success : COLORS.textMuted },
            ]}
          />
          <Text
            style={[
              styles.cloudText,
              !isBrokerLive && { color: COLORS.textSecondary },
            ]}
          >
            {USE_CLOUD ? 'EMQX' : 'Public'}
          </Text>
        </View>
      </View>

      {/* Mode hors ligne : donnees issues du cache du telephone */}
      {offlineBanner && <Banner level="watch">{offlineText}</Banner>}

      {/* Bannieres d'alertes actives */}
      {sensorOffline && <Banner level="danger">ALERTE : capteur muet (statut offline)</Banner>}
      {tempAlertActive && <Banner level="danger">{`ALERTE : ${tempAlertLabel}`}</Banner>}
      {doorAlertActive && <Banner level="danger">{`ALERTE : ${doorAlertLabel}`}</Banner>}

      {/* Commande : acquitter l'alarme (coupe le buzzer, l'alerte reste affichee) */}
      {deviceAlarm &&
        (buzzerMuted ? (
          <View style={styles.ackDone}>
            <Ionicons name="volume-mute" size={16} color={COLORS.textSecondary} />
            <Text style={styles.ackDoneText}>
              Alarme sonore coupée sur le frigo. L'alerte reste active jusqu'au retour à la normale.
            </Text>
          </View>
        ) : (
          <Pressable
            onPress={ackAlarm}
            disabled={ackDisabled}
            accessibilityRole="button"
            accessibilityLabel="Couper l'alarme sonore du frigo"
            style={({ pressed }) => [
              styles.ackButton,
              ackDisabled && styles.ackButtonDisabled,
              pressed && !ackDisabled && styles.ackButtonPressed,
            ]}
          >
            {ackBusy ? (
              <ActivityIndicator size="small" color={COLORS.text} />
            ) : (
              <Ionicons name="volume-mute-outline" size={18} color={COLORS.text} />
            )}
            <Text style={styles.ackButtonText}>{ackLabel}</Text>
          </Pressable>
        ))}
      {!alertActive && stale && (
        <Banner level="watch">
          {`Mesure périmée : aucune donnée depuis ${fmtDuration(staleSec)} (seuil ${STALE_SEC}s)`}
        </Banner>
      )}

      {/* Carte Principale (Hero KPI) */}
      <View
        style={[
          styles.heroCard,
          {
            borderColor: alertActive
              ? COLORS.dangerBorder
              : stale
              ? COLORS.warningBorder
              : COLORS.border,
          },
        ]}
      >
        <View style={styles.heroTop}>
          <View style={styles.heroLabelRow}>
            <Ionicons name="thermometer-outline" size={14} color={COLORS.primary} />
            <Text style={styles.sectionLabel}>TEMPÉRATURE SONDE</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: `${statusColor}1F` }]}>
            <Animated.View
              style={[
                styles.statusDot,
                { backgroundColor: statusColor, opacity: hasTemp ? pulseAnim : 1 },
              ]}
            />
            <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
          </View>
        </View>

        <View style={styles.tempRow}>
          <Text style={styles.tempValue}>{hasTemp ? temp.toFixed(1) : '--.-'}</Text>
          <Text style={styles.tempUnit}>°C</Text>
        </View>
        <Text style={styles.statusHelper}>{statusHelper}</Text>

        {/* Jauge visuelle avec plage cible mise en evidence */}
        <View style={styles.gaugeWrap}>
          <View style={styles.gaugeTrackOuter}>
            <View style={styles.gaugeTrack}>
              <View
                style={[
                  styles.gaugeSafeZone,
                  { left: `${safeLeftPct}%`, width: `${safeWidthPct}%` },
                ]}
              />
            </View>
            {hasTemp && (
              <View
                style={[
                  styles.gaugeThumb,
                  {
                    left: `${markerPct}%`,
                    borderColor: statusColor,
                    shadowColor: statusColor,
                  },
                ]}
              />
            )}
          </View>

          <View style={styles.gaugeFooter}>
            <View style={styles.boundChip}>
              <Text style={styles.gaugeBound}>Min {TEMP_MIN}°C</Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="radio-outline" size={12} color={COLORS.textMuted} />
              <Text style={styles.meta}>{mesureLabel}</Text>
            </View>
            <View style={styles.boundChip}>
              <Text style={styles.gaugeBound}>Max {TEMP_MAX}°C</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Grille 2 colonnes : Humidite & Porte */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <View style={[styles.kpiIconBox, { backgroundColor: COLORS.primarySoft }]}>
              <Ionicons name="water-outline" size={18} color={COLORS.primary} />
            </View>
            <Text style={styles.kpiLabel}>HUMIDITÉ</Text>
          </View>
          <Text style={styles.kpiValue}>{hum !== null ? `${hum.toFixed(0)} %` : '--'}</Text>
          <Text style={styles.kpiSub}>Hygrométrie interne</Text>
        </View>

        <View
          style={[
            styles.kpiCard,
            door.open && {
              borderColor: COLORS.dangerBorder,
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
            },
          ]}
        >
          <View style={styles.kpiTop}>
            <View
              style={[
                styles.kpiIconBox,
                { backgroundColor: door.open ? COLORS.dangerSoft : COLORS.successSoft },
              ]}
            >
              <Ionicons
                name={door.open ? 'lock-open-outline' : 'lock-closed-outline'}
                size={18}
                color={door.open ? COLORS.danger : COLORS.success}
              />
            </View>
            <Text style={styles.kpiLabel}>PORTE</Text>
          </View>
          <Text style={[styles.kpiValue, door.open && { color: COLORS.dangerText }]}>
            {doorLabel}
          </Text>
          <Text style={[styles.kpiSub, door.open && { color: COLORS.dangerText }]}>
            {doorSubLabel}
          </Text>
        </View>
      </View>

      {/* Courbe de temperature en direct */}
      <TemperatureChart points={history} min={TEMP_MIN} max={TEMP_MAX} />

      {/* Bloc Diagnostic & Systeme */}
      <View style={styles.diagCard}>
        <View style={styles.diagHeader}>
          <Ionicons name="hardware-chip-outline" size={14} color={COLORS.primary} />
          <Text style={styles.sectionLabel}>TÉLÉMÉTRIE & SYSTÈME</Text>
        </View>
        <StatusRow icon="git-network-outline" label="Broker MQTT" value={brokerStatus} />
        <StatusRow icon="pulse-outline" label="État capteur" value={sensorStatus} />
        <StatusRow icon="lock-closed-outline" label="Porte" value={doorLabel.toLowerCase()} />
        <StatusRow
          icon="cloud-outline"
          label="Mode"
          value={USE_CLOUD ? 'EMQX Cloud' : 'broker public'}
        />
        <StatusRow
          icon="shield-checkmark-outline"
          label="Alerte temp."
          value={usingLocalTemp ? 'locale (secours)' : 'objet'}
        />
        <StatusRow icon="sync-outline" label="Synchronisation" value={histoLabel} isLast />

        <View style={styles.topicChip}>
          <Ionicons name="code-slash-outline" size={12} color={COLORS.textMuted} />
          <Text style={styles.topicInfo}>{TOPIC_WILDCARD}</Text>
        </View>
      </View>

      <LatencyCard latency={mqtt.latency} onRun={mqtt.runLatencyTest} disabled={!isBrokerLive} />

      {errorMsg && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle" size={16} color={COLORS.dangerText} />
          <Text style={styles.error}>{errorMsg}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  ackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.danger,
    borderRadius: RADII.cardSm,
    paddingVertical: 13,
    marginBottom: 12,
  },
  ackButtonPressed: { opacity: 0.8 },
  ackButtonDisabled: { backgroundColor: COLORS.surfaceElevated },
  ackButtonText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  ackDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.cardSm,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  ackDoneText: { flex: 1, color: COLORS.textSecondary, fontSize: 12, lineHeight: 17 },
  content: { paddingBottom: 112 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  cloudBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    gap: 6,
  },
  cloudDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  cloudText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 20,
    marginBottom: 14,
    borderWidth: 1,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 1,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  tempRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 12,
  },
  tempValue: {
    fontSize: 64,
    fontWeight: '800',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.5,
    lineHeight: 70,
  },
  tempUnit: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginTop: 8,
    marginLeft: 4,
  },
  statusHelper: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginTop: 2,
    marginBottom: 18,
  },
  gaugeWrap: {
    marginTop: 2,
  },
  gaugeTrackOuter: {
    height: 18,
    justifyContent: 'center',
    position: 'relative',
  },
  gaugeTrack: {
    height: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.1)',
    position: 'relative',
  },
  gaugeSafeZone: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(16, 185, 129, 0.35)',
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: COLORS.success,
  },
  gaugeThumb: {
    position: 'absolute',
    marginLeft: -8,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.text,
    borderWidth: 3,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 6,
    elevation: 4,
  },
  gaugeFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  boundChip: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  gaugeBound: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  meta: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.cardSm,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  kpiIconBox: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 0.8,
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  kpiSub: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  diagCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  diagHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  topicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.08)',
  },
  topicInfo: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontFamily: 'monospace',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    padding: 12,
    borderRadius: RADII.row,
    marginTop: 14,
    gap: 8,
  },
  error: {
    flex: 1,
    color: COLORS.dangerText,
    fontSize: 12.5,
    fontWeight: '600',
  },
});
