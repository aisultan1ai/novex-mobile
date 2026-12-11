import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
import { config } from '@/config';

/**
 * GET /app/config (задача B4): минимальная версия, ссылки на сторы, контакты поддержки.
 * Админ меняет их в настройках платформы — без релиза приложения.
 * Нет сети или ошибка сервера — приложение не блокируется, контакты берутся из сборки.
 */
type AppConfig = components['schemas']['AppConfigResponse'];

export interface SupportContacts {
  phone: string;
  email: string;
  whatsapp: string;
}

export interface AppRequirements {
  minVersion: string | null;
  storeUrl: string | null;
  support: SupportContacts;
}

const buildSupport = (): SupportContacts => ({
  phone: config.supportPhone ?? '',
  email: config.supportEmail ?? '',
  whatsapp: config.supportWhatsapp ?? '',
});

const forPlatform = (values: unknown): string | null => {
  if (!values || typeof values !== 'object') return null;
  const v = (values as Record<string, unknown>)[Platform.OS === 'ios' ? 'ios' : 'android'];
  return typeof v === 'string' && v.trim() ? v.trim() : null;
};

/**
 * Ссылку на стор присылает сервер, а открывает её Linking.openURL. Пропускаем только сторы и https —
 * чтобы подменённый ответ не открыл произвольную схему (tel:, intent:, чужое приложение).
 */
const STORE_URL = /^(https:\/\/|itms-apps:\/\/|market:\/\/)/i;
export const safeStoreUrl = (url: string | null): string | null =>
  url && STORE_URL.test(url) ? url : null;

/** Пустое значение с сервера → контакт из сборки (EXPO_PUBLIC_SUPPORT_*). */
export function parseAppConfig(data: Partial<AppConfig> | null | undefined): AppRequirements {
  const fallback = buildSupport();
  const s = data?.support;
  return {
    minVersion: forPlatform(data?.min_version),
    storeUrl: safeStoreUrl(forPlatform(data?.store_url)),
    support: {
      phone: s?.phone?.trim() || fallback.phone,
      email: s?.email?.trim() || fallback.email,
      whatsapp: s?.whatsapp?.trim() || fallback.whatsapp,
    },
  };
}

/** «1.2.10» > «1.2.9»: сравнение по числам, недостающие части — нули. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

export const appVersion = Constants.expoConfig?.version ?? '0.0.0';

export function isOutdated(requirements: AppRequirements | undefined, current = appVersion) {
  return !!requirements?.minVersion && compareVersions(current, requirements.minVersion) < 0;
}

/** Проверка при старте (ТЗ 7). Ошибки глушим: проверка версии не должна мешать работе. */
export function useAppRequirements() {
  return useQuery({
    queryKey: ['appConfig'],
    queryFn: () =>
      unwrap(api.GET('/api/v1/app/config'))
        .then(parseAppConfig)
        .catch(() => parseAppConfig(null)),
    staleTime: 60 * 60_000,
    retry: false,
  });
}

/** Контакты поддержки: с сервера, пока их нет — из сборки. */
export function useSupportContacts(): SupportContacts {
  const { data } = useAppRequirements();
  return data?.support ?? buildSupport();
}
