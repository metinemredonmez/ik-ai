import React from 'react';
import { ScrollView, View } from 'react-native';

import type { JobCard } from '../types';
import { Badge } from './ui/badge';
import { Card } from './ui/card';
import { Text } from './ui/text';

const WORK_MODE_TR: Record<string, string> = {
  remote: 'Uzaktan',
  hybrid: 'Hibrit',
  office: 'Ofis',
};

function formatSalary(card: JobCard): string {
  const fmt = (n: number) => n.toLocaleString('tr-TR');
  if (card.salary_min && card.salary_max) {
    return `${fmt(card.salary_min)} – ${fmt(card.salary_max)} ${card.currency}`;
  }
  if (card.salary_min) return `${fmt(card.salary_min)}+ ${card.currency}`;
  return 'Maaş belirtilmemiş';
}

function Chip({ label, tone }: { label: string; tone: 'must' | 'nice' }) {
  return (
    <Badge variant={tone}>
      <Text numberOfLines={1}>{label}</Text>
    </Badge>
  );
}

interface Props {
  card: JobCard;
}

/** Tek bir iş ilanı kartının görsel gövdesi (swipe deck içinde kullanılır). */
export default function JobCardView({ card }: Props) {
  const score = card.match?.score ?? 0;
  const workMode = WORK_MODE_TR[card.work_mode] ?? card.work_mode;

  return (
    <Card className="flex-1 overflow-hidden p-6">
      {card.liked_you ? (
        <Badge variant="liked" className="mb-3">
          <Text>⚡ Bu şirket seni beğendi</Text>
        </Badge>
      ) : null}

      <View className="flex-row items-start">
        <View className="mr-3 h-14 w-14 items-center justify-center rounded-md bg-bg-elevated">
          <Text className="text-3xl">{card.company?.logo ?? '🏢'}</Text>
        </View>
        <View className="flex-1">
          <View className="flex-row flex-wrap items-center">
            <Text className="mr-2 text-base font-bold text-fg" numberOfLines={1}>
              {card.company?.name ?? 'Şirket'}
            </Text>
            {card.company?.verified ? (
              <Text className="text-xs font-bold text-like">✓ Doğrulanmış</Text>
            ) : null}
          </View>
          <Text className="mt-0.5 text-[21px] font-extrabold text-fg" numberOfLines={2}>
            {card.title}
          </Text>
          <Text className="mt-1 text-sm text-fg-muted" numberOfLines={1}>
            {card.city} · {workMode}
          </Text>
        </View>
      </View>

      <View className="mt-4 flex-row items-end">
        <Text className="text-[52px] font-black leading-[56px] text-brand">
          %{score}
        </Text>
        <Text className="mb-2 ml-2 text-base text-fg-muted">uyum</Text>
      </View>

      <View className="mb-2 mt-1">
        <Text className="text-base font-semibold text-fg">{formatSalary(card)}</Text>
      </View>

      <ScrollView
        className="mt-2"
        contentContainerStyle={{ paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}>
        {card.must_skills?.length ? (
          <>
            <Text className="mb-2 mt-3 text-xs font-bold uppercase tracking-wide text-fg-faint">
              Zorunlu yetenekler
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {card.must_skills.map((s) => (
                <Chip key={`must-${s}`} label={s} tone="must" />
              ))}
            </View>
          </>
        ) : null}

        {card.nice_skills?.length ? (
          <>
            <Text className="mb-2 mt-3 text-xs font-bold uppercase tracking-wide text-fg-faint">
              Tercih edilen
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {card.nice_skills.map((s) => (
                <Chip key={`nice-${s}`} label={s} tone="nice" />
              ))}
            </View>
          </>
        ) : null}

        {card.description ? (
          <Text className="mt-3 text-sm leading-5 text-fg-muted">
            {card.description}
          </Text>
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
