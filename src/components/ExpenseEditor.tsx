import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categoriesFor, type CategoryId, type EntryType, guessCategory } from '../lib/categories';
import { addExpense, deleteExpense, type Expense, getTrackingStart, updateExpense } from '../lib/db';
import { formatDate, fromIsoDate, toIsoDate } from '../lib/format';
import { useTheme } from '../theme';
import { FieldRow, Group, IconTile, Row, SegmentedControl, Text, TextButton, TextInput } from './ui';

type Props = {
  visible: boolean;
  expense: Expense | null; // null = new entry
  /** Direction to start with when creating a new entry. */
  initialType?: EntryType;
  currency: string;
  onClose: () => void;
};

const DAY = 86400000;

const TYPES = [
  { id: 'expense', label: 'Cash Out' },
  { id: 'income', label: 'Cash In' },
] as const;

export function ExpenseEditor({ visible, expense, currency, initialType = 'expense', onClose }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [type, setType] = useState<EntryType>('expense');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<CategoryId>('other');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [dateText, setDateText] = useState(toIsoDate(Date.now()));

  useEffect(() => {
    if (!visible) return;
    const startType = expense?.type ?? initialType;
    setType(startType);
    setAmount(expense ? String(expense.amount) : '');
    setNote(expense?.note ?? '');
    setCategory(expense?.category ?? (startType === 'income' ? 'income' : 'other'));
    // When asking what it was for, let the answer pick the category.
    setCategoryTouched(!!expense && expense.ask === 0);
    setDateText(toIsoDate(expense?.date ?? Date.now()));
  }, [visible, expense, initialType]);

  const switchType = (next: EntryType) => {
    if (next === type) return;
    setType(next);
    // Categories differ per direction, so re-pick one that fits.
    setCategory(guessCategory(note, next));
    setCategoryTouched(false);
  };

  const onNoteChange = (v: string) => {
    setNote(v);
    if (!categoryTouched) setCategory(guessCategory(v, type));
  };

  const save = async () => {
    const value = Number(amount.replace(/,/g, ''));
    if (!Number.isFinite(value) || value <= 0) {
      Alert.alert('Enter an amount', 'The amount must be a number greater than 0.');
      return;
    }
    const parsedDate = fromIsoDate(dateText);
    if (parsedDate == null) {
      Alert.alert('Invalid date', 'Use the format YYYY-MM-DD, e.g. 2026-11-06.');
      return;
    }
    const trackingStart = await getTrackingStart();
    if (parsedDate < trackingStart) {
      Alert.alert('Date is too early', `Tracking starts on ${formatDate(trackingStart)}. You can change that in Settings.`);
      return;
    }
    // Keep the current time of day when the date is today, otherwise use midday.
    const date = toIsoDate(parsedDate) === toIsoDate(Date.now()) ? Date.now() : parsedDate;
    const fallbackNote = type === 'income' ? 'Income' : 'Expense';
    const data = { type, amount: Math.round(value * 100) / 100, note: note.trim() || fallbackNote, category, date };
    if (expense) {
      // Keep the original timestamp if the day didn't change.
      const sameDay = toIsoDate(expense.date) === toIsoDate(parsedDate);
      await updateExpense(expense.id, { ...data, date: sameDay ? expense.date : date });
    } else {
      await addExpense({ ...data, source: 'manual' });
    }
    onClose();
  };

  const remove = () => {
    if (!expense) return;
    Alert.alert('Delete this entry?', `${expense.note}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteExpense(expense.id);
          onClose();
        },
      },
    ]);
  };

  const quickDates = [
    { label: 'Today', id: toIsoDate(Date.now()) },
    { label: 'Yesterday', id: toIsoDate(Date.now() - DAY) },
    { label: '2 Days Ago', id: toIsoDate(Date.now() - 2 * DAY) },
  ];

  const asking = !!expense && expense.ask > 0;
  const title = asking ? 'What Was This For?' : expense ? 'Edit Entry' : 'New Entry';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: t.sheet, paddingBottom: insets.bottom }]}>
          <View style={[styles.grabber, { backgroundColor: t.border }]} />
          <View style={styles.header}>
            <View style={styles.headerSide}>
              <TextButton title="Cancel" onPress={onClose} />
            </View>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>
              <TextButton title="Save" onPress={save} bold />
            </View>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <SegmentedControl options={TYPES} value={type} onChange={switchType} />
            <View style={styles.amountRow}>
              <Text style={[styles.currency, { color: t.muted }]}>{currency}</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0"
                accessibilityLabel="Amount"
                autoFocus={!expense}
                style={[styles.amount, { color: type === 'income' ? t.success : t.text }]}
              />
            </View>

            <Group inSheet header={type === 'income' ? 'Where from?' : 'What for?'}>
              <TextInput
                value={note}
                onChangeText={onNoteChange}
                placeholder={type === 'income' ? 'e.g. Salary, payment from client' : 'e.g. Lunch at office'}
                accessibilityLabel={type === 'income' ? 'Where from' : 'What for'}
                autoFocus={asking}
                selectTextOnFocus={asking}
                clearButtonMode="while-editing"
                style={styles.note}
              />
            </Group>

            <Group inSheet header="Category">
              <View style={styles.categories}>
                {categoriesFor(type).map((c) => {
                  const active = c.id === category;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => {
                        setCategory(c.id);
                        setCategoryTouched(true);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[styles.category, active && { backgroundColor: t.primary + '26' }]}
                    >
                      <IconTile name={c.icon} color={c.color} size={40} />
                      <Text style={[styles.categoryLabel, active && { color: t.primary, fontWeight: '600' }]} numberOfLines={2}>
                        {c.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Group>

            <Group inSheet header="Date">
              <View style={{ padding: 10 }}>
                <SegmentedControl options={quickDates} value={dateText} onChange={setDateText} />
              </View>
              <FieldRow label="Date" value={dateText} onChangeText={setDateText} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
            </Group>

            {expense?.raw ? (
              <Group inSheet header="Original message">
                <Text style={[styles.raw, { color: t.muted }]}>{expense.raw}</Text>
              </Group>
            ) : null}

            {expense ? (
              <Group inSheet>
                <Row title="Delete Entry" titleColor={t.danger} onPress={remove} />
              </Group>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000066' },
  sheet: { borderTopLeftRadius: 14, borderTopRightRadius: 14, maxHeight: '92%', overflow: 'hidden' },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, marginTop: 6 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  headerSide: { width: 64 },
  title: { flex: 1, textAlign: 'center', fontWeight: '600' },
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8, marginVertical: 18 },
  currency: { fontSize: 24, fontWeight: '500' },
  amount: { fontSize: 48, fontWeight: '700', letterSpacing: -1.2, minWidth: 60, maxWidth: '80%' },
  note: { paddingHorizontal: 16, paddingVertical: 13 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', padding: 6 },
  category: { width: '25%', alignItems: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 2, borderRadius: 10 },
  categoryLabel: { fontSize: 11, lineHeight: 14, letterSpacing: 0, textAlign: 'center' },
  raw: { fontSize: 14, lineHeight: 20, paddingHorizontal: 16, paddingVertical: 12 },
});
