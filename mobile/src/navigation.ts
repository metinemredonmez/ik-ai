import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';

/** Kök yığın (stack) rotaları. */
export type RootStackParamList = {
  Login: undefined;
  Tabs: undefined;
  Chat: { matchId: number; title: string; logo: string };
};

/** Sekme (tab) rotaları. */
export type TabParamList = {
  Swipe: undefined;
  Matches: undefined;
};

export type LoginScreenProps = NativeStackScreenProps<RootStackParamList, 'Login'>;
export type ChatScreenProps = NativeStackScreenProps<RootStackParamList, 'Chat'>;

export type SwipeScreenProps = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, 'Swipe'>,
  NativeStackScreenProps<RootStackParamList>
>;

export type MatchesScreenProps = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, 'Matches'>,
  NativeStackScreenProps<RootStackParamList>
>;
