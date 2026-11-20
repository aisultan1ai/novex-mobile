import { useRouter } from 'expo-router';
import { ArrowLeft, Bell, FileText, Globe, Moon, Package } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TariffCard } from '@/features/quote/components/TariffCard';
import type { RateQuote } from '@/features/quote/tariffs';
import { useSettingsStore } from '@/store/settings';
import {
  BottomBar,
  Button,
  CarrierLogo,
  Chip,
  ListGroup,
  ListRow,
  RouteCodes,
  Screen,
  SearchField,
  SelectableCard,
  Sheet,
  Skeleton,
  StatTile,
  StateView,
  StatusDot,
  Switch,
  Text,
  TextField,
  TicketCard,
  Timeline,
  Wordmark,
  darkColors,
  fonts,
  lightColors,
  radii,
  screenPadding,
  shadows,
  sizes,
  spacing,
  typography,
  useColors,
  useIsDark,
  useScreenInsets,
  type ColorScheme,
  type TypographyVariant,
} from '@/ui';

type Section = 'colors' | 'type' | 'layout' | 'controls' | 'cards' | 'states';
const SECTIONS: Section[] = ['colors', 'type', 'layout', 'controls', 'cards', 'states'];

/**
 * Каталог дизайн-системы (только development и staging): токены и все компоненты src/ui
 * в живом виде и во всех состояниях. Тема и язык переключаются прямо здесь — так видно тёмную тему
 * и казахские переносы. Тексты образцов — настоящие строки приложения из i18n.
 */
export function DesignSystemScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const isDark = useIsDark();
  const setTheme = useSettingsStore((s) => s.setTheme);
  const locale = i18n.language === 'kk' ? 'kk' : 'ru';
  const setLocale = useSettingsStore((s) => s.setLocale);
  const [section, setSection] = useState<Section>('colors');

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={styles.back}
        >
          <ArrowLeft color={colors.text} size={24} strokeWidth={1.75} />
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {t('designSystem.title')}
        </Text>
        <Pressable
          onPress={() => setTheme(isDark ? 'light' : 'dark')}
          accessibilityRole="switch"
          accessibilityState={{ checked: isDark }}
          accessibilityLabel={t('profile.darkTheme')}
          style={[styles.headerButton, { backgroundColor: colors.subtle }]}
        >
          <Moon color={colors.text} size={20} strokeWidth={1.75} />
        </Pressable>
        <Pressable
          onPress={() => setLocale(locale === 'kk' ? 'ru' : 'kk')}
          accessibilityRole="button"
          accessibilityLabel={t('profile.language')}
          style={[styles.headerButton, styles.lang, { backgroundColor: colors.subtle }]}
        >
          <Globe color={colors.text} size={18} strokeWidth={1.75} />
          <Text style={styles.langText}>{locale === 'kk' ? 'KK' : 'RU'}</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabs}
        accessibilityRole="tablist"
      >
        {SECTIONS.map((s) => (
          <Chip
            key={s}
            height={36}
            label={t(`designSystem.sections.${s}`)}
            selected={section === s}
            onPress={() => setSection(s)}
          />
        ))}
      </ScrollView>

      <CatalogScroll>
        {section === 'colors' ? <ColorsSection /> : null}
        {section === 'type' ? <TypeSection /> : null}
        {section === 'layout' ? <LayoutSection /> : null}
        {section === 'controls' ? <ControlsSection /> : null}
        {section === 'cards' ? <CardsSection /> : null}
        {section === 'states' ? <StatesSection /> : null}
      </CatalogScroll>
    </Screen>
  );
}

/* ─── Цвета ──────────────────────────────────────────────────────────────── */

const COLOR_GROUPS: { title: string; keys: (keyof Omit<ColorScheme, 'status'>)[] }[] = [
  { title: 'surface', keys: ['background', 'card', 'subtle', 'line', 'lineStrong', 'divider'] },
  { title: 'text', keys: ['text', 'textMuted', 'textSubtle', 'icon', 'iconInactive', 'link'] },
  {
    title: 'accent',
    keys: ['primary', 'primaryPressed', 'onPrimary', 'strong', 'onStrong', 'accent', 'accentTint'],
  },
  { title: 'brand', keys: ['brand', 'brandRaised', 'brandLine', 'onBrand', 'onBrandMuted'] },
  { title: 'feedback', keys: ['danger', 'dangerTint', 'successTint', 'warmTint', 'mapBackground'] },
];

function ColorsSection() {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <>
      <Block title={t('designSystem.brandZone')}>
        <View style={[styles.brandZone, { backgroundColor: colors.brand }]}>
          <Wordmark size={22} onDark />
          <Text style={[styles.brandHello, { color: colors.onBrand }]}>{t('home.evening')}</Text>
          <View style={[styles.brandCard, { backgroundColor: colors.brandRaised }]}>
            <RouteCodes from="Алматы" to="Астана" size="md" arrow onBrand />
            <StatusDot status="in_transit" meta="22 ноября" onBrand />
          </View>
        </View>
      </Block>

      {COLOR_GROUPS.map((group) => (
        <Block key={group.title} title={group.title}>
          <View style={styles.swatches}>
            {group.keys.map((key) => (
              <Swatch key={key} name={key} value={colors[key]} />
            ))}
          </View>
        </Block>
      ))}

      <Block title="status">
        <View style={styles.swatches}>
          {(Object.keys(colors.status) as (keyof ColorScheme['status'])[]).map((key) => (
            <Swatch key={key} name={key} value={colors.status[key]} />
          ))}
        </View>
      </Block>

      <Block title={t('designSystem.bothThemes')}>
        <View style={styles.themes}>
          {[lightColors, darkColors].map((c, i) => (
            <View
              key={i}
              style={[styles.themeCard, { backgroundColor: c.background, borderColor: c.line }]}
            >
              <Text style={[styles.themeText, { color: c.text }]}>Aa</Text>
              <Text variant="caption" style={{ color: c.textMuted }}>
                {i === 0 ? 'light' : 'dark'}
              </Text>
              <View style={[styles.themePill, { backgroundColor: c.primary }]} />
              <View style={[styles.themePill, { backgroundColor: c.strong }]} />
            </View>
          ))}
        </View>
      </Block>
    </>
  );
}

function Swatch({ name, value }: { name: string; value: string }) {
  const colors = useColors();
  return (
    <View style={styles.swatch} accessible accessibilityLabel={`${name} ${value}`}>
      <View style={[styles.chip, { backgroundColor: value, borderColor: colors.line }]} />
      <Text style={styles.swatchName} numberOfLines={1}>
        {name}
      </Text>
      <Text variant="caption" tone="muted" numberOfLines={1} selectable>
        {value}
      </Text>
    </View>
  );
}

/* ─── Типографика ────────────────────────────────────────────────────────── */

const TYPE_SAMPLES: { variant: TypographyVariant; key: string }[] = [
  { variant: 'hero', key: 'success.title' },
  { variant: 'largeTitle', key: 'tabs.orders' },
  { variant: 'title', key: 'quote.title' },
  { variant: 'section', key: 'quote.what' },
  { variant: 'body', key: 'orders.emptyText' },
  { variant: 'bodyStrong', key: 'checkout.steps.recipient' },
  { variant: 'label', key: 'checkout.taxIdHint' },
  { variant: 'caption', key: 'tariffs.cheapest' },
  { variant: 'overline', key: 'statusGroup.inTransit' },
];

function TypeSection() {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <>
      {TYPE_SAMPLES.map(({ variant, key }) => {
        const v = typography[variant];
        return (
          <View key={variant} style={[styles.typeRow, { borderBottomColor: colors.line }]}>
            <Text variant="caption" tone="muted">
              {variant} · {v.fontFamily.replace(/_/g, ' ')} · {v.fontSize}/{v.lineHeight}
            </Text>
            <Text
              variant={variant}
              style={variant === 'overline' ? styles.upper : undefined}
              numberOfLines={3}
            >
              {t(key as never)}
            </Text>
          </View>
        );
      })}
      <Block title={t('designSystem.numbers')}>
        <RouteCodes from="Алматы" to="Астана" size="sm" />
        <RouteCodes from="Шымкент" to="Караганда" size="md" arrow />
        <RouteCodes from="Актобе" to="Атырау" size="lg" arrow showCities />
        <View style={styles.prices}>
          <Text variant="price" style={{ color: colors.strong }}>
            4 890 ₸
          </Text>
          <Text variant="priceLarge" style={{ color: colors.strong }}>
            12 450 ₸
          </Text>
        </View>
      </Block>
    </>
  );
}

/* ─── Сетка ──────────────────────────────────────────────────────────────── */

function LayoutSection() {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <>
      <Block title="spacing">
        {(Object.entries(spacing) as [string, number][]).map(([name, value]) => (
          <View key={name} style={styles.spaceRow}>
            <Text style={styles.tokenName}>{name}</Text>
            <View style={[styles.spaceBar, { width: value * 3, backgroundColor: colors.accent }]} />
            <Text variant="caption" tone="muted">
              {value}
            </Text>
          </View>
        ))}
        <Text variant="caption" tone="muted">
          screenPadding {screenPadding} · hitTarget {sizes.hitTarget} · button {sizes.buttonHeight}
        </Text>
      </Block>

      <Block title="radii">
        <View style={styles.swatches}>
          {(Object.entries(radii) as [string, number][]).map(([name, value]) => (
            <View key={name} style={styles.swatch}>
              <View
                style={[
                  styles.radiusBox,
                  {
                    borderRadius: Math.min(value, 28),
                    borderColor: colors.strong,
                    backgroundColor: colors.subtle,
                  },
                ]}
              />
              <Text style={styles.swatchName}>{name}</Text>
              <Text variant="caption" tone="muted">
                {value}
              </Text>
            </View>
          ))}
        </View>
      </Block>

      <Block title="shadows">
        <View style={styles.swatches}>
          {(['ticket', 'button', 'floating', 'sheet'] as const).map((name) => (
            <View key={name} style={styles.swatch}>
              <View
                style={[
                  styles.shadowBox,
                  { backgroundColor: colors.card, boxShadow: shadows[name] },
                ]}
              />
              <Text style={styles.swatchName}>{name}</Text>
            </View>
          ))}
        </View>
      </Block>

      <Text variant="label" tone="muted">
        {t('designSystem.layoutNote')}
      </Text>
    </>
  );
}

/* ─── Кнопки и поля ──────────────────────────────────────────────────────── */

function ControlsSection() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<'parcel' | 'document'>('parcel');
  const [filter, setFilter] = useState(0);
  const [on, setOn] = useState(true);
  const [text, setText] = useState('Айгерим Сапарова');
  const noop = () => undefined;

  return (
    <>
      <Block title="Button">
        <Button title={t('quote.calculate')} onPress={noop} />
        <Button title={t('checkout.next')} variant="secondary" onPress={noop} />
        <Button title={t('profile.logout')} variant="destructive" onPress={noop} />
        <Button title={t('orders.haveTrackNumber')} variant="ghost" onPress={noop} />
        <Button title={t('success.track')} size="large" icon={Package} onPress={noop} />
        <View style={styles.row}>
          <Button title={t('quote.calculating')} loading onPress={noop} style={styles.flex} />
          <Button title={t('tariffs.checkout')} disabled onPress={noop} style={styles.flex} />
        </View>
      </Block>

      <Block title="Chip">
        <View style={styles.row}>
          {(['parcel', 'document'] as const).map((k) => (
            <Chip
              key={k}
              variant="outline"
              stretch
              height={46}
              icon={k === 'parcel' ? Package : FileText}
              label={t(`quote.${k}`)}
              selected={kind === k}
              onPress={() => setKind(k)}
            />
          ))}
        </View>
        <View style={styles.wrap}>
          {[
            t('orders.filters.active'),
            t('orders.filters.delivered'),
            t('orders.filters.cancelled'),
          ].map((label, i) => (
            <Chip
              key={label}
              height={38}
              label={label}
              selected={filter === i}
              onPress={() => setFilter(i)}
            />
          ))}
        </View>
      </Block>

      <Block title="TextField">
        <TextField label={t('checkout.fullName')} value={text} onChangeText={setText} />
        <TextField
          label={t('checkout.taxId')}
          value=""
          hint={t('checkout.taxIdHint')}
          keyboardType="number-pad"
        />
        <TextField label={t('checkout.phone')} value="123" error={t('validation.phone')} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField variant="filled" label={t('quote.weight')} value="3,5" />
          </View>
          <View style={styles.flex}>
            <TextField variant="filled" label={t('quote.quantity')} value="1" />
          </View>
        </View>
        <SearchField label={t('orders.search')} placeholder={t('orders.search')} />
      </Block>

      <Block title="Switch · ListGroup">
        <ListGroup>
          <ListRow
            icon={Moon}
            title={t('profile.darkTheme')}
            right={
              <Switch
                accessibilityLabel={t('profile.darkTheme')}
                value={on}
                onValueChange={setOn}
              />
            }
          />
          <ListRow icon={Globe} title={t('profile.language')} value="Русский" onPress={noop} />
          <ListRow icon={Bell} title={t('tabs.notifications')} onPress={noop} />
        </ListGroup>
      </Block>
    </>
  );
}

/* ─── Карточки ───────────────────────────────────────────────────────────── */

const QUOTES = [
  {
    id: 1,
    carrier_code: 'CSE',
    carrier_name: 'CSE',
    tariff_name: 'Экспресс',
    price: '4890.00',
    eta_days_min: 1,
    eta_days_max: 2,
  },
  {
    id: 2,
    carrier_code: 'AZM',
    carrier_name: 'Azimuth',
    tariff_name: 'Стандарт',
    price: '3650.00',
    eta_days_min: 3,
    eta_days_max: 5,
  },
] as unknown as RateQuote[];

function CardsSection() {
  const { t } = useTranslation();
  const [tariff, setTariff] = useState(1);
  const [size, setSize] = useState(1);
  const noop = () => undefined;

  return (
    <>
      <Block title="TariffCard">
        <TariffCard
          quote={QUOTES[0]!}
          badges={{ cheapest: false, fastest: true }}
          selected={tariff === 1}
          onSelect={() => setTariff(1)}
        />
        <TariffCard
          quote={QUOTES[1]!}
          badges={{ cheapest: true, fastest: false }}
          selected={tariff === 2}
          onSelect={() => setTariff(2)}
        />
      </Block>

      <Block title="SelectableCard">
        <View style={styles.row}>
          {['S', 'M', 'L'].map((name, i) => (
            <SelectableCard
              key={name}
              selected={size === i}
              onPress={() => setSize(i)}
              accessibilityLabel={name}
              style={styles.sizeCard}
            >
              <Text style={styles.sizeName}>{name}</Text>
              <Text variant="caption" tone="muted">
                {t('quote.presetLimit', { kg: [1, 5, 15][i] })}
              </Text>
            </SelectableCard>
          ))}
        </View>
      </Block>

      <Block title="TicketCard">
        <TicketCard
          from="Алматы"
          to="Астана"
          citiesLabel="Алматы → Астана"
          status="in_transit"
          date="22 ноября"
          carrierCode="CSE"
          carrierName="CSE"
          price="4 890 ₸"
          onPress={noop}
          accessibilityLabel="Алматы — Астана"
        />
      </Block>

      <Block title="StatusDot">
        {['draft', 'awaiting_payment', 'in_transit', 'delivery_failed', 'delivered'].map((s) => (
          <StatusDot key={s} status={s} meta={s} />
        ))}
      </Block>

      <Block title="StatTile · CarrierLogo">
        <View style={styles.row}>
          <StatTile label={t('tracking.trackNumber')} value="CSE-7K2M9QX4A1BZ" />
          <StatTile label={t('profile.debt')} value="120 000 ₸" tone="strong" />
        </View>
        <View style={styles.row}>
          <CarrierLogo code="CSE" name="CSE" />
          <CarrierLogo code="EXL" name="Exline" />
          <CarrierLogo code="AZM" name="Azimuth" />
          <CarrierLogo code="XYZ" name="Kazpost" />
        </View>
      </Block>

      <Block title="Timeline">
        <Timeline
          items={[
            {
              key: '3',
              title: t('orderStatus.in_transit'),
              meta: 'Караганда · 14:20',
              current: true,
            },
            { key: '2', title: t('orderStatus.picked_up'), meta: 'Алматы · вчера' },
            { key: '1', title: t('orderStatus.paid'), meta: '19 ноября' },
          ]}
        />
      </Block>
    </>
  );
}

/* ─── Состояния ──────────────────────────────────────────────────────────── */

function StatesSection() {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState(false);
  const [price, setPrice] = useState(4890);

  return (
    <>
      <Block title="Skeleton">
        <Skeleton height={118} radius={radii.card} />
        <Skeleton width="60%" height={18} />
      </Block>

      <Block title="StateView">
        <StateView kind="empty" title={t('tariffs.empty')} text={t('tariffs.emptyText')} />
        <StateView kind="error" error={new Error('')} onRetry={() => undefined} />
      </Block>

      <Block title="BottomBar">
        <View style={styles.bar}>
          <BottomBar
            totalLabel={t('tariffs.total')}
            total={`${price.toLocaleString('ru-RU').replace(/,/g, ' ')} ₸`}
            progress={0.55}
            cta={{ title: t('checkout.next'), onPress: () => setPrice((p) => p + 350) }}
          />
        </View>
        <Text variant="caption" tone="muted">
          {t('designSystem.bottomBarNote')}
        </Text>
      </Block>

      <Block title="Sheet">
        <Button title={t('profile.logout')} variant="destructive" onPress={() => setSheet(true)} />
      </Block>

      <Sheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title={t('payment.contractConfirmTitle')}
        message={t('payment.contractConfirmText', { number: 'Д-15' })}
        closeLabel={t('common.close')}
      >
        <Button
          variant="secondary"
          title={t('common.cancel')}
          onPress={() => setSheet(false)}
          style={styles.flex}
        />
        <Button title={t('common.ok')} onPress={() => setSheet(false)} style={styles.flex} />
      </Sheet>
    </>
  );
}

/* ─── Общее ──────────────────────────────────────────────────────────────── */

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.block}>
      <Text variant="overline" tone="muted" style={styles.upper} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function CatalogScroll({ children }: { children: ReactNode }) {
  const insets = useScreenInsets();
  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: screenPadding,
    paddingVertical: spacing.xs,
  },
  back: {
    width: sizes.hitTarget,
    height: sizes.hitTarget,
    marginLeft: -spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButton: {
    minWidth: sizes.hitTarget,
    height: sizes.hitTarget,
    borderRadius: sizes.hitTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lang: { flexDirection: 'row', gap: 4, paddingHorizontal: spacing.sm },
  langText: { fontFamily: fonts.semibold, fontSize: 13 },
  tabsScroll: { flexGrow: 0 },
  tabs: { gap: spacing.xs, paddingHorizontal: screenPadding, paddingBottom: spacing.sm },
  content: { paddingHorizontal: screenPadding, gap: spacing.xl, paddingTop: spacing.xs },
  block: { gap: spacing.sm },
  upper: { textTransform: 'uppercase' },
  row: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: { width: 96, gap: 2 },
  chip: { height: 56, borderRadius: radii.tile, borderWidth: StyleSheet.hairlineWidth },
  swatchName: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, marginTop: 4 },
  brandZone: { borderRadius: radii.card, padding: spacing.md, gap: spacing.sm },
  brandHello: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30 },
  brandCard: { borderRadius: radii.tile, padding: spacing.md, gap: spacing.sm },
  themes: { flexDirection: 'row', gap: spacing.sm },
  themeCard: {
    flex: 1,
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.xs,
  },
  themeText: { fontFamily: fonts.display, fontSize: 28 },
  themePill: { height: 10, borderRadius: 5 },
  typeRow: { gap: 4, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  prices: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  spaceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tokenName: { width: 40, fontFamily: fonts.semibold, fontSize: 13 },
  spaceBar: { height: 12, borderRadius: 3 },
  radiusBox: { height: 56, borderWidth: 1.5 },
  shadowBox: { height: 56, borderRadius: radii.tile, margin: 4 },
  sizeCard: { flex: 1, padding: spacing.sm, minHeight: 80, justifyContent: 'space-between' },
  sizeName: { fontFamily: fonts.display, fontSize: 17 },
  bar: { borderRadius: radii.card, overflow: 'hidden' },
});
