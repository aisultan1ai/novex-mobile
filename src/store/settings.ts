import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Locale } from '@/api/client';

export type ThemePreference = 'system' | 'light' | 'dark';

interface SettingsState {
  /** null — язык ещё не выбран (первый запуск). */
  locale: Locale | null;
  theme: ThemePreference;
  /** Онбординг уже показан (DESIGN-TZ 6.1). */
  onboardingSeen: boolean;
  /** Вход по Face ID / отпечатку: при запуске приложение закрыто, пока не подтвердят биометрией. */
  biometricLock: boolean;
  /** Предложение включить биометрию уже показывали (ТЗ 5.2: после первого входа). */
  biometricOffered: boolean;
  /** Клиент нажал «Не сейчас» на предложении включить уведомления после заказа. */
  pushPromptDismissed: boolean;
  setLocale: (locale: Locale) => void;
  setTheme: (theme: ThemePreference) => void;
  setOnboardingSeen: () => void;
  setBiometricLock: (on: boolean) => void;
  setBiometricOffered: () => void;
  dismissPushPrompt: () => void;
}

// Только несекретные настройки. Токены — в expo-secure-store (src/api/tokens.ts).
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      locale: null,
      theme: 'system',
      onboardingSeen: false,
      biometricLock: false,
      biometricOffered: false,
      pushPromptDismissed: false,
      setLocale: (locale) => set({ locale }),
      setTheme: (theme) => set({ theme }),
      setOnboardingSeen: () => set({ onboardingSeen: true }),
      setBiometricLock: (on) => set({ biometricLock: on, biometricOffered: true }),
      setBiometricOffered: () => set({ biometricOffered: true }),
      dismissPushPrompt: () => set({ pushPromptDismissed: true }),
    }),
    {
      name: 'novex.settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({
        locale,
        theme,
        onboardingSeen,
        biometricLock,
        biometricOffered,
        pushPromptDismissed,
      }) => ({
        locale,
        theme,
        onboardingSeen,
        biometricLock,
        biometricOffered,
        pushPromptDismissed,
      }),
    },
  ),
);

const subscribeHydration = (onChange: () => void) =>
  useSettingsStore.persist.onFinishHydration(() => onChange());
const isHydrated = () => useSettingsStore.persist.hasHydrated();

/** Настройки прочитаны из хранилища — до этого onboardingSeen всегда false, решать по нему рано. */
export function useSettingsHydrated(): boolean {
  return useSyncExternalStore(subscribeHydration, isHydrated, isHydrated);
}
