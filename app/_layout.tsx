// Шрифты — по одному начертанию, а не через корень пакета: корневой index.js тянет в сборку
// все начертания семейства (у Inter их 18 по ~340 КБ).
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { UpdateGate } from '@/features/appUpdate/UpdateScreen';
import { BiometricGate } from '@/features/biometrics/BiometricGate';
import { useBootstrapSession } from '@/features/session/useBootstrapSession';
import { useSyncLocale } from '@/i18n/useSyncLocale';
import { createQueryClient } from '@/lib/queryClient';
import { bindPersistenceToSession, listenToAppFocus, listenToNetwork } from '@/lib/queryPersist';
import { initSentry, Sentry } from '@/lib/sentry';
import { useSessionStore } from '@/store/session';
import { useSettingsHydrated } from '@/store/settings';
import { useColors, useIsDark } from '@/ui';

initSentry();
listenToNetwork();
listenToAppFocus();
void SplashScreen.preventAutoHideAsync();

function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    // Заголовки, цены и цифры — геометричный Manrope; Space Grotesk — словесный знак.
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    SpaceGrotesk_700Bold,
  });
  const colors = useColors();
  const isDark = useIsDark();
  useSyncLocale();
  useBootstrapSession();
  // Офлайн-кэш заказов (ТЗ 7): поднимается после входа и стирается при выходе.
  useEffect(() => bindPersistenceToSession(queryClient, useSessionStore), [queryClient]);
  // Фон окна — под тему. На Android стекло (таб-бар, шапки) подставляет его там, где под ним
  // нечего размывать: с белым окном таб-бар в тёмной теме становился светло-серым.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
  }, [colors.background]);

  // Шрифт не загрузился — показываем приложение на системном, а не висим на сплэше.
  // Настройки (онбординг, блокировка Face ID) и сессию ждём под сплэшем: без них на мгновение
  // мелькает главная — в том числе заказы, которые должны быть закрыты Face ID.
  const settingsReady = useSettingsHydrated();
  const sessionReady = useSessionStore((s) => s.status !== 'unknown');
  const [waitedEnough, setWaitedEnough] = useState(false);
  useEffect(() => {
    // Хранилище не ответило — открываем приложение, а не висим на сплэше.
    const timer = setTimeout(() => setWaitedEnough(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  const ready = (fontsLoaded || !!fontError) && ((settingsReady && sessionReady) || waitedEnough);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          {/* Версия ниже минимальной (B4) — вместо приложения экран «Обновите приложение». */}
          <UpdateGate>
            <BiometricGate>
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
                {/* Шаги оформления листаются кнопкой «назад» в шапке — свайп закрыл бы всё оформление. */}
                <Stack.Screen name="checkout/[draftId]" options={{ gestureEnabled: false }} />
                <Stack.Screen name="batches/new" options={{ gestureEnabled: false }} />
                <Stack.Screen name="payment/[draftId]" />
                {/* После оплаты назад в оформление не вернуться. */}
                <Stack.Screen name="order-placed" options={{ gestureEnabled: false }} />
                <Stack.Screen name="order/[id]" />
                <Stack.Screen name="track" />
                <Stack.Screen name="tracking/[number]" />
                <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal' }} />
                {/* Вход и регистрация — одно модальное окно (Soft Wall поверх тарифов):
                после входа экран под ним продолжает оформление. */}
                <Stack.Screen name="(auth)" options={{ presentation: 'modal' }} />
              </Stack>
            </BiometricGate>
          </UpdateGate>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

export default Sentry.wrap(RootLayout);
