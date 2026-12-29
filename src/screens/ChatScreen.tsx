import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Icon, NavBar, Text, TextInput } from '../components/ui';
import { HELP_TEXT, handleChatMessage } from '../lib/chatBot';
import { addChatMessage, type ChatMessage, type ExpenseSource, listChatMessages } from '../lib/db';
import { formatTime } from '../lib/format';
import { useSettings } from '../lib/hooks';
import { useTheme } from '../theme';

type Props = {
  /** Text shared into the app from another app (WhatsApp, SMS, notes…). */
  incoming: string | null;
  onIncomingHandled: () => void;
};

const SUGGESTIONS = ['today', 'month', 'recent', 'undo', 'help'];

export function ChatScreen({ incoming, onIncomingHandled }: Props) {
  const t = useTheme();
  const { currency } = useSettings();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  useEffect(() => {
    listChatMessages().then(async (m) => {
      if (m.length === 0) m = [await addChatMessage('bot', `👋 Hi! ${HELP_TEXT}`)];
      setMessages(m);
    });
  }, []);

  const send = async (raw: string, source: ExpenseSource = 'chat') => {
    const body = raw.trim();
    if (!body || busy || !currency) return;
    setBusy(true);
    setText('');
    try {
      const mine = await addChatMessage('me', body);
      setMessages((m) => [...m, mine]);
      const reply = await addChatMessage('bot', await handleChatMessage(body, currency, source));
      setMessages((m) => [...m, reply]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (incoming && currency) {
      send(incoming, 'share');
      onIncomingHandled();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming, currency]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={50}>
      <NavBar title="Chat" />
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: 8 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          const me = item.role === 'me';
          return (
            <View
              style={[
                styles.bubble,
                me
                  ? { alignSelf: 'flex-end', backgroundColor: t.bubbleMe, borderBottomRightRadius: 5 }
                  : { alignSelf: 'flex-start', backgroundColor: t.bubbleBot, borderBottomLeftRadius: 5 },
              ]}
            >
              <Text style={{ color: me ? t.bubbleMeText : t.text, fontSize: 16, lineHeight: 21 }}>{item.text}</Text>
              <Text style={{ color: me ? t.bubbleMeText : t.muted, opacity: 0.8, fontSize: 11, letterSpacing: 0, alignSelf: 'flex-end', marginTop: 2 }}>
                {formatTime(item.createdAt)}
              </Text>
            </View>
          );
        }}
      />
      <View style={styles.suggestions}>
        {SUGGESTIONS.map((s) => (
          <Pressable key={s} onPress={() => send(s)} accessibilityRole="button" style={({ pressed }) => [styles.suggestion, { backgroundColor: t.fill, opacity: pressed ? 0.5 : 1 }]}>
            <Text style={{ color: t.primary, fontSize: 15 }}>{s[0].toUpperCase() + s.slice(1)}</Text>
          </Pressable>
        ))}
      </View>
      <View style={[styles.inputRow, { borderColor: t.border }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="e.g. lunch 1200"
          multiline
          accessibilityLabel="Message"
          style={styles.input}
          onSubmitEditing={() => send(text)}
          submitBehavior="submit"
          returnKeyType="send"
        />
        <Pressable
          onPress={() => send(text)}
          disabled={busy || !text.trim()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Send"
          style={[styles.send, { backgroundColor: text.trim() ? t.primary : t.border }]}
        >
          <Icon name="arrow-up" size={20} color={t.primaryText} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '82%', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8 },
  suggestions: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 8, flexWrap: 'wrap' },
  suggestion: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginHorizontal: 16, marginBottom: 8, paddingLeft: 14, paddingRight: 4, borderWidth: 1, borderRadius: 20 },
  input: { flex: 1, paddingVertical: 8, maxHeight: 120 },
  send: { width: 30, height: 30, borderRadius: 15, marginBottom: 4, alignItems: 'center', justifyContent: 'center' },
});
