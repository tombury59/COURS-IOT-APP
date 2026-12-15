import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Tabs } from './src/components/Tabs';
import { useAlertNotifications } from './src/hooks/useAlertNotifications';
import { useColdChainAlerts } from './src/hooks/useColdChainAlerts';
import { useFridgeMqtt } from './src/hooks/useFridgeMqtt';
import { useMeasureSync } from './src/hooks/useMeasureSync';
import AlertsScreen from './src/screens/AlertsScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import { COLORS } from './src/theme/tokens';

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
    {
      key: 'dashboard',
      label: 'Tableau',
      icon: 'thermometer-outline',
      activeIcon: 'thermometer',
    },
    {
      key: 'alerts',
      label: 'Alertes',
      icon: 'notifications-outline',
      activeIcon: 'notifications',
      badge: alerts.alerts.length,
      badgeDanger: alerts.alertActive,
    },
    {
      key: 'history',
      label: 'Historique',
      icon: 'time-outline',
      activeIcon: 'time',
    },
  ];

  const containerStyle = [
    styles.container,
    alerts.alertActive && styles.containerAlert,
    !alerts.alertActive && alerts.stale && styles.containerWatch,
  ];

  return (
    <View style={containerStyle}>
      <StatusBar style="light" />
      <View style={styles.screenWrap}>
        {view === 'dashboard' && <DashboardScreen mqtt={mqtt} alerts={alerts} sync={sync} />}
        {view === 'alerts' && <AlertsScreen alerts={alerts.alerts} />}
        {view === 'history' && <HistoryScreen />}
      </View>
      <Tabs tabs={tabs} value={view} onChange={setView} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingTop: Platform.OS === 'ios' ? 58 : 44,
    paddingHorizontal: 18,
  },
  containerAlert: {
    backgroundColor: COLORS.bgAlert,
  },
  containerWatch: {
    backgroundColor: COLORS.bgWatch,
  },
  screenWrap: {
    flex: 1,
  },
});
