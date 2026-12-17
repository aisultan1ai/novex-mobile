import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { api, unwrap } from '@/api';
import { getDeviceId } from '@/api/deviceId';
import { notificationKeys } from '@/features/notifications/useNotifications';
import { orderKeys } from '@/features/orders/useOrders';
import { useSessionStore } from '@/store/session';

// Push (ТЗ 11, задача B2): статусы, оплата, решение по отмене. Сам push отправляет бэкенд через
// Expo Push после каждого уведомления в кабинете; приложение регистрирует токен устройства и
// открывает заказ по нажатию.
//
// Разрешение спрашиваем не сразу после входа, а когда клиенту понятно, зачем оно: после первого
// оформленного заказа и на вкладке «Уведомления» (см. PushPrompt). Системный диалог iOS
// показывается один раз — отказ «на всякий случай» сразу после входа уже не исправить без настроек.

let handlerSet = false;

/** Уведомление, пришедшее при открытом приложении, тоже показываем баннером. */
function configureForegroundHandler() {
  if (handlerSet) return;
  handlerSet = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Expo Go на Android без push — приложение работает и без уведомлений.
  }
}

/** id проекта EAS — без него Expo push-токен не выдаётся (появляется после `eas init`). */
function easProjectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return Constants.easConfig?.projectId ?? extra?.eas?.projectId;
}

/** Android 13+: без канала системный запрос разрешения не появится. */
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Novex',
    // eslint-disable-next-line import/namespace -- enum приходит через export * из .types-файла
    importance: Notifications.AndroidImportance.HIGH,
  });
}

/** POST /devices: токен этого устройства → текущий аккаунт. Повторный вызов безопасен. */
async function registerToken(token: string): Promise<boolean> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return false;
  try {
    await unwrap(
      api.POST('/api/v1/devices', {
        body: {
          token,
          device_id: await getDeviceId(),
          platform: Platform.OS,
          app_version: Constants.expoConfig?.version ?? null,
        },
      }),
    );
    return true;
  } catch {
    // Нет сети — зарегистрируем при следующем запуске.
    return false;
  }
}

async function registerCurrentToken(): Promise<boolean> {
  const projectId = easProjectId();
  if (!projectId) return false;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return registerToken(data);
  } catch {
    return false; // симулятор, Expo Go без push
  }
}

export type PushPermission = 'granted' | 'denied' | 'undetermined';

export interface PushPermissionState {
  status: PushPermission;
  /** false — система больше не покажет диалог, включить можно только в настройках. */
  canAskAgain: boolean;
}

export async function readPushPermission(): Promise<PushPermissionState> {
  try {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    return { status: status as PushPermission, canAskAgain };
  } catch {
    return { status: 'denied', canAskAgain: false };
  }
}

/**
 * Включить уведомления по действию клиента: системный диалог (если ещё можно), иначе настройки.
 * Разрешили — сразу регистрируем устройство.
 */
export async function enablePush(): Promise<PushPermissionState> {
  const current = await readPushPermission();
  if (current.status !== 'granted' && !current.canAskAgain) {
    await Linking.openSettings();
    return current;
  }
  try {
    await ensureChannel();
    const { status, canAskAgain } =
      current.status === 'granted'
        ? { status: 'granted' as const, canAskAgain: true }
        : await Notifications.requestPermissionsAsync();
    if (status === 'granted') await registerCurrentToken();
    return { status: status as PushPermission, canAskAgain };
  } catch {
    return current;
  }
}

/** Разрешение на уведомления; перечитывается при возврате в приложение (могли включить в настройках). */
export function usePushPermission() {
  const [state, setState] = useState<PushPermissionState | null>(null);
  const refresh = useCallback(() => {
    void readPushPermission().then(setState);
  }, []);
  useEffect(() => {
    let alive = true;
    void readPushPermission().then((s) => alive && setState(s));
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void readPushPermission().then((s) => alive && setState(s));
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return { permission: state, refresh, setPermission: setState };
}

/** Заказ из данных уведомления: { order_id } или ссылка …/orders/<id>. */
export function orderIdFromPush(data: Record<string, unknown> | undefined): number | null {
  const raw = data?.order_id ?? data?.draft_id;
  const direct = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (Number.isInteger(direct) && direct > 0) return direct;
  const link = typeof data?.link_url === 'string' ? data.link_url : '';
  const match = /\/orders\/(\d+)/.exec(link) ?? /[?&]draftId=(\d+)/.exec(link);
  return match ? Number(match[1]) : null;
}

function openFromResponse(response: Notifications.NotificationResponse | null | undefined) {
  if (!response) return;
  const id = orderIdFromPush(response.notification.request.content.data);
  if (id != null) router.push({ pathname: '/order/[id]', params: { id: String(id) } });
  void Notifications.clearLastNotificationResponseAsync();
}

/**
 * После входа: если уведомления уже разрешены — молча регистрируем устройство на этот аккаунт
 * (и заново, когда Expo сменит токен). Диалог разрешения здесь не показываем.
 * Нажатие на уведомление открывает заказ — и в открытом приложении, и при запуске этим нажатием.
 * При выходе устройство отвязывает сервер (/mobile/auth/logout), чужие push сюда не придут.
 */
export function usePushNotifications() {
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const lastResponse = Notifications.useLastNotificationResponse();
  const queryClient = useQueryClient();

  // Push пришёл, пока приложение открыто: статус заказа и лента на экране уже устарели.
  useEffect(() => {
    if (!signedIn) return;
    try {
      const sub = Notifications.addNotificationReceivedListener(() => {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.list });
        void queryClient.invalidateQueries({ queryKey: orderKeys.list });
      });
      return () => sub.remove();
    } catch {
      return undefined; // Expo Go без push.
    }
  }, [signedIn, queryClient]);

  useEffect(() => {
    if (!signedIn) return;
    configureForegroundHandler();
    let alive = true;
    void readPushPermission().then(({ status }) => {
      if (alive && status === 'granted') void registerCurrentToken();
    });
    let tokenSub: { remove: () => void } | null = null;
    try {
      tokenSub = Notifications.addPushTokenListener(() => {
        void registerCurrentToken();
      });
    } catch {
      // Expo Go без push.
    }
    return () => {
      alive = false;
      tokenSub?.remove();
    };
  }, [signedIn]);

  useEffect(() => {
    if (signedIn && lastResponse) openFromResponse(lastResponse);
  }, [signedIn, lastResponse]);
}
