/**
 * Yerel bildirimler (expo-notifications). Eşleşme olunca anında bir bildirim
 * gösterir. İzin yoksa / Expo Go kısıtı varsa sessizce geçer (uygulama kırılmaz).
 *
 * Uzaktan (push) gönderim için: cihaz Expo push token'ı alınıp backend'e
 * kaydedilmeli ve sunucu Expo Push API ile göndermeli — bu backend işi (#2/#3).
 */
import * as Notifications from 'expo-notifications';

let initialized = false;

export async function initNotifications(): Promise<void> {
  if (initialized) return;
  initialized = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  try {
    await Notifications.requestPermissionsAsync();
  } catch {
    /* izin alınamadı — bildirimler sessiz kalır */
  }
}

export async function notifyMatch(title: string, body: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: null, // hemen
    });
  } catch {
    /* Expo Go / izin kısıtı — yut */
  }
}
