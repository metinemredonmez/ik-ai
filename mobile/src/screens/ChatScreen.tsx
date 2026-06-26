import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getMatch, sendMessage } from '../api';
import { getRole } from '../auth';
import type { ChatScreenProps } from '../navigation';
import type { Message } from '../types';
import { Input } from '../components/ui/input';
import { Text } from '../components/ui/text';

const BRAND = '#ff4d67';

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export default function ChatScreen({ route }: ChatScreenProps) {
  const { matchId } = route.params;
  const myRole = getRole();

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMatch(matchId);
      setMessages(data.messages);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSend = useCallback(async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setDraft('');
    try {
      const res = await sendMessage(matchId, body);
      setMessages(res.messages);
      scrollToEnd();
    } catch (e) {
      setError((e as Error).message);
      setDraft(body); // başarısızsa metni geri ver
    } finally {
      setSending(false);
    }
  }, [draft, matchId, scrollToEnd, sending]);

  const renderItem = useCallback(
    ({ item }: { item: Message }) => {
      const mine = item.sender_role === myRole;
      return (
        <View className={`flex-row ${mine ? 'justify-end' : 'justify-start'}`}>
          <View
            className={
              mine
                ? 'max-w-[80%] rounded-lg rounded-br-[4px] bg-brand px-3 py-2'
                : 'max-w-[80%] rounded-lg rounded-bl-[4px] border border-card-border bg-card px-3 py-2'
            }>
            <Text
              className={`text-[15px] leading-5 ${mine ? 'text-white' : 'text-fg'}`}>
              {item.body}
            </Text>
            <Text
              className={`mt-1 self-end text-[11px] ${
                mine ? 'text-white/75' : 'text-fg-faint'
              }`}>
              {formatTime(item.created_at)}
            </Text>
          </View>
        </View>
      );
    },
    [myRole],
  );

  if (loading) {
    return (
      <SafeAreaView
        className="flex-1 items-center justify-center bg-bg"
        edges={['bottom']}>
        <ActivityIndicator color={BRAND} size="large" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['bottom']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
        {error ? (
          <View className="m-3 flex-row items-center justify-between gap-3 rounded-md bg-nope-soft p-3">
            <Text className="flex-1 text-[13px] text-brand-soft">{error}</Text>
            <Pressable onPress={load}>
              <Text className="text-[13px] font-bold text-brand">Yenile</Text>
            </Pressable>
          </View>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m, i) => String(m.id ?? i)}
          renderItem={renderItem}
          contentContainerStyle={
            messages.length
              ? { padding: 16, gap: 8 }
              : { flexGrow: 1, justifyContent: 'center' }
          }
          onContentSizeChange={scrollToEnd}
          ListEmptyComponent={
            <View className="items-center px-8">
              <Text className="text-center text-[15px] leading-[22px] text-fg-muted">
                Henüz mesaj yok. İlk mesajı sen gönder 👋
              </Text>
            </View>
          }
        />

        <View className="flex-row items-end gap-2 border-t border-card-border bg-bg-elevated p-3">
          <Input
            value={draft}
            onChangeText={setDraft}
            placeholder="Mesaj yaz…"
            className="max-h-[120px] flex-1 rounded-lg px-4 py-3"
            multiline
            onSubmitEditing={handleSend}
            returnKeyType="send"
          />
          <Pressable
            className={`h-[46px] w-[46px] items-center justify-center rounded-[999px] ${
              !draft.trim() || sending ? 'bg-card-border' : 'bg-brand'
            }`}
            onPress={handleSend}
            disabled={!draft.trim() || sending}>
            {sending ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text className="text-lg font-bold text-white">➤</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
