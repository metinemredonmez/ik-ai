import React from 'react';
import { ScrollView, View } from 'react-native';

import type { CandidateCard } from '../types';
import { Badge } from './ui/badge';
import { Card } from './ui/card';
import { Text } from './ui/text';

const STATUS_TR: Record<string, string> = {
  active: 'Aktif arıyor',
  open: 'Tekliflere açık',
  passive: 'Pasif',
  not_looking: 'Aramıyor',
};
const WORK_MODE_TR: Record<string, string> = {
  remote: 'Uzaktan',
  hybrid: 'Hibrit',
  office: 'Ofis',
  any: 'Farketmez',
};

function salary(card: CandidateCard): string {
  const fmt = (n: number) => n.toLocaleString('tr-TR');
  if (card.salary_expect_min && card.salary_expect_max) {
    return `${fmt(card.salary_expect_min)} – ${fmt(card.salary_expect_max)} ${card.currency}`;
  }
  if (card.salary_expect_min) return `${fmt(card.salary_expect_min)}+ ${card.currency}`;
  return 'Beklenti belirtilmemiş';
}

/** İşveren tarafında gösterilen aday kartı (swipe deck içinde). */
export default function CandidateCardView({ card }: { card: CandidateCard }) {
  const score = card.match?.score ?? 0;
  const workMode = WORK_MODE_TR[card.work_mode_pref ?? ''] ?? card.work_mode_pref;

  return (
    <Card className="flex-1 overflow-hidden p-6">
      {card.liked_you ? (
        <Badge variant="liked" className="mb-3">
          <Text>⚡ Bu aday ilanını beğendi</Text>
        </Badge>
      ) : null}

      <View className="flex-row items-start">
        <View className="mr-3 h-14 w-14 items-center justify-center rounded-md bg-bg-elevated">
          <Text className="text-3xl">{card.avatar ?? '🧑'}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-[21px] font-extrabold text-fg" numberOfLines={2}>
            {card.name}
          </Text>
          <Text className="mt-0.5 text-sm font-semibold text-fg-muted" numberOfLines={1}>
            {card.title}
          </Text>
          <Text className="mt-1 text-sm text-fg-muted" numberOfLines={1}>
            {card.years} yıl · {card.city}
            {workMode ? ` · ${workMode}` : ''}
          </Text>
        </View>
      </View>

      <View className="mt-4 flex-row items-end">
        <Text className="text-[52px] font-black leading-[56px] text-brand">%{score}</Text>
        <Text className="mb-2 ml-2 text-base text-fg-muted">uyum</Text>
      </View>

      <View className="mb-2 mt-1 flex-row flex-wrap items-center gap-2">
        <Text className="text-base font-semibold text-fg">{salary(card)}</Text>
        {card.status ? (
          <Badge variant={card.status === 'active' ? 'liked' : 'nice'}>
            <Text>{STATUS_TR[card.status] ?? card.status}</Text>
          </Badge>
        ) : null}
      </View>

      <ScrollView
        className="mt-2"
        contentContainerStyle={{ paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}>
        {card.skills?.length ? (
          <>
            <Text className="mb-2 mt-3 text-xs font-bold uppercase tracking-wide text-fg-faint">
              Yetenekler
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {card.skills.map((s) => (
                <Badge key={`sk-${s}`} variant="nice">
                  <Text numberOfLines={1}>{s}</Text>
                </Badge>
              ))}
            </View>
          </>
        ) : null}

        {card.bio ? (
          <Text className="mt-3 text-sm leading-5 text-fg-muted">{card.bio}</Text>
        ) : null}

        {card.match?.pros?.length ? (
          <View className="mt-3 gap-1.5 rounded-md bg-bg-elevated p-3">
            {card.match.pros.slice(0, 3).map((p, i) => (
              <Text key={`pro-${i}`} className="text-[13px] leading-[18px] text-like">
                ✓ {p}
              </Text>
            ))}
            {card.match.cons?.slice(0, 2).map((c, i) => (
              <Text key={`con-${i}`} className="text-[13px] leading-[18px] text-fg-muted">
                • {c}
              </Text>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Card>
  );
}
