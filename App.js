import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Tabs } from './src/components/Tabs';
import { useAlertNotifications } from './src/hooks/useAlertNotifications';
import { useColdChainAlerts } from './src/hooks/useColdChainAlerts';
import { useFridgeMqtt } from './src/hooks/useFridgeMqtt';
import AlertsScreen from './src/screens/AlertsScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { COLORS } from './src/theme/tokens';

// App.js is only the conductor:
//  - useFridgeMqtt      : raw contract data (measure, door, device alerts, status)
//  - useColdChainAlerts : aggregates alerts + "sensor silent" / "stale measure"
// The app is READ-ONLY on Supabase: measurements are stored by backend-frigo (VPS).
export default function App() {
  const mqtt = useFridgeMqtt();
  const alerts = useColdChainAlerts({
    temp: mqtt.temp,
    sensorStatus: mqtt.sensorStatus,
    tempAlert: mqtt.tempAlert,
    doorAlert: mqtt.doorAlert,
    lastSeen: mqtt.lastSeen,
    brokerStatus: mqtt.brokerStatus,
  });
  // System notification for every new "danger" alert in the log.
  useAlertNotifications(alerts.alerts);

  // Accessibility: screen readers speak every new incident, whatever the open tab.
  const lastAnnounced = useRef(null);
  useEffect(() => {
    const latest = alerts.alerts[0];
    if (!latest || latest.id === lastAnnounced.current) return;
    lastAnnounced.current = latest.id;
    if (latest.level === 'danger' && !latest.silent) {
      AccessibilityInfo.announceForAccessibility(`Alerte frigo : ${latest.message}`);
    }
  }, [alerts.alerts]);

  const [view, setView] = useState('dashboard');
  const tabs = [
    { key: 'dashboard', label: 'Frigo', icon: 'thermometer-outline', activeIcon: 'thermometer' },
    {
      key: 'alerts',
      label: 'Alertes',
      icon: 'notifications-outline',
      activeIcon: 'notifications',
      badge: alerts.alerts.length,
      badgeDanger: alerts.alertActive,
    },
    { key: 'history', label: 'Historique', icon: 'time-outline', activeIcon: 'time' },
    { key: 'settings', label: 'Réglages', icon: 'settings-outline', activeIcon: 'settings' },
  ];

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.screen}>
        {view === 'dashboard' && <DashboardScreen mqtt={mqtt} alerts={alerts} />}
        {view === 'alerts' && <AlertsScreen alerts={alerts.alerts} />}
        {view === 'history' && <HistoryScreen />}
        {view === 'settings' && <SettingsScreen mqtt={mqtt} alerts={alerts} />}
      </View>
      <Tabs tabs={tabs} value={view} onChange={setView} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  screen: { flex: 1 }, // each screen applies SCREEN_PADDING itself (the dashboard gradient is full-bleed)
});
