import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, onlineManager, type Query, type QueryClient } from '@tanstack/react-query';
import { persistQueryClient } from '@tanstack/react-query-persist-client';
import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { SessionStatus } from '@/store/session';

// Офлайн (ТЗ 7): последние заказы и статусы доступны без сети с пометкой «обновлено N минут назад».
// На устройстве храним только заказы — без ИИН/БИН (их вырезает serialize) и без профиля.

/** Корни ключей, которые переживают перезапуск: список, черновики, трекинг и отзывы заказов. */
const PERSISTED_ROOTS = new Set(['orders']);
/** Старше недели кэш не поднимаем — статусы за это время всё равно сменились. */
export const PERSIST_MAX_AGE = 7 * 24 * 60 * 60_000;
/** Новая версия приложения — новый формат ответов: старый кэш выбрасываем. */
export const PERSIST_BUSTER = Constants.expoConfig?.version ?? '0';

/** ИИН/БИН не пишем на диск (ТЗ 7) — ни в каком вложенном объекте. */
export const serializeCache = (data: unknown) =>
  JSON.stringify(data, (key, value: unknown) => (key === 'tax_id' ? undefined : value));

export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'novex.queryCache',
  throttleTime: 1000,
  serialize: serializeCache,
});

export function shouldPersistQuery(query: Pick<Query, 'queryKey' | 'state'>): boolean {
  const root = query.queryKey[0];
  return query.state.status === 'success' && typeof root === 'string' && PERSISTED_ROOTS.has(root);
}

export const persistOptions = {
  persister: queryPersister,
  maxAge: PERSIST_MAX_AGE,
  buster: PERSIST_BUSTER,
  dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
};

/** Сеть для React Query: без неё запросы встают на паузу, а не падают с ошибкой. */
let listening = false;
export function listenToNetwork() {
  if (listening) return;
  listening = true;
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      // null — состояние ещё не известно: считаем, что сеть есть.
      setOnline(state.isConnected !== false && state.isInternetReachable !== false);
    }),
  );
}

/**
 * «Фокус» для React Query — приложение на экране. Без этого в React Native опрос статусов
 * (трекинг, проверка чека) продолжается в фоне, а при возврате в приложение устаревшие
 * данные не обновляются.
 */
let listeningFocus = false;
export function listenToAppFocus() {
  if (listeningFocus) return;
  listeningFocus = true;
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (state) => setFocused(state === 'active'));
    return () => sub.remove();
  });
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
  );
}

/**
 * Кэш на диске принадлежит вошедшему клиенту: поднимаем его только после входа,
 * при выходе — стираем и из памяти, и с диска, чтобы следующий вошедший не увидел чужих заказов.
 */
export function bindPersistenceToSession(
  queryClient: QueryClient,
  session: {
    getState: () => { status: SessionStatus };
    subscribe: (
      fn: (s: { status: SessionStatus }, prev: { status: SessionStatus }) => void,
    ) => () => void;
  },
): () => void {
  let stop: (() => void) | undefined;
  const apply = (status: SessionStatus) => {
    if (status === 'signedIn' && !stop) {
      [stop] = persistQueryClient({ queryClient, ...persistOptions });
    } else if (status === 'signedOut') {
      stop?.();
      stop = undefined;
      queryClient.clear();
      void queryPersister.removeClient();
    }
  };
  apply(session.getState().status);
  const unsubscribe = session.subscribe((s, prev) => {
    if (s.status !== prev.status) apply(s.status);
  });
  return () => {
    unsubscribe();
    stop?.();
  };
}
