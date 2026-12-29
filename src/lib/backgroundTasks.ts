/**
 * Work that runs while the app is closed. Imported first in index.ts, because Android loads the
 * bundle without any screens and the tasks must be defined by then.
 */
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { askForReasons, handleReasonResponse } from './askReason';
import { getSetting } from './db';
import { autoImportSms } from './sms';

const SMS_CHECK = 'sms-check';
const NOTIFICATION_REPLY = 'notification-reply';

// iOS can't read SMS, and there delivers replies to the app itself.
const isSupported = Platform.OS === 'android';

if (isSupported) {
  TaskManager.defineTask(SMS_CHECK, async () => {
    try {
      await autoImportSms();
      await askForReasons();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (e) {
      console.warn('Background SMS check failed', e);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });

  TaskManager.defineTask<Notifications.NotificationTaskPayload>(NOTIFICATION_REPLY, async ({ data }) => {
    if (data && 'actionIdentifier' in data) await handleReasonResponse(data);
  });
}

/** Turns the background SMS check on or off to match the auto-import setting. */
export async function syncBackgroundTasks(): Promise<void> {
  if (!isSupported) return;
  await Notifications.registerTaskAsync(NOTIFICATION_REPLY);
  const wanted = (await getSetting('smsAutoImport')) === '1';
  const registered = await TaskManager.isTaskRegisteredAsync(SMS_CHECK);
  // 15 minutes is the shortest interval Android allows; it may run later to save battery.
  if (wanted && !registered) await BackgroundTask.registerTaskAsync(SMS_CHECK, { minimumInterval: 15 });
  else if (!wanted && registered) await BackgroundTask.unregisterTaskAsync(SMS_CHECK);
}
