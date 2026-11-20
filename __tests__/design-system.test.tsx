import '@/i18n';
import { act, fireEvent } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import DesignSystemRoute from '../app/design-system';
import i18n from '@/i18n';
import { createQueryClient } from '@/lib/queryClient';
import { useSettingsStore } from '@/store/settings';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Error: 'error', Success: 'success' },
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>
);

const routes = { index: () => null, 'design-system': DesignSystemRoute };

describe('каталог дизайн-системы', () => {
  beforeEach(async () => {
    await act(() => i18n.changeLanguage('ru'));
    useSettingsStore.setState({ theme: 'light', locale: 'ru' });
  });

  it('открывается в development и показывает токены цветов', async () => {
    await renderRouter(routes, { initialUrl: '/design-system', wrapper });
    expect(screen.getByRole('header', { name: 'Дизайн-система' })).toBeTruthy();
    expect(screen.getByLabelText('strong #0B2545')).toBeTruthy();
    expect(screen.getByLabelText('primary #22C9E0')).toBeTruthy();
  });

  it.each([
    ['Шрифты', 'largeTitle'],
    ['Сетка', 'spacing'],
    ['Кнопки и поля', 'Button'],
    ['Карточки', 'TariffCard'],
    ['Состояния', 'BottomBar'],
  ])('раздел «%s» рендерится', async (tab, marker) => {
    await renderRouter(routes, { initialUrl: '/design-system', wrapper });
    await act(async () => fireEvent.press(screen.getByRole('button', { name: tab })));
    expect(screen.getAllByText(new RegExp(marker)).length).toBeGreaterThan(0);
  });

  it('переключает тёмную тему', async () => {
    await renderRouter(routes, { initialUrl: '/design-system', wrapper });
    await act(async () => fireEvent.press(screen.getByRole('switch', { name: 'Тёмная тема' })));
    expect(useSettingsStore.getState().theme).toBe('dark');
    expect(screen.getByLabelText('strong #F1F5F9')).toBeTruthy();
  });
});
