import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Banner } from '../components/Banner';
import { StatusRow } from '../components/StatusRow';
import TemperatureChart from '../components/TemperatureChart';
import { STALE_SEC, TEMP_MAX, TEMP_MIN, TOPIC_WILDCARD, USE_CLOUD } from '../config/fridge';
import { fmtDuration } from '../utils/time';

// Ecran "tableau de bord" : purement presentatif, il recoit l'etat en props.
export default function DashboardScreen({ mqtt, alerts, sync }) {
  const { brokerStatus, sensorStatus, temp, hum, measureTs, lastSeen, door, errorMsg, history } = mqtt;
  const { alertActive, tempAlertActive, tempAlertLabel, doorAlertActive, doorAlertLabel, sensorOffline, stale, staleSec, usingLocalTemp } = alerts;
  const hasTemp = temp !== null;

  const histoLabel = !sync?.enabled
    ? 'non configure'
    : sync.error
    ? 'erreur'
    : `${sync.savedCount} enreg.`;

  const mesureLabel = measureTs
    ? measureTs.toLocaleTimeString()
    : lastSeen
    ? 'heure capteur inconnue'
    : 'aucune pour l instant';

  const doorLabel = door.open === null ? '--' : door.open ? 'ouverte' : 'fermee';

  return (
    <ScrollView style={styles.flex1} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Frigo Pharmacie</Text>
      <Text style={styles.subtitle}>Chaine du froid ({TEMP_MIN}-{TEMP_MAX} C)</Text>

      <View style={styles.card}>
        <Text style={styles.tempValue}>{hasTemp ? `${temp.toFixed(1)} C` : '--'}</Text>
        <Text style={styles.humValue}>Humidite : {hum !== null ? `${hum.toFixed(0)} %` : '--'}</Text>
        <Text style={styles.meta}>Mesure : {mesureLabel}</Text>
      </View>

      {/* Courbe de temperature en direct (bande 2-8 C en fond) */}
      <TemperatureChart points={history} min={TEMP_MIN} max={TEMP_MAX} />

      {/* Bannieres : alertes publiees par l'objet + cas vus par l'app */}
      {sensorOffline && <Banner level="danger">ALERTE : capteur muet (statut offline)</Banner>}
      {tempAlertActive && <Banner level="danger">{`ALERTE : ${tempAlertLabel}`}</Banner>}
      {doorAlertActive && <Banner level="danger">{`ALERTE : ${doorAlertLabel}`}</Banner>}
      {!alertActive && stale && (
        <Banner level="watch">
          {`Mesure perimee : aucune donnee depuis ${fmtDuration(staleSec)} (seuil ${STALE_SEC}s)`}
        </Banner>
      )}

      <StatusRow label="Broker" value={brokerStatus} />
      <StatusRow label="Capteur" value={sensorStatus} />
      <StatusRow label="Porte" value={doorLabel} />
      <StatusRow label="Mode" value={USE_CLOUD ? 'EMQX Cloud' : 'broker public'} />
      <StatusRow label="Alerte temp" value={usingLocalTemp ? 'locale (secours)' : 'objet'} />
      <StatusRow label="Historique" value={histoLabel} />
      <Text style={styles.topicInfo}>Topic : {TOPIC_WILDCARD}</Text>

      {errorMsg && <Text style={styles.error}>{errorMsg}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  content: { paddingBottom: 24 },
  title: { fontSize: 26, fontWeight: '800', color: '#1a1a1a' },
  subtitle: { fontSize: 14, color: '#666', marginBottom: 20 },
  card: {
    backgroundColor: '#ffffff', borderRadius: 16, paddingVertical: 28, paddingHorizontal: 40,
    alignItems: 'center', marginBottom: 16,
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  tempValue: { fontSize: 56, fontWeight: '800', color: '#1a1a1a' },
  humValue: { fontSize: 16, color: '#444', marginTop: 4 },
  meta: { fontSize: 13, color: '#888', marginTop: 10 },
  topicInfo: { fontSize: 12, color: '#999', marginTop: 10 },
  error: { color: '#ffd', backgroundColor: '#8e1b1b', padding: 8, borderRadius: 8, marginTop: 14, fontSize: 12 },
});
