import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useIncomingShare } from 'expo-sharing';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName, Text } from './components/ui';
import { areNotificationsSupported, askForReasons, clearAnsweredNotifications, handleReasonResponse } from './lib/askReason';
import { syncBackgroundTasks } from './lib/backgroundTasks';
import { autoImportSms } from './lib/sms';
import { type Expense, getSetting, onDataChange, setSetting } from './lib/db';
import { defaultCurrency } from './lib/hooks';
import { ChatScreen } from './screens/ChatScreen';
import { HomeScreen } from './screens/HomeScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SmsScreen } from './screens/SmsScreen';
import { useTheme } from './theme';

type Tab = 'home' | 'chat' | 'sms' | 'settings';

const TABS: { id: Tab; label: string; icon: IconName; activeIcon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { id: 'chat', label: 'Chat', icon: 'chatbubble-outline', activeIcon: 'chatbubble' },
  { id: 'sms', label: 'Bank SMS', icon: 'mail-outline', activeIcon: 'mail' },
  { id: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
];

// Show "What was this for?" as a banner even while the app is open.
if (areNotificationsSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

function Root() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('home');
  const [toOpen, setToOpen] = useState<Expense | null>(null);
  const [incoming, setIncoming] = useState<string | null>(null);
  const { sharedPayloads, clearSharedPayloads } = useIncomingShare();

  // Default to Rs. Version 1.0.1 guessed the currency from the phone region (often USD);
  // switch that to Rs unless the user picked a currency themselves in Settings.
  useEffect(() => {
    (async () => {
      const [c, userSet] = await Promise.all([getSetting('currency'), getSetting('currencyUserSet')]);
      if (!c || (userSet !== '1' && c !== defaultCurrency())) await setSetting('currency', defaultCurrency());
    })();
  }, []);

  // Text shared from another app (WhatsApp, Messages, …) goes to the chat.
  useEffect(() => {
    const text = sharedPayloads
      .filter((p) => p.shareType === 'text' || p.shareType === 'url')
      .map((p) => p.value)
      .filter(Boolean)
      .join('\n');
    if (text) {
      setIncoming(text);
      setTab('chat');
      clearSharedPayloads();
    }
  }, [sharedPayloads, clearSharedPayloads]);

  // Auto-import bank SMS on launch and every time the app comes back to the foreground,
  // then ask about anything that ended up in Other.
  useEffect(() => {
    const run = () =>
      autoImportSms()
        .catch((e) => console.warn('SMS auto-import failed', e))
        .then(() => askForReasons(true));
    run();
    syncBackgroundTasks().catch((e) => console.warn('Could not schedule background work', e));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => sub.remove();
  }, []);

  // Entries added while the app is open (chat, share, SMS import). Waits for a pause so that
  // importing many at once gives one summary instead of a notification each.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onDataChange(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        askForReasons(true);
        clearAnsweredNotifications().catch((e) => console.warn(e));
      }, 1500);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  // Replies to, and taps on, "What was this for?" notifications.
  useEffect(() => {
    if (!areNotificationsSupported) return;
    const handle = async (response: Notifications.NotificationResponse) => {
      Notifications.clearLastNotificationResponse();
      const expense = await handleReasonResponse(response);
      if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) setTab('home');
      if (expense) setToOpen(expense);
    };
    const onError = (e: unknown) => console.warn('Could not handle notification', e);
    const last = Notifications.getLastNotificationResponse(); // the tap that launched the app
    if (last) handle(last).catch(onError);
    const sub = Notifications.addNotificationResponseReceivedListener((r) => handle(r).catch(onError));
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: tab === 'chat' ? t.chatBg : t.bg }]} edges={['top']}>
      <StatusBar style="auto" />
      <View style={{ flex: 1 }}>
        {tab === 'home' && <HomeScreen toOpen={toOpen} onOpened={() => setToOpen(null)} />}
        {tab === 'chat' && <ChatScreen incoming={incoming} onIncomingHandled={() => setIncoming(null)} />}
        {tab === 'sms' && <SmsScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </View>
      <View style={[styles.tabBar, { backgroundColor: t.bar, borderTopColor: t.border, paddingBottom: Math.max(insets.bottom, 6) }]}>
        {TABS.map((x) => {
          const active = x.id === tab;
          const color = active ? t.primary : t.muted;
          return (
            <Pressable key={x.id} onPress={() => setTab(x.id)} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: active }}>
              <Icon name={active ? x.activeIcon : x.icon} size={25} color={color} />
              <Text style={[styles.tabLabel, { color }]}>{x.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 7 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  tabLabel: { fontSize: 10, letterSpacing: 0, fontWeight: '500' },
});
