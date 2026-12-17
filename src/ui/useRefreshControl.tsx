import { useCallback, useState, type ReactElement } from 'react';
import { RefreshControl, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';

import { useColors } from './theme';

/**
 * «Потянуть, чтобы обновить». `refetch` — всё, что есть на экране; крутится, пока не придёт ответ.
 * onBrand — список начинается синей шапкой до верхнего края: белый индикатор и отступ под статус-бар.
 */
export function useRefreshControl(
  refetch: () => Promise<unknown>,
  { onBrand = false }: { onBrand?: boolean } = {},
): ReactElement<RefreshControlProps> {
  const colors = useColors();
  const safe = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    haptics.select();
    setRefreshing(true);
    // Ошибку показывает сам экран (пометка «не удалось обновить»), здесь только гасим индикатор.
    void refetch()
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  }, [refetch]);

  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={onBrand ? '#FFFFFF' : colors.accent}
      colors={[colors.accent]}
      progressBackgroundColor={colors.card}
      progressViewOffset={onBrand ? safe.top : 0}
    />
  );
}
