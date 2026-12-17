import { fireEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import QuoteScreen from '../app/(tabs)/index';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@/lib/queryClient';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
}));

it('пустые города: ошибка видна сразу после «Рассчитать»', async () => {
  const client = createQueryClient();
  await renderRouter({
    index: () => (
      <QueryClientProvider client={client}>
        <QuoteScreen />
      </QueryClientProvider>
    ),
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Рассчитать' }));
  expect(await screen.findByText('Укажите город отправления')).toBeTruthy();
});
