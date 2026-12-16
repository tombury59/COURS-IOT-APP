import { ScrollView, StyleSheet, Text } from 'react-native';
import { Card } from '../components/Card';
import { LatencyCard } from '../components/LatencyCard';
import { StatusRow } from '../components/StatusRow';
import { TAB_BAR_SPACE } from '../components/Tabs';
import { TEMP_MAX, TEMP_MIN } from '../config/fridge';
import { COLORS, SCREEN_PADDING, TYPE } from '../theme/tokens';
import { brokerLabel, otaLabel } from '../utils/labels';

// Settings / technical details: everything that is useful to check the system
// but not needed at a glance on the main screen.
export default function SettingsScreen({ mqtt, alerts }) {
  const { brokerStatus, sensorStatus, dataSource, deviceInfo } = mqtt;
  const isBrokerLive = brokerStatus === 'connecte';
  const ota = deviceInfo?.ota;

  return (
    <ScrollView style={styles.flex1} contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">Réglages</Text>

      <Card title="Connexion">
        <StatusRow label="Serveur MQTT" value={brokerLabel(brokerStatus)} tone={isBrokerLive ? 'ok' : 'warn'} />
        <StatusRow
          label="Capteur"
          value={sensorStatus === 'online' ? 'En ligne' : sensorStatus === 'offline' ? 'Hors ligne' : 'Inconnu'}
          tone={sensorStatus === 'online' ? 'ok' : sensorStatus === 'offline' ? 'danger' : undefined}
        />
        <StatusRow
          label="Données affichées"
          value={dataSource === 'direct' ? 'En direct' : dataSource === 'cache' ? 'Mémoire du téléphone' : 'Aucune'}
        />
        <StatusRow label="Calcul des alertes" value={alerts.usingLocalTemp ? 'Application (secours)' : 'Frigo'} />
        <StatusRow label="Historique" value="Enregistré par le serveur" isLast />
      </Card>

      <Card title="Frigo">
        <StatusRow label="Plage autorisée" value={`${TEMP_MIN} à ${TEMP_MAX} °C`} />
        <StatusRow label="Version du programme" value={deviceInfo?.fw ?? 'Inconnue'} />
        <StatusRow
          label="Mise à jour à distance"
          value={otaLabel(ota)}
          tone={ota === 'pret' || ota === 'deja_a_jour' ? 'ok' : ota?.startsWith('echec_') || ota?.startsWith('refusee') ? 'danger' : undefined}
        />
        <StatusRow label="Module Wi-Fi" value={deviceInfo?.wifi_fw ?? 'Inconnu'} isLast />
      </Card>

      <Card title="Diagnostic">
        <LatencyCard latency={mqtt.latency} onRun={mqtt.runLatencyTest} disabled={!isBrokerLive} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  content: { ...SCREEN_PADDING, paddingBottom: TAB_BAR_SPACE },
  title: { ...TYPE.title, fontSize: 28, color: COLORS.ink, marginBottom: 16 },
});
