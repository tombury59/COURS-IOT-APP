import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Tabs } from './src/components/Tabs';
import { useAlertNotifications } from './src/hooks/useAlertNotifications';
import { useColdChainAlerts } from './src/hooks/useColdChainAlerts';
import { useFridgeMqtt } from './src/hooks/useFridgeMqtt';
import { useMeasureSync } from './src/hooks/useMeasureSync';
import AlertsScreen from './src/screens/AlertsScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import HistoryScreen from './src/screens/HistoryScreen';

// App.js n'est qu'un "chef d'orchestre" :
//  - useFridgeMqtt      : donnees brutes du contrat (mesure, porte, alertes objet, status)
//  - useColdChainAlerts : agrege ces alertes + "capteur muet" / "mesure perimee"
//  - useMeasureSync     : enregistre les mesures dans Supabase (throttle)
export default function App() {
  const mqtt = useFridgeMqtt();
  const alerts = useColdChainAlerts({
    temp: mqtt.temp,
    sensorStatus: mqtt.sensorStatus,
    tempAlert: mqtt.tempAlert,
    doorAlert: mqtt.doorAlert,
    lastSeen: mqtt.lastSeen,
  });
  const sync = useMeasureSync({
    temp: mqtt.temp,
    hum: mqtt.hum,
    measureTs: mqtt.measureTs,
    lastSeen: mqtt.lastSeen,
  });
  // Notifications systeme sur chaque nouvelle alerte "danger" du journal.
  useAlertNotifications(alerts.alerts);

  const [view, setView] = useState('dashboard');

  const tabs = [
    { key: 'dashboard', label: 'Tableau de bord' },
    { key: 'alerts', label: `Alertes${alerts.alerts.length ? ` (${alerts.alerts.length})` : ''}` },
    { key: 'history', label: 'Historique' },
  ];

  const containerStyle = [
    styles.container,
    alerts.alertActive && styles.containerAlert,
    !alerts.alertActive && alerts.stale && styles.containerWatch,
  ];

  return (
    <View style={containerStyle}>
      <StatusBar style={alerts.alertActive ? 'light' : 'auto'} />
      <Tabs tabs={tabs} value={view} onChange={setView} />
      {view === 'dashboard' && <DashboardScreen mqtt={mqtt} alerts={alerts} sync={sync} />}
      {view === 'alerts' && <AlertsScreen alerts={alerts.alerts} />}
      {view === 'history' && <HistoryScreen />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f2f4f7', paddingTop: 56, paddingHorizontal: 20, paddingBottom: 20 },
  containerAlert: { backgroundColor: '#c0392b' },
  containerWatch: { backgroundColor: '#b9770e' },
});
