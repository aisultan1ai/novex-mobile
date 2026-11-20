import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/inter';
import {
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
} from '@expo-google-fonts/space-grotesk';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { useBootstrapSession } from '@/features/session/useBootstrapSession';
import { useSyncLocale } from '@/i18n/useSyncLocale';
import { createQueryClient } from '@/lib/queryClient';
import { initSentry, Sentry } from '@/lib/sentry';
import { useColors, useIsDark } from '@/ui';

initSentry();
void SplashScreen.preventAutoHideAsync();

function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    // Голос бренда: заголовки, цены, коды городов и словесный знак (DESIGN.md).
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  const colors = useColors();
  const isDark = useIsDark();
  useSyncLocale();
  useBootstrapSession();

  // Шрифт не загрузился — показываем приложение на системном, а не висим на сплэше.
  const ready = fontsLoaded || !!fontError;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          >
            {/* Гостевой режим: приложение открывается сразу на вкладках, вход — только по требованию. */}
            <Stack.Screen name="(tabs)" />
            {/* Первый запуск: онбординг и выбор языка (DESIGN-TZ 6.1), назад жестом не уйти. */}
            <Stack.Screen
              name="onboarding"
              options={{ animation: 'fade', gestureEnabled: false }}
            />
            <Stack.Screen name="quote/[id]" />
            <Stack.Screen name="checkout/[draftId]" />
            <Stack.Screen name="payment/[draftId]" />
            {/* После оплаты назад в оформление не вернуться. */}
            <Stack.Screen name="order-placed" options={{ gestureEnabled: false }} />
            <Stack.Screen name="track" />
            <Stack.Screen name="tracking/[number]" />
            {/* Вход и регистрация — одно модальное окно (Soft Wall поверх тарифов):
                после входа экран под ним продолжает оформление. */}
            <Stack.Screen name="(auth)" options={{ presentation: 'modal' }} />
          </Stack>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

export default Sentry.wrap(RootLayout);
