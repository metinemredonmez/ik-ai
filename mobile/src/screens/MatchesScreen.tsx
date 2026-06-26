import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getMatches } from '../api';
import { getSession } from '../auth';
import type { MatchesScreenProps } from '../navigation';
import type { MatchSummary } from '../types';
import { Badge } from '../components/ui/badge';
import { Text } from '../components/ui/text';

const BRAND = '#ff4d67';

export default function MatchesScreen({ navigation }: MatchesScreenProps) {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEmployer = (getSession()?.user.role ?? 'candidate') === 'employer';

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await getMatches();
      setMatches(data.matches);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Sekmeye her dönüldüğünde yenile (yeni eşleşmeler görünsün).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openChat = useCallback(
    (m: MatchSummary) => {
      navigation.navigate('Chat', {
        matchId: m.match_id,
        title: isEmployer ? m.candidate.name : m.job.title,
        logo: isEmployer ? m.candidate.avatar : m.company.logo,
      });
    },
    [navigation, isEmployer],
  );

  const renderItem = useCallback(
    ({ item }: { item: MatchSummary }) => (
      <Pressable
        className="flex-row items-center rounded-lg border border-card-border bg-card p-3 active:opacity-80"
        onPress={() => openChat(item)}>
        <View className="mr-3 h-[52px] w-[52px] items-center justify-center rounded-md bg-bg-elevated">
          <Text className="text-[28px]">
            {isEmployer ? item.candidate.avatar : item.company.logo}
          </Text>
        </View>
        <View className="flex-1">
          <Text className="text-base font-bold text-fg" numberOfLines={1}>
            {isEmployer ? item.candidate.name : item.company.name}
          </Text>
          <Text className="mt-px text-sm text-fg-muted" numberOfLines={1}>
            {isEmployer ? item.candidate.title : item.job.title}
          </Text>
          <Text className="mt-1 text-[13px] text-fg-faint" numberOfLines={1}>
            {item.last_message ?? 'Henüz mesaj yok — sohbeti başlat.'}
          </Text>
        </View>
        <Badge variant="score" className="ml-2 px-3 py-1">
          <Text className="text-[13px] font-extrabold text-like">%{item.score}</Text>
        </Badge>
      </Pressable>
    ),
    [openChat, isEmployer],
  );

  if (loading) {
    return (
      <SafeAreaView
        className="flex-1 items-center justify-center bg-bg"
        edges={['top']}>
        <ActivityIndicator color={BRAND} size="large" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <Text className="px-6 pb-3 pt-2 text-[28px] font-black text-fg">
        Eşleşmeler
      </Text>
      {error ? (
        <View className="mx-4 mb-2 flex-row items-center justify-between gap-3 rounded-md bg-nope-soft p-3">
          <Text className="flex-1 text-[13px] text-brand-soft">{error}</Text>
          <Pressable onPress={() => load()}>
            <Text className="text-[13px] font-bold text-brand">Tekrar dene</Text>
          </Pressable>
        </View>
      ) : null}
      <FlatList
        data={matches}
        keyExtractor={(m) => String(m.match_id)}
        renderItem={renderItem}
        contentContainerStyle={
          matches.length
            ? { paddingHorizontal: 16, paddingBottom: 32 }
            : { flexGrow: 1 }
        }
        ItemSeparatorComponent={() => <View className="h-3" />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={BRAND}
          />
        }
        ListEmptyComponent={
          <View className="flex-1 items-center justify-center px-8">
            <Text className="mb-3 text-[52px]">💬</Text>
            <Text className="text-xl font-extrabold text-fg">
              Henüz eşleşme yok
            </Text>
            <Text className="mt-2 text-center text-[15px] leading-[21px] text-fg-muted">
              İlanları sağa kaydır; karşılıklı beğeni olunca burada buluşur.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}
