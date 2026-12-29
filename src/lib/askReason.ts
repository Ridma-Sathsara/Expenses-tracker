/**
 * Asks "What was this for?" in a notification when a cash-out lands in "Other".
 * You can reply straight from the notification; the answer becomes the note and picks the category.
 * These are local notifications: nothing is sent to a server.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { type Expense, getExpense, getSetting, listNeedingReason, setAskState, setSetting, updateExpense } from './db';
import { formatDay, formatMoney } from './format';
import { defaultCurrency } from './hooks';
import { MAX_SINGLE_NOTIFICATIONS, parseReason } from './reasons';

const CHANNEL = 'ask-reason';
const CATEGORY = 'ask_reason'; // no ":" or "-" allowed here
const ACTION_REPLY = 'reply';
const ACTION_KEEP = 'keep';
const SUMMARY_ID = 'reason-summary';

export const areNotificationsSupported = Platform.OS === 'android' || Platform.OS === 'ios';

const notificationId = (expenseId: number) => `reason-${expenseId}`;

async function setUp(): Promise<void> {
  if (Platform.OS === 'android') {
    // Must exist before Android 13+ will show the permission prompt.
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'What was this for?',
      description: 'Asks about cash-outs that have no category',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  // The app stays closed: the answer is handled in the background (see backgroundTasks.ts).
  await Notifications.setNotificationCategoryAsync(CATEGORY, [
    {
      identifier: ACTION_REPLY,
      buttonTitle: 'Reply',
      textInput: { submitButtonTitle: 'Save', placeholder: 'e.g. lunch, taxi, gift' },
      options: { opensAppToForeground: false },
    },
    { identifier: ACTION_KEEP, buttonTitle: 'Keep as Other', options: { opensAppToForeground: false } },
  ]);
}

/** Returns whether notifications are allowed, showing the system prompt if it can still be shown. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!areNotificationsSupported) return false;
  await setUp();
  const current = await Notifications.getPermissionsAsync();
  return current.granted || (await Notifications.requestPermissionsAsync()).granted;
}

async function notify(pending: Expense[]): Promise<void> {
  const currency = (await getSetting('currency')) ?? defaultCurrency();
  const trigger = Platform.OS === 'android' ? { channelId: CHANNEL } : null;
  if (pending.length > MAX_SINGLE_NOTIFICATIONS) {
    const total = pending.reduce((sum, e) => sum + e.amount, 0);
    await Notifications.scheduleNotificationAsync({
      identifier: SUMMARY_ID,
      content: {
        title: `What were these ${pending.length} cash-outs for?`,
        body: `${formatMoney(total, currency)} is in Other. Tap to sort them.`,
      },
      trigger,
    });
    return;
  }
  for (const e of pending) {
    await Notifications.scheduleNotificationAsync({
      identifier: notificationId(e.id),
      content: {
        title: `What was ${formatMoney(e.amount, currency)} for?`,
        body: `${e.note} · ${formatDay(e.date)}`,
        categoryIdentifier: CATEGORY,
      },
      trigger,
    });
  }
}

let running: Promise<void> = Promise.resolve();

/**
 * Sends a notification for every cash-out in "Other" that hasn't been asked about yet.
 * `prompt` allows the system permission dialog; it is shown on its own only once.
 */
export function askForReasons(prompt = false): Promise<void> {
  // One at a time, so the same entry is never asked about twice.
  running = running.then(async () => {
    if (!areNotificationsSupported || (await getSetting('askOther')) === '0') return;
    const pending = (await listNeedingReason()).filter((e) => e.ask === 1);
    if (pending.length === 0) return;
    let { granted } = await Notifications.getPermissionsAsync();
    if (!granted && prompt && (await getSetting('notificationsPrompted')) !== '1') {
      await setSetting('notificationsPrompted', '1');
      granted = await requestNotificationPermission();
    }
    if (!granted) return; // still listed on the Home screen
    await setUp();
    await notify(pending);
    await setAskState(pending.map((e) => e.id), 2);
  }).catch((e) => console.warn('Could not ask about Other cash-outs', e));
  return running;
}

/** Removes notifications whose entry has since been answered, edited or deleted in the app. */
export async function clearAnsweredNotifications(): Promise<void> {
  if (!areNotificationsSupported) return;
  const open = new Set((await listNeedingReason()).map((e) => notificationId(e.id)));
  for (const n of await Notifications.getPresentedNotificationsAsync()) {
    const id = n.request.identifier;
    const stale = id === SUMMARY_ID ? open.size === 0 : id.startsWith('reason-') && !open.has(id);
    if (stale) await Notifications.dismissNotificationAsync(id);
  }
}

/**
 * Handles a reply or a tap. Safe to call twice for the same response (Android can deliver it to both
 * the background task and the open app). Returns the entry to open when the notification was tapped.
 */
export async function handleReasonResponse(response: Notifications.NotificationResponse): Promise<Expense | null> {
  // Use the identifier, not content.data: background tasks get the raw payload, where data is unparsed.
  const { identifier } = response.notification.request;
  const expenseId = Number(identifier.match(/^reason-(\d+)$/)?.[1]);
  if (!expenseId) return null;
  const expense = await getExpense(expenseId);
  const action = response.actionIdentifier;
  if (action !== ACTION_REPLY && action !== ACTION_KEEP) return expense;

  if (expense && expense.ask > 0) {
    const reason = action === ACTION_REPLY ? parseReason(response.userText ?? '') : null;
    if (reason) await updateExpense(expenseId, reason);
    else if (action === ACTION_KEEP) await setAskState([expenseId], 0);
  }
  // Also stops Android's "sending" spinner on the reply.
  await Notifications.dismissNotificationAsync(identifier);
  return null;
}
