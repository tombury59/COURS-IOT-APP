import * as Notifications from 'expo-notifications';

// Comment afficher une notification quand l'app est AU PREMIER PLAN.
// (Les champs ont change selon les versions d'expo-notifications : on met
// les anciens ET les nouveaux, les inconnus sont simplement ignores.)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Demande la permission d'envoyer des notifications (idempotent).
export async function ensureNotificationPermission() {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync();
    return !!asked.granted;
  } catch (e) {
    return false;
  }
}

// Envoie une notification locale immediate (trigger null = tout de suite).
export async function notify(title, body) {
  try {
    await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
  } catch (e) {
    // on n'interrompt jamais l'app pour une notif
  }
}
