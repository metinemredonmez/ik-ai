import React, { useCallback, useImperativeHandle, useMemo, useRef } from 'react';
import { Animated, Dimensions, PanResponder, View } from 'react-native';

import type { FeedCard, SwipeDirection } from '../types';
import FeedCardView from './FeedCardView';
import { Text } from './ui/text';

const SCREEN_W = Dimensions.get('window').width;
const SWIPE_THRESHOLD = SCREEN_W * 0.28;
const SWIPE_OUT_X = SCREEN_W * 1.4;

export interface SwipeDeckHandle {
  /** Programatik kaydırma (buton ile). */
  swipe: (direction: Exclude<SwipeDirection, 'super'>) => void;
}

interface Props {
  cards: FeedCard[];
  /** İlgili kartın dizideki indeksi (üstten alta tüketilir). */
  index: number;
  onSwipe: (card: FeedCard, direction: Exclude<SwipeDirection, 'super'>) => void;
}

/**
 * El yapımı (PanResponder + Animated) kart destesi. Üstteki kart sürüklenir;
 * eşiği geçince ekran dışına fırlatılır ve onSwipe tetiklenir. Buton tetikli
 * kaydırma için ref üzerinden swipe() çağrılır.
 *
 * Stil NativeWind `className` ile verilir; yalnızca Animated.Value'ya bağlı
 * dönüşümler/opaklık inline `style` ile aktarılır (animasyon şartı).
 */
function SwipeDeck(
  { cards, index, onSwipe }: Props,
  ref: React.Ref<SwipeDeckHandle>,
) {
  const position = useRef(new Animated.ValueXY()).current;

  const resetPosition = useCallback(() => {
    Animated.spring(position, {
      toValue: { x: 0, y: 0 },
      friction: 6,
      useNativeDriver: false,
    }).start();
  }, [position]);

  const forceSwipe = useCallback(
    (direction: Exclude<SwipeDirection, 'super'>) => {
      const card = cards[index];
      if (!card) return;
      const x = direction === 'right' ? SWIPE_OUT_X : -SWIPE_OUT_X;
      Animated.timing(position, {
        toValue: { x, y: 0 },
        duration: 220,
        useNativeDriver: false,
      }).start(() => {
        position.setValue({ x: 0, y: 0 });
        onSwipe(card, direction);
      });
    },
    [cards, index, onSwipe, position],
  );

  useImperativeHandle(ref, () => ({ swipe: forceSwipe }), [forceSwipe]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_evt, g) =>
          Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderMove: (_evt, g) => {
          position.setValue({ x: g.dx, y: g.dy });
        },
        onPanResponderRelease: (_evt, g) => {
          if (g.dx > SWIPE_THRESHOLD) {
            forceSwipe('right');
          } else if (g.dx < -SWIPE_THRESHOLD) {
            forceSwipe('left');
          } else {
            resetPosition();
          }
        },
        onPanResponderTerminate: () => resetPosition(),
      }),
    [forceSwipe, position, resetPosition],
  );

  const rotate = position.x.interpolate({
    inputRange: [-SCREEN_W * 1.5, 0, SCREEN_W * 1.5],
    outputRange: ['-18deg', '0deg', '18deg'],
  });

  const likeOpacity = position.x.interpolate({
    inputRange: [0, SWIPE_THRESHOLD],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const nopeOpacity = position.x.interpolate({
    inputRange: [-SWIPE_THRESHOLD, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const behindScale = position.x.interpolate({
    inputRange: [-SCREEN_W, 0, SCREEN_W],
    outputRange: [1, 0.94, 1],
    extrapolate: 'clamp',
  });

  const topCard = cards[index];
  const nextCard = cards[index + 1];

  if (!topCard) {
    return (
      <View className="flex-1 items-center justify-center px-8">
        <Text className="mb-4 text-[56px]">🎯</Text>
        <Text className="text-xl font-extrabold text-fg">Şimdilik bu kadar!</Text>
        <Text className="mt-2 text-center text-[15px] leading-[21px] text-fg-muted">
          Yeni ilanlar geldikçe burada görünecek. Eşleşmelerine göz at.
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1">
      {/* Arka kart (varsa) */}
      {nextCard ? (
        <Animated.View
          className="absolute bottom-0 left-0 right-0 top-3"
          style={{ transform: [{ scale: behindScale }] }}
          pointerEvents="none">
          <FeedCardView card={nextCard} />
        </Animated.View>
      ) : null}

      {/* Üst (aktif) kart */}
      <Animated.View
        className="absolute inset-0"
        style={{
          transform: [
            { translateX: position.x },
            { translateY: position.y },
            { rotate },
          ],
        }}
        {...panResponder.panHandlers}>
        <Animated.View
          className="absolute left-6 top-7 z-10 rounded-md border-4 border-like px-3.5 py-1.5"
          style={{ opacity: likeOpacity, transform: [{ rotate: '-16deg' }] }}
          pointerEvents="none">
          <Text className="text-[28px] font-black tracking-[2px] text-like">BEĞEN</Text>
        </Animated.View>
        <Animated.View
          className="absolute right-6 top-7 z-10 rounded-md border-4 border-nope px-3.5 py-1.5"
          style={{ opacity: nopeOpacity, transform: [{ rotate: '16deg' }] }}
          pointerEvents="none">
          <Text className="text-[28px] font-black tracking-[2px] text-nope">GEÇ</Text>
        </Animated.View>
        <FeedCardView card={topCard} />
      </Animated.View>
    </View>
  );
}

export default React.forwardRef(SwipeDeck);
