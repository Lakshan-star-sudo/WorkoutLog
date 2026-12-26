import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const REST_TIMER_CHANNEL = 'rest-timer';

// On Android, only pass channelId once the custom channel was created.
let channelReady = Platform.OS !== 'android';

// Sets up how notifications appear while the app is open, plus the
// Android notification channel used for rest timer alerts.
export async function configureNotifications() {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch (error) {
    console.warn('Failed to configure foreground notifications:', error);
  }

  if (Platform.OS === 'android') {
    const importance = Notifications.AndroidImportance?.HIGH;

    try {
      if (typeof importance !== 'number') {
        throw new Error('AndroidImportance.HIGH is not available.');
      }

      await Notifications.setNotificationChannelAsync(REST_TIMER_CHANNEL, {
        name: 'Rest Timer',
        importance,
      });
      channelReady = true;
    } catch (error) {
      channelReady = false;
      console.warn(
        'Failed to set up Android notification channel; using the default channel instead:',
        error
      );
      console.warn('channel options check:', {
        channelId: REST_TIMER_CHANNEL,
        name: 'Rest Timer',
        importance,
      });
    }
  }
}

// Schedules the "Rest over!" alert after `seconds` seconds.
// Returns true if scheduled, false if permission is missing or scheduling fails.
export async function scheduleRestNotification(seconds) {
  try {
    // Only one rest timer runs at a time, so clear any stale scheduled alert.
    await Notifications.cancelAllScheduledNotificationsAsync();

    let permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted) {
      permissions = await Notifications.requestPermissionsAsync();
    }

    if (!permissions.granted) {
      return false;
    }

    const trigger = {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    };

    if (Platform.OS === 'android' && channelReady) {
      trigger.channelId = REST_TIMER_CHANNEL;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Rest over!',
        body: 'Time for your next set.',
        sound: 'default',
      },
      trigger,
    });

    return true;
  } catch (error) {
    // For example, Expo Go or the OS may reject local notifications.
    console.error('Failed to schedule rest notification:', error);
    return false;
  }
}

// Cancels any pending rest timer notification.
export async function cancelRestNotifications() {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (error) {
    console.error('Failed to cancel rest notifications:', error);
  }
}
