import { useEffect, useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';
import { ExpenseEditor } from '../components/ExpenseEditor';
import { ExpenseRow } from '../components/ExpenseRow';
import { Group, Icon, IconTile, NavBar, Row, Separator, Text } from '../components/ui';
import { type EntryType, getCategory } from '../lib/categories';
import { type Expense, listAllExpenses, listExpenses, listNeedingReason } from '../lib/db';
import { daysInMonth, formatDate, formatDay, formatMoney, monthLabel, monthRange, startOfDay } from '../lib/format';
import { useLoad, useSettings } from '../lib/hooks';
import { balance, cashFlow, outlook, totalsByCategory } from '../lib/ledger';
import { useTheme } from '../theme';

const DAY = 86400000;
const MAX_ASK_ROWS = 3;

type Props = {
  /** Entry to open, from a tapped notification. */
  toOpen: Expense | null;
  onOpened: () => void;
};

export function HomeScreen({ toOpen, onOpened }: Props) {
  const t = useTheme();
  const { currency, budget, trackingStart, openingBalance, askOther } = useSettings();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [from, to] = monthRange(ym.y, ym.m);
  // listExpenses already leaves out anything before the tracking start.
  const [entries] = useLoad(() => listExpenses(from, to), [] as Expense[], [from, to]);
  const [allEntries] = useLoad(() => listAllExpenses(), [] as Expense[]);
  const [needReason] = useLoad(() => listNeedingReason(), [] as Expense[]);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [newType, setNewType] = useState<EntryType>('expense');

  const money = (n: number) => formatMoney(n, currency);
  const signedMoney = (n: number) => `${n >= 0 ? '+' : '−'}${money(Math.abs(n))}`;

  const isCurrentMonth = ym.y === now.getFullYear() && ym.m === now.getMonth();
  // You can't browse to months that end before tracking began.
  const isFirstMonth = from <= trackingStart;
  const shiftMonth = (d: number) => {
    const date = new Date(ym.y, ym.m + d, 1);
    setYm({ y: date.getFullYear(), m: date.getMonth() });
  };

  const stats = useMemo(() => {
    const flow = cashFlow(entries);
    const today = startOfDay(Date.now());
    const todayFlow = cashFlow(entries.filter((e) => startOfDay(e.date) === today));
    const outByCat = totalsByCategory(entries, 'expense');
    const inByCat = totalsByCategory(entries, 'income');

    // Days that actually count this month: from the tracking start (if it falls in this month) up to today.
    const firstDay = Math.max(from, startOfDay(trackingStart));
    const lastDay = isCurrentMonth ? today : to - DAY;
    const dayCount = Math.max(1, Math.round((lastDay - firstDay) / DAY) + 1);

    const dailyOut: number[] = Array.from({ length: daysInMonth(ym.y, ym.m) }, () => 0);
    for (const e of entries) if (e.type === 'expense') dailyOut[new Date(e.date).getDate() - 1] += e.amount;

    const sections: { title: string; net: number; data: Expense[] }[] = [];
    for (const e of entries) {
      const title = formatDay(e.date);
      let sec = sections[sections.length - 1];
      if (!sec || sec.title !== title) sections.push((sec = { title, net: 0, data: [] }));
      sec.data.push(e);
      sec.net += e.type === 'income' ? e.amount : -e.amount;
    }
    return { flow, todayFlow, outByCat, inByCat, avgOut: flow.cashOut / dayCount, dailyOut, sections };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, trackingStart]);

  const overall = useMemo(() => cashFlow(allEntries), [allEntries]);
  const currentBalance = balance(openingBalance, overall);
  const { flow } = stats;
  const maxDaily = Math.max(1, ...stats.dailyOut);
  const budgetPct = budget > 0 ? flow.cashOut / budget : 0;
  const hasData = flow.countIn + flow.countOut > 0;

  const openNew = (type: EntryType) => {
    setEditing(null);
    setNewType(type);
    setEditorOpen(true);
  };

  const openExisting = (e: Expense) => {
    setEditing(e);
    setEditorOpen(true);
  };

  useEffect(() => {
    if (!toOpen) return;
    openExisting(toOpen);
    onOpened();
  }, [toOpen, onOpened]);

  const breakdown = (title: string, rows: { category: string; total: number }[], total: number) =>
    rows.length === 0 ? null : (
      <Group header={title} separatorInset={58}>
        {rows.map((r) => {
          const c = getCategory(r.category);
          const pct = (r.total / total) * 100;
          return (
            <View key={r.category} style={styles.breakdownRow}>
              <IconTile name={c.icon} color={c.color} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.breakdownText}>{c.label}</Text>
                  <Text style={[styles.breakdownText, styles.number]}>
                    {money(r.total)} <Text style={[styles.breakdownText, { color: t.muted }]}>{Math.round(pct)}%</Text>
                  </Text>
                </View>
                <View style={[styles.track, { backgroundColor: t.fill }]}>
                  <View style={[styles.fill, { width: `${pct}%`, backgroundColor: c.color }]} />
                </View>
              </View>
            </View>
          );
        })}
      </Group>
    );

  const flowTile = (type: EntryType, label: string, amount: number, count: number) => {
    const color = type === 'income' ? t.success : t.danger;
    return (
      <Pressable
        onPress={() => openNew(type)}
        accessibilityRole="button"
        accessibilityLabel={`${label} ${money(amount)}. Add ${label.toLowerCase()}`}
        style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.5 : 1 }]}
      >
        <Icon name={type === 'income' ? 'arrow-down-circle' : 'arrow-up-circle'} size={30} color={color} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.small, { color: t.muted }]}>
            {label} · {count}
          </Text>
          <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
            {money(amount)}
          </Text>
        </View>
      </Pressable>
    );
  };

  const header = (
    <View>
      <View style={styles.monthRow}>
        <Pressable onPress={() => shiftMonth(-1)} hitSlop={12} disabled={isFirstMonth} accessibilityRole="button" accessibilityLabel="Previous month">
          <Icon name="chevron-back" size={24} color={isFirstMonth ? t.border : t.primary} />
        </Pressable>
        <Text style={{ fontWeight: '600' }}>{monthLabel(ym.y, ym.m)}</Text>
        <Pressable onPress={() => shiftMonth(1)} hitSlop={12} disabled={isCurrentMonth} accessibilityRole="button" accessibilityLabel="Next month">
          <Icon name="chevron-forward" size={24} color={isCurrentMonth ? t.border : t.primary} />
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: t.card }]}>
        <Text style={[styles.small, { color: t.muted }]}>Net this month</Text>
        <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
          {signedMoney(flow.net)}
        </Text>
        <Text style={{ color: t.muted, fontSize: 15, lineHeight: 20 }}>{outlook(flow, money)}</Text>
        {budget > 0 ? (
          <View style={{ marginTop: 14, gap: 6 }}>
            <View style={[styles.track, { backgroundColor: t.fill }]}>
              <View style={[styles.fill, { width: `${Math.min(100, budgetPct * 100)}%`, backgroundColor: budgetPct > 1 ? t.danger : t.primary }]} />
            </View>
            <Text style={[styles.small, { color: t.muted }]}>
              {budgetPct > 1
                ? `Cash out is ${money(flow.cashOut - budget)} over your ${money(budget)} budget`
                : `${money(budget - flow.cashOut)} of your ${money(budget)} budget still free`}
            </Text>
          </View>
        ) : null}
        <View style={{ marginTop: 14 }}>
          <Separator inset={0} />
        </View>
        <View style={styles.tiles}>
          {flowTile('income', 'Cash in', flow.cashIn, flow.countIn)}
          {flowTile('expense', 'Cash out', flow.cashOut, flow.countOut)}
        </View>
      </View>

      {askOther && needReason.length > 0 ? (
        <Group
          header="What were these for?"
          footer={needReason.length > MAX_ASK_ROWS ? `${needReason.length - MAX_ASK_ROWS} more after these.` : undefined}
          separatorInset={58}
        >
          {needReason.slice(0, MAX_ASK_ROWS).map((e) => (
            <Row
              key={e.id}
              icon={<IconTile name="help" color="#FF9500" />}
              title={e.note}
              subtitle={formatDay(e.date)}
              value={money(e.amount)}
              chevron
              onPress={() => openExisting(e)}
            />
          ))}
        </Group>
      ) : null}

      <Group header="Balance" footer={trackingStart ? `Since ${formatDate(trackingStart)}` : undefined}>
        <Row
          title="Balance now"
          value={`${currentBalance < 0 ? '−' : ''}${money(Math.abs(currentBalance))}`}
          valueColor={currentBalance >= 0 ? t.success : t.danger}
        />
        <Row title="Started with" value={money(openingBalance)} />
        <Row title="Total in" value={money(overall.cashIn)} />
        <Row title="Total out" value={money(overall.cashOut)} />
      </Group>

      {hasData ? (
        <>
          <Group header="Daily cash out">
            <View style={{ padding: 16 }}>
              <View style={styles.bars}>
                {stats.dailyOut.map((v, i) => (
                  <View key={i} style={styles.barSlot}>
                    <View style={[styles.bar, { height: `${(v / maxDaily) * 100}%`, backgroundColor: v > 0 ? t.primary : t.fill }]} />
                  </View>
                ))}
              </View>
              <View style={[styles.rowBetween, { marginTop: 6 }]}>
                <Text style={[styles.small, { color: t.muted }]}>1</Text>
                <Text style={[styles.small, { color: t.muted }]}>{stats.dailyOut.length}</Text>
              </View>
            </View>
            {isCurrentMonth ? <Row title="Today" value={money(stats.todayFlow.cashOut)} /> : null}
            <Row title="Daily average" value={money(Math.round(stats.avgOut))} />
          </Group>
          {breakdown('Where cash went', stats.outByCat, flow.cashOut)}
          {breakdown('Where cash came from', stats.inByCat, flow.cashIn)}
        </>
      ) : (
        <View style={[styles.card, { backgroundColor: t.card, alignItems: 'center', paddingVertical: 28 }]}>
          <Icon name="wallet-outline" size={44} color={t.muted} />
          <Text style={{ fontSize: 20, fontWeight: '600', marginTop: 10 }}>No entries yet</Text>
          <Text style={{ color: t.muted, fontSize: 15, lineHeight: 20, textAlign: 'center', marginTop: 4 }}>
            Tap + to add cash in or cash out, type “lunch 1200” in Chat, or import your bank SMS.
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <NavBar
        title="Expenses"
        right={
          <Pressable
            onPress={() => openNew('expense')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Add entry"
            style={({ pressed }) => ({ opacity: pressed ? 0.4 : 1 })}
          >
            <Icon name="add-circle" size={34} color={t.primary} />
          </Pressable>
        }
      />
      <SectionList
        sections={stats.sections}
        keyExtractor={(e) => String(e.id)}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={[styles.small, { color: t.muted }]}>{section.title.toUpperCase()}</Text>
            <Text style={[styles.small, styles.number, { color: section.net >= 0 ? t.success : t.muted }]}>{signedMoney(section.net)}</Text>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <ExpenseRow
            expense={item}
            currency={currency}
            first={index === 0}
            last={index === section.data.length - 1}
            onPress={() => openExisting(item)}
          />
        )}
      />
      <ExpenseEditor
        visible={editorOpen}
        expense={editing}
        initialType={newType}
        currency={currency}
        onClose={() => setEditorOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, marginBottom: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  card: { borderRadius: 12, padding: 16, marginBottom: 24 },
  small: { fontSize: 13, letterSpacing: -0.1 },
  number: { fontVariant: ['tabular-nums'] },
  total: { fontSize: 36, lineHeight: 44, fontWeight: '700', letterSpacing: -0.9 },
  tiles: { flexDirection: 'row', gap: 12, paddingTop: 14 },
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  tileValue: { fontSize: 17, fontWeight: '600' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11 },
  breakdownText: { fontSize: 15 },
  bars: { flexDirection: 'row', height: 90, alignItems: 'flex-end', gap: 3 },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderRadius: 2, minHeight: 3 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, marginBottom: 7, marginHorizontal: 16 },
});
