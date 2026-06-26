import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';

import { login } from '../api';
import { guestSession, saveSession } from '../auth';
import type { LoginScreenProps } from '../navigation';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Text } from '../components/ui/text';

export default function LoginScreen({ navigation }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goToApp = () => navigation.replace('Tabs');

  async function handleLogin(withEmail: string, withPassword: string) {
    setError(null);
    setLoading(true);
    try {
      const session = await login(withEmail, withPassword);
      await saveSession(session);
      goToApp();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function prefill(demoEmail: string) {
    setEmail(demoEmail);
    setPassword('demo1234');
    void handleLogin(demoEmail, 'demo1234');
  }

  async function handleGuest() {
    setError(null);
    setLoading(true);
    try {
      await saveSession(guestSession());
      goToApp();
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-bg"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}
        keyboardShouldPersistTaps="handled">
        <View className="mb-8 items-center">
          <Text className="text-[56px]">💼</Text>
          <Text className="mt-2 text-4xl font-black tracking-wide text-fg">İK-AI</Text>
          <Text className="mt-1 text-[15px] text-fg-muted">
            İş için kaydır, eşleş, konuş.
          </Text>
        </View>

        <View className="mb-4">
          <Text className="mb-1.5 mt-3 text-[13px] font-semibold text-fg-muted">
            E-posta
          </Text>
          <Input
            value={email}
            onChangeText={setEmail}
            placeholder="ornek@firma.com"
            autoCapitalize="none"
            keyboardType="email-address"
            autoCorrect={false}
          />

          <Text className="mb-1.5 mt-3 text-[13px] font-semibold text-fg-muted">
            Şifre
          </Text>
          <Input
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
          />

          {error ? (
            <Text className="mt-3 text-sm text-nope">{error}</Text>
          ) : null}

          <Button
            className="mt-4"
            disabled={loading}
            onPress={() => handleLogin(email, password)}>
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text>Giriş yap</Text>
            )}
          </Button>
        </View>

        <View className="my-4 flex-row items-center">
          <View className="h-px flex-1 bg-card-border" />
          <Text className="mx-3 text-xs uppercase tracking-wide text-fg-faint">
            hızlı demo
          </Text>
          <View className="h-px flex-1 bg-card-border" />
        </View>

        <Button
          variant="outline"
          className="mt-2"
          disabled={loading}
          onPress={() => prefill('emre@demo.com')}>
          <Text>🧑‍💻 Aday: Emre</Text>
        </Button>

        <Button
          variant="outline"
          className="mt-2"
          disabled={loading}
          onPress={() => prefill('recruiter@trendyol.com')}>
          <Text>🛒 İşveren: Trendyol</Text>
        </Button>

        <Button
          variant="ghost"
          className="mt-3"
          disabled={loading}
          onPress={handleGuest}>
          <Text className="underline">Demo modu (girişsiz)</Text>
        </Button>

        <Text className="mt-6 text-center text-xs leading-[18px] text-fg-faint">
          Demo şifresi: demo1234 · Backend yoksa giriş yine demo oturumuyla açılır.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
