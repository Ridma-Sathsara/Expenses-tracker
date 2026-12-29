import { Pressable, StyleSheet, View } from 'react-native';
import { getCategory } from '../lib/categories';
import type { Expense } from '../lib/db';
import { formatMoney, formatTime } from '../lib/format';
import { useTheme } from '../theme';
import { IconTile, Text } from './ui';

const SOURCE_LABEL: Record<Expense['source'], string> = {
  manual: '',
  chat: 'Chat',
  sms: 'SMS',
  share: 'Shared',
};

type Props = {
  expense: Expense;
  currency: string;
  /** Rounds the corners so a day's rows form one iOS grouped list. */
  first: boolean;
  last: boolean;
  onPress: () => void;
};

export function ExpenseRow({ expense, currency, first, last, onPress }: Props) {
  const t = useTheme();
  const c = getCategory(expense.category);
  const income = expense.type === 'income';
  const details = [c.label, formatTime(expense.date), SOURCE_LABEL[expense.source]].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? t.fill : t.card },
        first && styles.first,
        last && styles.last,
      ]}
    >
      <IconTile name={c.icon} color={c.color} size={36} />
      <View style={[styles.content, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16 }} numberOfLines={1}>
            {expense.note}
          </Text>
          <Text style={{ color: t.muted, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
            {details}
          </Text>
        </View>
        <Text style={[styles.amount, { color: income ? t.success : t.text }]}>
          {income ? '+' : '−'}
          {formatMoney(expense.amount, currency)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14 },
  content: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingRight: 14 },
  first: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  last: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  amount: { fontSize: 16, fontWeight: '500', fontVariant: ['tabular-nums'] },
});
