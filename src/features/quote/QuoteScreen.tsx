import { StatusBar } from 'expo-status-bar';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter, useIsFocused } from 'expo-router';
import { FileText, History, Package } from '@/ui/icons';
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useController, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HomeHero } from '@/features/home/HomeHero';
import { useOrders } from '@/features/orders/useOrders';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { fieldError, onInvalidForm } from '@/lib/forms';
import { haptics } from '@/lib/haptics';
import { useSessionStore } from '@/store/session';
import {
  Button,
  Chip,
  RequestError,
  Screen,
  Sheet,
  Text,
  fonts,
  screenPadding,
  sizes,
  spacing,
  useColors,
  useRefreshControl,
  useScreenInsets,
} from '@/ui';

import { ParcelFields } from './components/ParcelFields';
import { RouteCard } from './components/RouteCard';
import { SizePresets } from './components/SizePresets';
import { useQuoteDraft } from './quoteDraft';
import {
  SIZE_PRESETS,
  matchPreset,
  quoteSchema,
  toQuoteRequest,
  type QuoteFormValues,
  type ShipmentType,
} from './quoteForm';
import { useRecentRoutes } from './recentRoutes';
import { useCalculateQuote } from './useQuote';

/**
 * Главная (DESIGN.md). Доступна гостю: вход понадобится только на «Оформить».
 *
 *   ScrollView
 *   ├── HomeHero ─ приветствие, стопка активных посылок (синяя спереди), «Отследить» / «Сканер»
 *   └── «Новая отправка»
 *       ├── RouteCard ─ коды городов, «Откуда» / «Куда», кнопка «поменять»
 *       ├── недавние маршруты ─ чипы, подставляют оба города
 *       ├── «Что отправляете» ─ Посылка / Документы
 *       ├── «Размер» + «Как измерить» ─ S / M / L (только посылка)
 *       ├── ParcelFields ─ вес и места (+ свои габариты)
 *       └── RequestError
 *   footer: «Рассчитать» над таб-баром
 *
 * «Груз» не показываем: бэкенд принимает только parcel и document.
 */
export function QuoteScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const locale = useLocale();
  const saved = useQuoteDraft((s) => s.form);
  const save = useQuoteDraft((s) => s.save);
  const recentRoutes = useRecentRoutes((s) => s.routes);
  const rememberRoute = useRecentRoutes((s) => s.remember);
  const calc = useCalculateQuote();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const orders = useOrders();
  const refreshControl = useRefreshControl(orders.refetch, { onBrand: true });
  const [heroHeight, setHeroHeight] = useState(0);
  /** Увеличивается, когда нужно прокрутить к городам. */
  const [showRoute, setShowRoute] = useState(0);
  const [customDims, setCustomDims] = useState(false);
  const [measureOpen, setMeasureOpen] = useState(false);

  const form = useForm<QuoteFormValues>({
    resolver: zodResolver(quoteSchema),
    defaultValues: saved,
  });
  const { control, setValue, getValues, formState } = form;
  const from = useController({ control, name: 'fromCity' });
  const to = useController({ control, name: 'toCity' });

  // Черновик формы восстанавливается из хранилища асинхронно — подставляем, пока клиент не начал ввод.
  useEffect(() => {
    return useQuoteDraft.persist.onFinishHydration((state) => {
      if (!form.formState.isDirty) form.reset(state.form);
    });
  }, [form]);

  // «Повторить заказ» с экрана заказа: маршрут и параметры посылки — в форму.
  const prefillKey = useQuoteDraft((s) => s.prefillKey);
  useEffect(() => {
    if (prefillKey > 0) form.reset(useQuoteDraft.getState().form);
  }, [prefillKey, form]);

  const [shipmentType, widthCm, heightCm, depthCm] = useWatch({
    control,
    name: ['shipmentType', 'widthCm', 'heightCm', 'depthCm'],
  });
  const preset = customDims ? null : matchPreset({ widthCm, heightCm, depthCm });
  const isParcel = shipmentType === 'parcel';

  const submit = form.handleSubmit(
    async (values) => {
      save(values);
      rememberRoute({ from: values.fromCity, to: values.toCity });
      try {
        const data = await calc.mutateAsync(toQuoteRequest(values));
        router.push({
          pathname: '/quote/[id]',
          params: { id: String(data.quote_session_id), token: data.public_token ?? '' },
        });
      } catch {
        haptics.error();
      }
    },
    (errors) => {
      onInvalidForm();
      // Города — в начале формы: если клиент уже прокрутил вниз, покажем, что не заполнено.
      if (errors.fromCity || errors.toCity) {
        setShowRoute((n) => n + 1);
      }
    },
  );

  // До первой отправки не ругаемся на поля, которые клиент ещё заполняет.
  const changeOpts = () => ({ shouldDirty: true, shouldValidate: formState.isSubmitted });

  const kinds: { value: ShipmentType; label: string; icon: typeof Package }[] = [
    { value: 'parcel', label: t('quote.parcel'), icon: Package },
    { value: 'document', label: t('quote.document'), icon: FileText },
  ];

  // Чипы — только маршруты, отличные от уже выбранного.
  const routeChips = recentRoutes.filter(
    (r) => r.from !== from.field.value || r.to !== to.field.value,
  );

  return (
    <Screen
      withTabBar
      padded={false}
      edges={[]}
      footer={
        // Android: таб-бар во всю ширину, и без подложки из-под краёв кнопки торчат карточки формы.
        // iOS: кнопка парит над формой, как и стеклянная капсула таб-бара под ней.
        <View
          style={[
            styles.footer,
            Platform.OS === 'android' && { backgroundColor: colors.background },
          ]}
        >
          {/* Над кнопкой, а не в конце формы: там ошибку не видно без прокрутки. */}
          <RequestError error={calc.error} />
          <Button
            title={calc.isPending ? t('quote.calculating') : t('quote.calculate')}
            loading={calc.isPending}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      <HomeScroll
        showRoute={showRoute}
        refreshControl={signedIn ? refreshControl : undefined}
        heroHeight={heroHeight}
      >
        <HomeHero onHeight={setHeroHeight} />

        <View style={styles.sheet}>
          <Text variant="title" style={styles.sheetTitle} accessibilityRole="header">
            {t('quote.title')}
          </Text>

          <View style={styles.routeGroup}>
            <RouteCard
              from={from.field.value}
              to={to.field.value}
              onChangeFrom={(v) => setValue('fromCity', v, changeOpts())}
              onChangeTo={(v) => setValue('toCity', v, changeOpts())}
              onSwap={() => {
                const { fromCity, toCity } = getValues();
                setValue('fromCity', toCity, changeOpts());
                setValue('toCity', fromCity, changeOpts());
              }}
              fromError={fieldError(t, from.fieldState.error)}
              toError={fieldError(t, to.fieldState.error)}
            />

            {routeChips.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recent}
                style={styles.recentScroll}
                accessibilityLabel={t('quote.recentRoutes')}
              >
                {routeChips.map((r) => (
                  <Chip
                    key={`${r.from}-${r.to}`}
                    height={36}
                    icon={History}
                    label={`${cityLabel(r.from, locale)} → ${cityLabel(r.to, locale)}`}
                    onPress={() => {
                      haptics.select();
                      setValue('fromCity', r.from, changeOpts());
                      setValue('toCity', r.to, changeOpts());
                    }}
                  />
                ))}
              </ScrollView>
            ) : null}
          </View>

          <View style={styles.section}>
            <Text variant="section" accessibilityRole="header">
              {t('quote.what')}
            </Text>
            <View style={styles.kinds} accessibilityRole="radiogroup">
              {kinds.map((k) => (
                <Chip
                  key={k.value}
                  variant="outline"
                  stretch
                  height={46}
                  icon={k.icon}
                  label={k.label}
                  selected={shipmentType === k.value}
                  onPress={() => {
                    if (shipmentType === k.value) return;
                    haptics.select();
                    setValue('shipmentType', k.value, changeOpts());
                  }}
                />
              ))}
            </View>
          </View>

          {isParcel ? (
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text variant="section" accessibilityRole="header">
                  {t('quote.size')}
                </Text>
                <Pressable
                  onPress={() => setMeasureOpen(true)}
                  accessibilityRole="button"
                  hitSlop={spacing.sm}
                >
                  <Text variant="label" style={[styles.link, { color: colors.link }]}>
                    {t('quote.howToMeasure')}
                  </Text>
                </Pressable>
              </View>
              <SizePresets
                value={preset}
                onSelect={(name) => {
                  const p = SIZE_PRESETS[name];
                  setCustomDims(false);
                  setValue('weightKg', p.weightKg, changeOpts());
                  setValue('widthCm', p.widthCm, changeOpts());
                  setValue('heightCm', p.heightCm, changeOpts());
                  setValue('depthCm', p.depthCm, changeOpts());
                }}
              />
              {preset ? (
                <Pressable
                  onPress={() => setCustomDims(true)}
                  accessibilityRole="button"
                  hitSlop={spacing.sm}
                  style={styles.customLink}
                >
                  <Text variant="label" style={[styles.link, { color: colors.link }]}>
                    {t('quote.customSize')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <ParcelFields form={form} showDims={isParcel && preset === null} />
        </View>
      </HomeScroll>

      <Sheet
        visible={measureOpen}
        onClose={() => setMeasureOpen(false)}
        title={t('quote.measureTitle')}
        message={t('quote.measureText')}
        closeLabel={t('common.close')}
      >
        <Button title={t('common.ok')} onPress={() => setMeasureOpen(false)} style={styles.flex} />
      </Sheet>
    </Screen>
  );
}

/** Прокрутка с отступом снизу под кнопку и таб-бар. */
function HomeScroll({
  children,
  heroHeight,
  refreshControl,
  showRoute,
}: {
  children: ReactNode;
  showRoute: number;
  /** Высота синей шапки: с карточкой посылки она вдвое выше, чем без неё. */
  heroHeight: number;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const insets = useScreenInsets();
  const safe = useSafeAreaInsets();
  const colors = useColors();
  const [scrolled, setScrolled] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (showRoute === 0) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, heroHeight - safe.top), animated: true });
    // Только по запросу: смена высоты шапки сама прокручивать не должна.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRoute]);
  const focused = useIsFocused();
  // Пока синяя шапка под статус-баром — значки светлые; прокрутили ниже — системные.
  const [overHero, setOverHero] = useState(true);
  return (
    <>
      <ScrollView
        ref={scrollRef}
        refreshControl={refreshControl}
        onScroll={(e) => {
          const { y } = e.nativeEvent.contentOffset;
          const next = y < heroHeight - safe.top;
          if (next !== overHero) setOverHero(next);
          if (y > 4 !== scrolled) setScrolled(y > 4);
        }}
        scrollEventThrottle={32}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.md }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {focused ? <StatusBar style={overHero ? 'light' : 'auto'} /> : null}
        {children}
      </ScrollView>
      {/* Подложка под часы: без неё прокрученный текст налезает на статус-бар. */}
      {scrolled ? (
        <View
          pointerEvents="none"
          style={[
            styles.statusBar,
            { height: safe.top, backgroundColor: overHero ? colors.brand : colors.background },
          ]}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  sheet: {
    paddingHorizontal: spacing.md,
    gap: spacing.lg,
  },
  sheetTitle: { paddingHorizontal: screenPadding - spacing.md },
  routeGroup: { gap: spacing.sm },
  recentScroll: { marginHorizontal: -spacing.md },
  recent: { gap: spacing.xs, paddingHorizontal: spacing.md },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  kinds: { flexDirection: 'row', gap: spacing.xs },
  link: { fontFamily: fonts.semibold, fontSize: 14 },
  customLink: {
    alignSelf: 'flex-start',
    minHeight: sizes.hitTarget - 16,
    justifyContent: 'center',
  },
  footer: {
    gap: spacing.xs,
    paddingHorizontal: screenPadding,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0 },
  flex: { flex: 1 },
});
