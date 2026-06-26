import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getFeed, swipe } from '../api';
import { clearSession, getSession } from '../auth';
import { notifyMatch } from '../notifications';
import SwipeDeck, { SwipeDeckHandle } from '../components/SwipeDeck';
import type { SwipeScreenProps } from '../navigation';
import type { FeedCard, SwipeResponse } from '../types';
import { Button } from '../components/ui/button';
import { Text } from '../components/ui/text';

const BRAND = '#ff4d67';

export default function SwipeScreen({ navigation }: SwipeScreenProps) {
  const [cards, setCards] = useState<FeedCard[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<SwipeResponse | null>(null);
  const deckRef = useRef<SwipeDeckHandle>(null);

  const session = getSession();
  const isEmployer = (session?.user.role ?? 'candidate') === 'employer';

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getFeed();
      setCards(data);
      setIndex(0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const handleSwipe = useCallback(
    async (card: FeedCard, direction: 'right' | 'left') => {
      // Önce kartı ileri al (akıcı his), sonra sunucuya yaz.
      setIndex((i) => i + 1);
      try {
        const res = await swipe(card.id, direction);
        if (res.matched) {
          setMatch(res);
          const who = res.match_card
            ? isEmployer
              ? res.match_card.candidate.name
              : res.match_card.job.company
            : '';
          void notifyMatch(
            'Eşleştiniz! 🎉',
            who ? `${who} ile eşleştin.` : 'Yeni bir eşleşmen var.',
          );
        }
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [isEmployer],
  );

  const handleLogout = useCallback(async () => {
    await clearSession();
    navigation.navigate('Login');
  }, [navigation]);

  // Eşleşme modalından "Mesaj gönder" → Eşleşmeler sekmesine geç.
  const goToMatches = useCallback(() => {
    setMatch(null);
    navigation.navigate('Matches');
  }, [navigation]);

  if (loading) {
    return (
      <SafeAreaView
        className="flex-1 items-center justify-center gap-3 bg-bg"
        edges={['top']}>
        <ActivityIndicator color={BRAND} size="large" />
        <Text className="text-sm text-fg-muted">
          {isEmployer ? 'Adaylar yükleniyor…' : 'İlanlar yükleniyor…'}
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <View className="flex-row items-center justify-between px-6 pb-3 pt-2">
        <View>
          <Text className="text-[22px] font-black tracking-wide text-fg">İK-AI</Text>
          <Text className="mt-0.5 text-xs text-fg-muted">
            {session?.user.name ?? 'Demo'}
            {session?.demo ? ' · demo' : ''}
          </Text>
        </View>
        <Pressable onPress={handleLogout} hitSlop={10}>
          <Text className="text-sm font-bold text-brand">Çıkış</Text>
        </Pressable>
      </View>

      {error ? (
        <View className="mx-4 mb-2 flex-row items-center justify-between gap-3 rounded-md bg-nope-soft p-3">
          <Text className="flex-1 text-[13px] text-brand-soft">{error}</Text>
          <Pressable onPress={loadFeed}>
            <Text className="text-[13px] font-bold text-brand">Tekrar dene</Text>
          </Pressable>
        </View>
      ) : null}

      <View className="mx-4 mb-3 flex-1">
        <SwipeDeck
          ref={deckRef}
          cards={cards}
          index={index}
          onSwipe={handleSwipe}
        />
      </View>

      <View className="flex-row justify-center gap-8 pb-4 pt-1">
        <Button
          variant="nope"
          size="icon"
          onPress={() => deckRef.current?.swipe('left')}
          disabled={index >= cards.length}>
          <Text className="text-3xl font-black text-nope">✕</Text>
        </Button>
        <Button
          variant="like"
          size="icon"
          onPress={() => deckRef.current?.swipe('right')}
          disabled={index >= cards.length}>
          <Text className="text-[32px] text-like">♥</Text>
        </Button>
      </View>

      {/* Eşleşme modalı */}
      <Modal
        visible={!!match}
        transparent
        animationType="fade"
        onRequestClose={() => setMatch(null)}>
        <View className="flex-1 items-center justify-center bg-[rgba(7,10,18,0.78)] p-6">
          <View className="w-full items-center rounded-xl border border-card-border bg-card p-6">
            <Text className="mb-3 text-[28px] font-black text-brand">
              Eşleştiniz! 🎉
            </Text>
            {match?.match_card ? (
              <>
                <Text className="mb-2 text-5xl">
                  {isEmployer ? match.match_card.candidate.avatar : match.match_card.job.logo}
                </Text>
                <Text className="text-lg font-bold text-fg">
                  {isEmployer ? match.match_card.candidate.name : match.match_card.job.company}
                </Text>
                <Text className="mt-1 text-center text-[15px] text-fg-muted">
                  {isEmployer ? match.match_card.candidate.title : match.match_card.job.title}
                </Text>
                <View className="mt-3 self-start rounded-[999px] bg-like-soft px-4 py-1.5">
                  <Text className="font-extrabold text-like">
                    %{match.match_card.score} uyum
                  </Text>
                </View>
              </>
            ) : (
              <Text className="mt-1 text-center text-[15px] text-fg-muted">
                Yeni bir eşleşmen var.
              </Text>
            )}

            <Button className="mt-6 self-stretch" onPress={goToMatches}>
              <Text>Mesaj gönder</Text>
            </Button>
            <Pressable className="mt-4" onPress={() => setMatch(null)}>
              <Text className="text-sm text-fg-muted underline">
                Kaydırmaya devam et
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
