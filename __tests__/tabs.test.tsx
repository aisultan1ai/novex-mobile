import { act } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderRouter, screen } from 'expo-router/testing-library';

import TabLayout from '../app/(tabs)/_layout';
import QuoteScreen from '../app/(tabs)/index';
import NotificationsScreen from '../app/(tabs)/notifications';
import OrdersLayout from '../app/(tabs)/orders/_layout';
import OrdersScreen from '../app/(tabs)/orders/index';
import ProfileLayout from '../app/(tabs)/profile/_layout';
import ProfileScreen from '../app/(tabs)/profile/index';
import TrackScreen from '../app/track';
import i18n from '@/i18n';
import { createQueryClient } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>
);

const routes = {
  '(tabs)/_layout': TabLayout,
  '(tabs)/index': QuoteScreen,
  '(tabs)/orders/_layout': OrdersLayout,
  '(tabs)/orders/index': OrdersScreen,
  track: TrackScreen,
  '(tabs)/notifications': NotificationsScreen,
  '(tabs)/profile/_layout': ProfileLayout,
  '(tabs)/profile/index': ProfileScreen,
};

describe('нижняя панель', () => {
  beforeEach(() => {
    useSettingsStore.setState({ onboardingSeen: true });
    useSessionStore.setState({ status: 'signedOut' });
  });

  afterEach(async () => {
    await act(() => i18n.changeLanguage('ru'));
  });

  it('четыре вкладки с подписями на русском, открыта главная', async () => {
    await act(() => i18n.changeLanguage('ru'));
    await renderRouter(routes, { initialUrl: '/', wrapper });

    for (const label of ['Главная', 'Заказы', 'Уведомления', 'Профиль']) {
      expect(screen.getAllByLabelText(label).length).toBeGreaterThan(0);
    }
    expect(screen.queryByLabelText('Отследить')).toBeNull();
    expect(screen.getByRole('header', { name: 'Новая отправка' })).toBeTruthy();
    expect(screen.getByLabelText('Отследить по трек-номеру')).toBeTruthy();
  });

  it.each([
    ['/orders', 'Ваши заказы'],
    ['/notifications', 'Войдите, чтобы получать уведомления о каждом шаге доставки.'],
    ['/profile', 'Вы не вошли'],
    ['/track', 'Где моя посылка?'],
  ])('гость: %s показывает «%s»', async (url, text) => {
    await act(() => i18n.changeLanguage('ru'));
    await renderRouter(routes, { initialUrl: url, wrapper });
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('вкладки на казахском', async () => {
    await act(() => i18n.changeLanguage('kk'));
    await renderRouter(routes, { initialUrl: '/', wrapper });

    for (const label of ['Басты бет', 'Тапсырыстар', 'Хабарламалар', 'Профиль']) {
      expect(screen.getAllByLabelText(label).length).toBeGreaterThan(0);
    }
  });
});
