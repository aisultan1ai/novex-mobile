import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';

import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatMoney } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { useSessionStore } from '@/store/session';
import {
  BottomBar,
  BrandFormScreen,
  RequestError,
  Segmented,
  Skeleton,
  SkeletonGroup,
  StateView,
  radii,
  spacing,
  useScreenInsets,
} from '@/ui';

import { TariffCard } from './components/TariffCard';
import { useQuoteDraft } from './quoteDraft';
import { matchPreset } from './quoteForm';
import { computeBadges, sortTariffs, type TariffSort } from './tariffs';
import { useCreateDraftFromQuote, useQuoteSession, useSelectTariff } from './useQuote';

/**
 * Тарифы (DESIGN-TZ 6.4).
 *   BrandFormScreen ─ синяя шапка: маршрут «Алматы → Астана», «Посылка M · 3,5 кг · тарифов: N»
 *   ├── сегменты сортировки «Сначала дешевле / быстрее» (на белом листе)
 *   ├── TariffCard × N | скелетоны | пусто | ошибка
 *   └── footer: BottomBar — прогресс 25 %, итог выбранного тарифа, «Оформить»
 *
 * «Оформить» гостем → Soft Wall (/sign-in); после входа оформление продолжается само.
 */
export function TariffsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useLocale();
  const params = useLocalSearchParams<{ id: string; token?: string }>();
  const quoteId = Number(params.id);
  const token = params.token || null;

  const form = useQuoteDraft((s) => s.form);
  const session = useSessionStore((s) => s.status);
  const quote = useQuoteSession(quoteId, token);
  const select = useSelectTariff(quoteId, token);
  const createDraft = useCreateDraftFromQuote();

  const [sort, setSort] = useState<TariffSort>('price');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const waitingForLogin = useRef(false);

  const quotes = useMemo(() => quote.data?.quotes ?? [], [quote.data]);
  const sorted = useMemo(() => sortTariffs(quotes, sort), [quotes, sort]);
  const badges = useMemo(() => computeBadges(quotes), [quotes]);
  const chosenId = selectedId ?? quotes.find((q) => q.is_selected)?.id ?? null;
  const chosen = quotes.find((q) => q.id === chosenId);

  const checkout = async () => {
    try {
      const draft = await createDraft.mutateAsync({ quoteSessionId: quoteId, publicToken: token });
      router.replace({
        pathname: '/checkout/[draftId]',
        params: { draftId: String(draft.draft_id) },
      });
    } catch {
      haptics.error();
    }
  };

  // Вернулись с Soft Wall уже вошедшими — продолжаем оформление без лишнего нажатия.
  useEffect(() => {
    if (session === 'signedIn' && waitingForLogin.current) {
      waitingForLogin.current = false;
      void checkout();
    }
    // checkout зависит только от стабильных значений экрана
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  const onCheckout = async () => {
    if (chosenId == null) return;
    try {
      await select.mutateAsync(chosenId);
    } catch {
      haptics.error();
      return;
    }
    if (session === 'signedIn') {
      await checkout();
    } else {
      waitingForLogin.current = true;
      router.push('/sign-in');
    }
  };

  const preset = matchPreset(form);
  const kind = form.shipmentType === 'document' ? t('quote.document') : t('quote.parcel');
  const summary = [
    preset && form.shipmentType === 'parcel' ? `${kind} ${preset}` : kind,
    t('tariffs.weight', { kg: form.weightKg }),
    quote.data ? t('tariffs.found', { count: quotes.length }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const route =
    form.fromCity && form.toCity
      ? `${cityLabel(form.fromCity, locale)} → ${cityLabel(form.toCity, locale)}`
      : t('tariffs.title');

  return (
    <BrandFormScreen
      title={route}
      subtitle={summary}
      onBack={() => router.back()}
      scroll={false}
      contentStyle={styles.panel}
      footer={
        quotes.length > 0 ? (
          <BottomBar
            totalLabel={t('tariffs.total')}
            total={chosen ? formatMoney(chosen.price) : undefined}
            progress={0.25}
            progressFrom={0}
            cta={{
              title: t('tariffs.checkout'),
              disabled: chosenId == null,
              loading: select.isPending || createDraft.isPending,
              onPress: () => void onCheckout(),
            }}
          />
        ) : undefined
      }
    >
      <TariffsList
        header={
          <View style={styles.head}>
            <Segmented
              items={[
                { value: 'price', label: t('tariffs.sortCheap') },
                { value: 'eta', label: t('tariffs.sortFast') },
              ]}
              value={sort}
              onChange={(value) => {
                if (sort === value) return;
                haptics.select();
                setSort(value);
              }}
            />
          </View>
        }
        state={
          quote.isPending ? (
            <SkeletonGroup label={t('common.loading')}>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} height={118} radius={radii.card} />
              ))}
            </SkeletonGroup>
          ) : quote.isError ? (
            <StateView kind="error" error={quote.error} onRetry={() => void quote.refetch()} />
          ) : quotes.length === 0 ? (
            <StateView kind="empty" title={t('tariffs.empty')} text={t('tariffs.emptyText')} />
          ) : null
        }
        data={quote.isPending || quote.isError ? [] : sorted}
        renderItem={(item) => (
          <TariffCard
            quote={item}
            badges={badges.get(item) ?? { cheapest: false, fastest: false }}
            selected={item.id != null && item.id === chosenId}
            onSelect={() => {
              if (item.id == null || item.id === chosenId) return;
              haptics.select();
              setSelectedId(item.id);
            }}
          />
        )}
        footer={<RequestError error={select.error ?? createDraft.error} />}
      />
    </BrandFormScreen>
  );
}

type Quote = ReturnType<typeof sortTariffs>[number];

function TariffsList({
  header,
  state,
  data,
  renderItem,
  footer,
}: {
  header: ReactElement;
  state: ReactNode;
  data: Quote[];
  renderItem: (item: Quote) => ReactElement;
  footer: ReactElement;
}) {
  const insets = useScreenInsets();
  return (
    <FlatList
      data={data}
      keyExtractor={(q, i) => String(q.id ?? `${q.carrier_code}-${i}`)}
      renderItem={({ item }) => renderItem(item)}
      ListHeaderComponent={
        <>
          {header}
          {state}
        </>
      }
      ListFooterComponent={footer}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.lg }]}
      ItemSeparatorComponent={Separator}
      showsVerticalScrollIndicator={false}
    />
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: 0, paddingTop: 0 },
  list: { paddingHorizontal: 20, paddingTop: spacing.lg },
  head: { marginBottom: spacing.md },
  gap: { height: spacing.sm },
});

function Separator() {
  return <View style={styles.gap} />;
}
