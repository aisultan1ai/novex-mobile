import { Redirect } from 'expo-router';

import { config } from '@/config';
import { DesignSystemScreen } from '@/features/design-system/DesignSystemScreen';

/** Каталог дизайн-системы: только development и staging, в сторовой сборке — на главную. */
export default function DesignSystemRoute() {
  if (config.appEnv === 'production') return <Redirect href="/" />;
  return <DesignSystemScreen />;
}
