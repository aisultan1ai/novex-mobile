import 'react-native-gesture-handler/jestSetup';
import '@shopify/flash-list/jestSetup';

process.env.EXPO_PUBLIC_API_URL = 'https://api.test/api/v1';
process.env.EXPO_PUBLIC_APP_ENV = 'development';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Нативных модулей анимаций в Jest нет: официальный мок Worklets и свой мок Reanimated.
// 'react-native-reanimated/mock' указывает на __tests__/mocks/reanimated.tsx (package.json, moduleNameMapper),
// чтобы тот же мок получала и тестовая обвязка expo-router, которая мокает Reanimated сама.
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock'),
);
// Push в тестах не нужен: нативного модуля нет, а экраны вкладок подключают usePushNotifications.
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'denied', canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getExpoPushTokenAsync: jest.fn(),
  clearLastNotificationResponseAsync: jest.fn(async () => undefined),
  useLastNotificationResponse: () => undefined,
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  AndroidImportance: { HIGH: 4 },
}));
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

// Safe area в Jest: официальный мок пакета (нулевые отступы, кадр 390×844).
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
