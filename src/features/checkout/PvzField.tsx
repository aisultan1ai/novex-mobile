import { MapPin } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import {
  Button,
  Chip,
  ListGroup,
  ListRow,
  SearchField,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  radii,
  spacing,
  useColors,
} from '@/ui';

import { PVZ_PENDING } from './checkoutForm';
import { usePvzList, type Pvz } from './useCheckout';

/** Сколько пунктов показываем без поиска; в Алматы и Астане их десятки. */
const VISIBLE = 6;

/**
 * Сторона отправления CSE: «курьер / дверь» или пункт CSE в городе.
 * Пункт выбирается из списка /carriers/cse/pvz прямо на шаге, без отдельного экрана.
 */
export function PvzField({
  title,
  doorLabel,
  city,
  guid,
  address,
  error,
  onChange,
}: {
  title: string;
  doorLabel: string;
  city: string;
  /** GUID выбранного пункта; пусто — дверь, PVZ_PENDING — пункт ещё не выбран. */
  guid: string;
  address: string;
  error?: string;
  onChange: (next: { guid: string; address: string }) => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  // Список открыт: пункт ещё не выбран или клиент нажал «Изменить».
  const [changing, setChanging] = useState(false);
  const pending = guid === PVZ_PENDING;
  const picking = pending || changing;
  const [query, setQuery] = useState('');
  const atPvz = guid !== '';
  const list = usePvzList(city, atPvz);

  const found = useMemo(() => {
    const items = list.data ?? [];
    const q = query.trim().toLowerCase();
    return q ? items.filter((p) => p.address.toLowerCase().includes(q)) : items;
  }, [list.data, query]);
  const chosen = list.data?.find((p) => p.guid === guid);

  const pick = (p: Pvz) => {
    haptics.select();
    setChanging(false);
    setQuery('');
    onChange({ guid: p.guid, address: p.address });
  };

  return (
    <View style={styles.root}>
      <Text variant="bodyStrong">{title}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        <Chip
          variant="outline"
          stretch
          label={doorLabel}
          selected={!atPvz}
          onPress={() => {
            haptics.select();
            setChanging(false);
            onChange({ guid: '', address: '' });
          }}
        />
        <Chip
          variant="outline"
          stretch
          icon={MapPin}
          label={t('checkout.pvz.point')}
          selected={atPvz}
          onPress={() => {
            haptics.select();
            if (!guid) onChange({ guid: PVZ_PENDING, address: '' });
          }}
        />
      </View>

      {atPvz && !picking ? (
        <View style={[styles.chosen, { backgroundColor: colors.subtle }]}>
          <Text variant="bodyStrong">{chosen?.address || address || t('checkout.pvz.chosen')}</Text>
          {chosen?.schedule ? (
            <Text variant="label" tone="muted">
              {chosen.schedule}
            </Text>
          ) : null}
          <Button
            variant="ghost"
            title={t('checkout.pvz.change')}
            onPress={() => setChanging(true)}
          />
        </View>
      ) : null}

      {picking ? (
        list.isPending ? (
          <SkeletonGroup label={t('common.loading')}>
            <Skeleton height={56} radius={radii.tile} />
            <Skeleton height={56} radius={radii.tile} />
          </SkeletonGroup>
        ) : list.isError ? (
          <StateView kind="error" error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.length === 0 ? (
          <StateView kind="empty" title={t('checkout.pvz.none', { city })} />
        ) : (
          <View style={styles.list}>
            {list.data.length > VISIBLE ? (
              <SearchField
                label={t('checkout.pvz.search')}
                value={query}
                onChangeText={setQuery}
                placeholder={t('checkout.pvz.search')}
              />
            ) : null}
            <ListGroup>
              {found.slice(0, query ? undefined : VISIBLE).map((p) => (
                <ListRow
                  key={p.guid}
                  icon={MapPin}
                  title={p.address}
                  value={p.guid === guid ? '✓' : undefined}
                  onPress={() => pick(p)}
                />
              ))}
            </ListGroup>
            {!query && found.length > VISIBLE ? (
              <Text variant="label" tone="muted">
                {t('checkout.pvz.more', { count: found.length - VISIBLE })}
              </Text>
            ) : null}
          </View>
        )
      ) : null}

      {error ? (
        <Text variant="caption" style={{ color: colors.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  chips: { flexDirection: 'row', gap: spacing.xs },
  chosen: { padding: spacing.md, borderRadius: radii.tile, gap: spacing.xxs },
  list: { gap: spacing.xs },
});
