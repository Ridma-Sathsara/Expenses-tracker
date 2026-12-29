import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { hasSmsPermission, isSmsSupported, requestSmsPermission } from '../../modules/sms-reader';
import { Button, Group, Icon, type IconName, IconTile, NavBar, Row, SegmentedControl, Switch, Text, TextInput } from '../components/ui';
import { syncBackgroundTasks } from '../lib/backgroundTasks';
import { getCategory } from '../lib/categories';
import { clearIgnoredSms, countIgnoredSms, ignoreSms, setSetting } from '../lib/db';
import { formatDate, formatDay, formatMoney } from '../lib/format';
import { useSettings } from '../lib/hooks';
import { findSmsExpenses, getTrackedSenders, importSmsCandidates, setTrackedSenders, type SmsCandidate } from '../lib/sms';
import { useTheme } from '../theme';

const RANGES = [
  { id: 30, label: '30 Days' },
  { id: 90, label: '3 Months' },
  { id: 365, label: '1 Year' },
];

function Intro({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: { title: string; onPress: () => void } }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <NavBar title="Bank SMS" />
      <View style={styles.intro}>
        <Icon name={icon} size={60} color={t.primary} />
        <Text style={styles.introTitle}>{title}</Text>
        <Text style={{ color: t.muted, fontSize: 16, lineHeight: 22, textAlign: 'center' }}>{body}</Text>
      </View>
      {action ? (
        <View style={{ padding: 24 }}>
          <Button {...action} />
        </View>
      ) : null}
    </View>
  );
}

export function SmsScreen() {
  const t = useTheme();
  const { currency, smsAutoImport, trackingStart } = useSettings();
  const [granted, setGranted] = useState(hasSmsPermission());
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<SmsCandidate[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState(0);
  const [tracked, setTracked] = useState<string[]>([]);
  const [newSender, setNewSender] = useState('');

  const scan = useCallback(async () => {
    if (!granted) return;
    setLoading(true);
    try {
      const found = await findSmsExpenses(days);
      // Clear expenses first, then the "maybe" ones; newest first within each group.
      found.sort((a, b) => Number(b.sure) - Number(a.sure) || b.sms.date - a.sms.date);
      setItems(found);
      setSelected(new Set(found.filter((f) => f.sure).map((f) => f.sms.id)));
      setSkipped(await countIgnoredSms());
      setTracked(await getTrackedSenders());
    } catch (e) {
      Alert.alert('Could not read SMS', String(e));
    } finally {
      setLoading(false);
    }
  }, [days, granted, trackingStart]);

  useEffect(() => {
    scan();
  }, [scan]);

  if (!isSmsSupported) {
    return (
      <Intro
        icon="mail-unread-outline"
        title="SMS reading isn’t available here"
        body="Only Android lets apps read SMS. You can still paste a bank message into Chat, or share it to Expense Tracker from your messages app."
      />
    );
  }

  if (!granted) {
    return (
      <Intro
        icon="mail-outline"
        title="Track cash from bank SMS"
        body="Allow SMS access to log debit and credit alerts from your tracked senders (SAMPATHTXN by default). Messages are read only on this phone and never uploaded."
        action={{ title: 'Allow SMS Access', onPress: async () => setGranted(await requestSmsPermission()) }}
      />
    );
  }

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const importSelected = async () => {
    const chosen = items.filter((i) => selected.has(i.sms.id));
    const skipped = items.filter((i) => !selected.has(i.sms.id)).map((i) => i.sms.id);
    await importSmsCandidates(chosen);
    await ignoreSms(skipped);
    await setSetting('smsLastSync', String(Date.now()));
    Alert.alert('Done', `Imported ${chosen.length} entr${chosen.length === 1 ? 'y' : 'ies'}.`);
    scan();
  };

  const updateTracked = async (list: string[]) => {
    await setTrackedSenders(list);
    setNewSender('');
    scan();
  };

  const stopTracking = (sender: string) =>
    Alert.alert(`Stop tracking ${sender}?`, `SMS from ${sender} will be ignored and entries already imported from it removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Stop Tracking', style: 'destructive', onPress: () => updateTracked(tracked.filter((x) => x !== sender)) },
    ]);

  const toggleAutoImport = async (on: boolean) => {
    if (on) await setSetting('smsLastSync', String(Date.now()));
    await setSetting('smsAutoImport', on ? '1' : '0');
    await syncBackgroundTasks();
  };

  const header = (
    <View style={{ paddingTop: 12 }}>
      <Group footer="New debit and credit alerts are added when you open the app, and in the background about every 15 minutes or when Android allows it.">
        <Row
          title="Auto-import"
          accessory={<Switch label="Auto-import new bank SMS" value={smsAutoImport} onValueChange={toggleAutoImport} />}
        />
      </Group>

      <Group
        header="Tracked senders"
        footer={tracked.length === 0 ? 'Add a sender to start tracking SMS.' : 'Only SMS from these senders are counted. Every other SMS is ignored.'}
      >
        {tracked.map((sender) => (
          <Row
            key={sender}
            title={sender}
            accessory={
              <Pressable onPress={() => stopTracking(sender)} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Stop tracking ${sender}`}>
                <Icon name="remove-circle" color={t.danger} />
              </Pressable>
            }
          />
        ))}
        <TextInput
          value={newSender}
          onChangeText={setNewSender}
          placeholder="Add sender, e.g. HNB"
          accessibilityLabel="Add sender"
          autoCapitalize="characters"
          onSubmitEditing={() => newSender.trim() && updateTracked([...tracked, newSender])}
          returnKeyType="done"
          style={styles.senderInput}
        />
      </Group>

      <Text style={[styles.sectionTitle, { color: t.muted }]}>FOUND IN THE LAST</Text>
      <SegmentedControl options={RANGES} value={days} onChange={setDays} />
      {loading ? <ActivityIndicator style={{ marginTop: 32 }} color={t.muted} /> : null}
    </View>
  );

  const shown = loading ? [] : items;

  return (
    <View style={{ flex: 1 }}>
      <NavBar title="Bank SMS" />
      <FlatList
        data={shown}
        keyExtractor={(i) => i.sms.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={{ marginBottom: 16 }}
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={{ color: t.muted, fontSize: 15, textAlign: 'center', marginTop: 16 }}>
              No new transactions from your tracked senders{trackingStart ? ` since ${formatDate(trackingStart)}` : ''}.
            </Text>
          )
        }
        ListFooterComponent={
          skipped > 0 && !loading ? (
            <Pressable
              onPress={async () => {
                await clearIgnoredSms();
                scan();
              }}
              accessibilityRole="button"
              style={{ paddingVertical: 16, alignItems: 'center' }}
            >
              <Text style={{ color: t.primary }}>
                Show {skipped} skipped message{skipped === 1 ? '' : 's'} again
              </Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item, index }) => {
          const on = selected.has(item.sms.id);
          const c = getCategory(item.expense.category);
          const income = item.expense.type === 'income';
          const last = index === shown.length - 1;
          return (
            <Pressable
              onPress={() => toggle(item.sms.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.item, { backgroundColor: pressed ? t.fill : t.card }, index === 0 && styles.first, last && styles.last]}
            >
              <Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? t.primary : t.placeholder} />
              <View style={[styles.itemBody, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}>
                <View style={styles.itemTop}>
                  <IconTile name={c.icon} color={c.color} size={24} />
                  <Text style={{ flex: 1, fontSize: 16 }} numberOfLines={1}>
                    {item.expense.note}
                  </Text>
                  <Text style={{ fontSize: 16, fontWeight: '500', color: income ? t.success : t.text }}>
                    {income ? '+' : '−'}
                    {formatMoney(item.expense.amount, currency)}
                  </Text>
                </View>
                <Text style={[styles.small, { color: t.muted }]}>
                  {item.sure ? '' : 'Maybe · '}
                  {formatDay(item.sms.date)} · {item.sms.address ?? 'Unknown'}
                </Text>
                <Text style={[styles.small, { color: t.muted }]} numberOfLines={2}>
                  {item.sms.body}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />

      {shown.length > 0 ? (
        <View style={[styles.footer, { borderTopColor: t.border, backgroundColor: t.bar }]}>
          <Button title={`Import ${selected.size} of ${items.length}`} onPress={importSelected} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 32 },
  introTitle: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5, textAlign: 'center', marginTop: 8 },
  sectionTitle: { fontSize: 13, letterSpacing: -0.1, marginLeft: 16, marginBottom: 7 },
  senderInput: { paddingHorizontal: 16, paddingVertical: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14 },
  itemBody: { flex: 1, gap: 4, paddingVertical: 12, paddingRight: 14 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  first: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  last: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  small: { fontSize: 13, lineHeight: 18, letterSpacing: -0.1 },
  footer: { paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
