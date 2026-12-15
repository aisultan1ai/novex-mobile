import type { ConfigContext, ExpoConfig } from 'expo/config';

// Окружение сборки: development | staging | production (см. eas.json и README).
// Адрес API сюда не попадает — он приходит в код через EXPO_PUBLIC_API_URL (src/config.ts).
const APP_ENV = process.env.APP_ENV ?? 'development';

// Bundle id / Android package подтверждены командой Novex. После публикации в сторах не менять.
const BUNDLE_ID = 'kz.novex.app';

const variants: Record<string, { name: string; idSuffix: string }> = {
  development: { name: 'Novex Dev', idSuffix: '.dev' },
  staging: { name: 'Novex Staging', idSuffix: '.staging' },
  production: { name: 'Novex', idSuffix: '' },
};

const variant = variants[APP_ENV] ?? variants.development!;

// Universal Links / App Links (ТЗ 7): https://<домен>/tracking?track=… и /dashboard/orders/{id}
// открываются в приложении (трекинг и экран заказа).
// Домен задаётся при сборке (APP_LINK_HOST, без https://). Работает, когда на сайте лежат
// apple-app-site-association и assetlinks.json (задача B6); пусто — только схема novex://.
// Камеру используют два плагина (чек и сканер) — у iOS одна строка доступа, поэтому текст общий.
const CAMERA_TEXT =
  'Novex использует камеру, чтобы сфотографировать чек об оплате и отсканировать штрихкод трек-номера.';

const APP_LINK_HOST = process.env.APP_LINK_HOST?.trim() || undefined;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: variant.name,
  slug: 'novex-mobile',
  version: '1.0.0',
  scheme: 'novex',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  runtimeVersion: { policy: 'appVersion' },
  ios: {
    bundleIdentifier: BUNDLE_ID + variant.idSuffix,
    supportsTablet: false,
    ...(APP_LINK_HOST ? { associatedDomains: [`applinks:${APP_LINK_HOST}`] } : {}),
  },
  android: {
    package: BUNDLE_ID + variant.idSuffix,
    // Иконки генерирует scripts/generate-icons.js из assets/brand/novex-mark.svg.
    adaptiveIcon: {
      backgroundColor: '#FFFFFF',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Без облачного бэкапа: кэш заказов и черновики (имена, телефоны, адреса) не уходят в Google Drive
    // и не переезжают на другой телефон. Токены и ИИН/БИН из SecureStore в бэкап не попадали и раньше.
    allowBackup: false,
    ...(APP_LINK_HOST
      ? {
          intentFilters: [
            {
              action: 'VIEW',
              autoVerify: true,
              // Те же пути, что в assetlinks.json сайта (src/lib/appLinks.ts разбирает их в экраны).
              data: ['/tracking', '/kz/tracking', '/dashboard/orders', '/kz/dashboard/orders'].map(
                (pathPrefix) => ({ scheme: 'https', host: APP_LINK_HOST, pathPrefix }),
              ),
              category: ['BROWSABLE', 'DEFAULT'],
            },
          ],
        }
      : {}),
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    'expo-secure-store',
    'expo-localization',
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        backgroundColor: '#FAFAFA',
        dark: { backgroundColor: '#0E1826' },
      },
    ],
    // Чек об оплате: фото с камеры или из галереи (ТЗ 6.4.6). Тексты — для системного запроса доступа.
    [
      'expo-image-picker',
      {
        photosPermission: 'Novex прикрепит фото чека об оплате к вашему заказу.',
        cameraPermission: CAMERA_TEXT,
        microphonePermission: false,
      },
    ],
    // Сканер трек-номера (ТЗ 10). Видео не снимаем — микрофон не нужен.
    [
      'expo-camera',
      {
        cameraPermission: CAMERA_TEXT,
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    // Вход по Face ID (ТЗ 5.2).
    [
      'expo-local-authentication',
      { faceIDPermission: 'Novex использует Face ID, чтобы открыть приложение без пароля.' },
    ],
    // Push о статусах, оплате и отмене (задача B2).
    ['expo-notifications', { color: '#0B2545' }],
    '@sentry/react-native',
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv: APP_ENV,
    eas: {
      projectId: 'e8478b9b-55b1-4dff-862c-c9764f9d96f0',
    },
  },
});
