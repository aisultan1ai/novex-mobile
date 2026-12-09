import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';

import { BrandFormScreen } from '@/ui';

/** Экран раздела профиля: синяя шапка с «назад» и заголовком, содержимое на белом листе. */
export function SubScreen({
  title,
  subtitle,
  right,
  hero,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
  hero?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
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
    >
      {children}
    </BrandFormScreen>
  );
}
