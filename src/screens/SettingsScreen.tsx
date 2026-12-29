import { useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { FieldRow, Group, IconTile, NavBar, Row, Switch, TextButton } from '../components/ui';
import { areNotificationsSupported, askForReasons, requestNotificationPermission } from '../lib/askReason';
import { getCategory } from '../lib/categories';
import { deleteAllExpenses, listAllExpenses, setTrackingStart } from '../lib/db';
import { formatDate, formatTime, fromIsoDate, startOfDay, toIsoDate } from '../lib/format';
import { useSettings } from '../lib/hooks';
import { useTheme } from '../theme';

function csvCell(v: string | number | null): string {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function SettingsScreen() {
  const t = useTheme();
  const settings = useSettings();
  const [currency, setCurrency] = useState('');
  const [budget, setBudget] = useState('');
  const [startText, setStartText] = useState('');
  const [opening, setOpening] = useState('');

  useEffect(() => setCurrency(settings.currency), [settings.currency]);
  useEffect(() => setBudget(settings.budget ? String(settings.budget) : ''), [settings.budget]);
  useEffect(() => setOpening(String(settings.openingBalance)), [settings.openingBalance]);
  useEffect(() => setStartText(settings.trackingStart ? toIsoDate(settings.trackingStart) : ''), [settings.trackingStart]);

  const save = async () => {
    const raw = currency.trim().slice(0, 6);
    // Keep "Rs" as typed; upper-case codes like lkr -> LKR.
    const cur = /^rs\.?$/i.test(raw) ? 'Rs' : raw.toUpperCase();
    const b = budget.trim() ? Number(budget.replace(/,/g, '')) : 0;
    if (!cur) return Alert.alert('Currency is required', 'For example Rs, LKR or USD.');
    if (!Number.isFinite(b) || b < 0) return Alert.alert('Invalid budget', 'Enter a number, or leave it empty.');
    const open = opening.trim() ? Number(opening.replace(/,/g, '')) : 0;
    if (!Number.isFinite(open)) return Alert.alert('Invalid starting balance', 'Enter a number, e.g. 1000.');
    const startMidday = fromIsoDate(startText);
    if (startMidday == null) return Alert.alert('Invalid start date', 'Use the format YYYY-MM-DD, e.g. 2026-11-10.');
    const start = startOfDay(startMidday);
    if (start > Date.now()) return Alert.alert('Invalid start date', 'The start date cannot be in the future.');
    if (start !== settings.trackingStart) await setTrackingStart(start);
    await settings.update('currency', cur);
    await settings.update('currencyUserSet', '1');
    await settings.update('budget', String(b));
    await settings.update('openingBalance', String(open));
    Alert.alert('Saved');
  };

  const toggleAsk = async (on: boolean) => {
    await settings.update('askOther', on ? '1' : '0');
    if (!on || !areNotificationsSupported) return;
    if (await requestNotificationPermission()) return askForReasons();
    Alert.alert('Notifications are off', 'Allow notifications for Expense Tracker in your phone settings to be asked. Until then, they are listed on the Home screen.', [
      { text: 'Not Now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ]);
  };

  const exportCsv = async () => {
    const all = await listAllExpenses();
    if (all.length === 0) return Alert.alert('Nothing to export yet');
    const header = 'date,time,type,amount,signed_amount,currency,category,note,merchant,source';
    const rows = all.map((e) =>
      [toIsoDate(e.date), formatTime(e.date), e.type === 'income' ? 'cash in' : 'cash out', e.amount, e.type === 'income' ? e.amount : -e.amount, settings.currency, getCategory(e.category).label, e.note, e.merchant, e.source]
        .map(csvCell)
        .join(','),
    );
    const file = new File(Paths.cache, `expenses-${toIsoDate(Date.now())}.csv`);
    file.create({ overwrite: true });
    await file.write([header, ...rows].join('\n'));
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export expenses' });
    } else {
      Alert.alert('Saved', file.uri);
    }
  };

  const wipe = () =>
    Alert.alert('Delete all data?', 'This removes every cash-in and cash-out entry and every chat message from this phone. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete everything', style: 'destructive', onPress: () => deleteAllExpenses() },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <NavBar title="Settings" right={<TextButton title="Save" onPress={save} bold />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12 }} keyboardShouldPersistTaps="handled">
        <Group header="Money" footer="Balance = starting balance + cash in − cash out. Leave the budget empty for none.">
          <FieldRow label="Currency" value={currency} onChangeText={setCurrency} autoCapitalize="none" placeholder="Rs" />
          <FieldRow label="Starting balance" value={opening} onChangeText={setOpening} keyboardType="numbers-and-punctuation" placeholder="0" />
          <FieldRow label="Monthly budget" value={budget} onChangeText={setBudget} keyboardType="decimal-pad" placeholder="None" />
        </Group>

        <Group
          header="Tracking"
          footer={`Nothing before ${settings.trackingStart ? formatDate(settings.trackingStart) : 'this date'} is counted, listed or imported from SMS. Older entries are hidden, not deleted.`}
        >
          <FieldRow label="Track from" value={startText} onChangeText={setStartText} keyboardType="numbers-and-punctuation" placeholder="YYYY-MM-DD" />
        </Group>

        <Group
          header="Notifications"
          footer="When a cash-out lands in Other and you haven't said what it was, you get a notification. Reply to it and the entry is named and sorted for you."
        >
          <Row
            icon={<IconTile name="notifications" color="#FF3B30" />}
            title="Ask what it was for"
            accessory={<Switch label="Ask what it was for" value={settings.askOther} onValueChange={toggleAsk} />}
          />
        </Group>

        <Group header="Your data" footer="Everything is stored only on this phone. Export a backup now and then; it opens in Excel or Google Sheets." separatorInset={58}>
          <Row icon={<IconTile name="share-outline" color={t.primary} />} title="Export CSV" chevron onPress={exportCsv} />
          <Row icon={<IconTile name="trash" color="#FF3B30" />} title="Delete All Data" titleColor={t.danger} onPress={wipe} />
        </Group>

        <Group header="Ways to add entries" separatorInset={58}>
          <Row icon={<IconTile name="chatbubble" color="#34C759" />} title="Chat" subtitle="Type “lunch 1200” for cash out or “+50000 salary” for cash in." />
          <Row icon={<IconTile name="arrow-redo" color="#5856D6" />} title="Share" subtitle="In WhatsApp or Messages, long-press a message, then Share → Expense Tracker." />
          <Row icon={<IconTile name="mail" color="#007AFF" />} title="Bank SMS" subtitle="On Android, import bank alerts or turn on auto-import." />
        </Group>
      </ScrollView>
    </View>
  );
}
