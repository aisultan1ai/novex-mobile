import { useRouter } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import type { RefreshControlProps } from 'react-native';

import { BrandFormScreen } from '@/ui';

/**
 * Экран раздела профиля: синяя шапка с «назад» и заголовком, содержимое на белом листе.
 * Разделы профиля живут внутри вкладки; экраны пакетов — нет, они передают withTabBar={false}.
 */
export function SubScreen({
  title,
  subtitle,
  right,
  hero,
  children,
  footer,
  withTabBar = true,
  refreshControl,
}: {
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
  hero?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  withTabBar?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const router = useRouter();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <BrandFormScreen
      title={title}
      subtitle={subtitle}
      right={right}
      hero={hero}
      onBack={back}
      footer={footer}
      withTabBar={withTabBar}
      refreshControl={refreshControl}
    >
      {children}
    </BrandFormScreen>
  );
}
