import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, X } from '@/ui/icons';
import type { ComponentRef, ReactElement, ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, useScreenInsets } from './Screen';
import { Text } from './Text';
import { FieldSurface } from './TextField';
import { BrandBackdrop, BrandPanel, GlassIconButton } from './brand';
import { useColors } from './theme';
import { fonts, onDark, screenPadding, spacing } from './tokens';

// Каркас «синих» экранов-форм (макеты F3–F5): синяя шапка со светящейся линией, стеклянная
// кнопка «назад / закрыть», заголовок белым, под ним — шаги или стеклянная карточка; содержимое —
// на белом листе, который выезжает снизу. Кнопки внизу лежат на белом, как лист.

export interface BrandFormScreenProps {
  title: string;
  subtitle?: ReactNode;
  onBack?: () => void;
  /** Крестик вместо стрелки — экран открыт модально или это первый шаг потока. */
  close?: boolean;
  /** Справа сверху: пилюля «2 из 4», стеклянная кнопка «добавить». */
  right?: ReactNode;
  /** На синем под заголовком: шкала шагов, стеклянная карточка с суммой или маршрутом. */
  hero?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  /** false — содержимое листа само прокручивается (список) или не прокручивается вовсе. */
  scroll?: boolean;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  refreshControl?: ReactElement<RefreshControlProps>;
  contentStyle?: StyleProp<ViewStyle>;
}

export function BrandFormScreen({
  title,
  subtitle,
  onBack,
  close = false,
  right,
  hero,
  footer,
  children,
  scroll = true,
  scrollRef,
  refreshControl,
  contentStyle,
}: BrandFormScreenProps) {
  const { t } = useTranslation();
  const colors = useColors();
  const focused = useIsFocused();
  const safe = useSafeAreaInsets();
  return (
    <Screen
      footer={footer ? <View style={{ backgroundColor: colors.card }}>{footer}</View> : undefined}
      padded={false}
      edges={[]}
      background={colors.brand}
    >
      {focused ? <StatusBar style="light" /> : null}
      <BrandBackdrop arcY={210} />
      <View style={[styles.top, { paddingTop: safe.top + spacing.xs }]}>
        {onBack ? (
          <GlassIconButton
            icon={close ? X : ChevronLeft}
            iconSize={close ? 20 : 24}
            strokeWidth={close ? 2.6 : 2.4}
            accessibilityLabel={close ? t('common.close') : t('common.back')}
            onPress={onBack}
          />
        ) : (
          <View style={styles.spacer} />
        )}
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      <View style={styles.heading}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {hero ? <View style={styles.hero}>{hero}</View> : null}
      <FieldSurface.Provider value={colors.card}>
        <BrandPanel style={styles.panel}>
          {scroll ? (
            <PanelScroll scrollRef={scrollRef} refreshControl={refreshControl} style={contentStyle}>
              {children}
            </PanelScroll>
          ) : (
            <View style={[styles.static, contentStyle]}>{children}</View>
          )}
        </BrandPanel>
      </FieldSurface.Provider>
    </Screen>
  );
}

function PanelScroll({
  children,
  scrollRef,
  refreshControl,
  style,
}: {
  children: ReactNode;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  refreshControl?: ReactElement<RefreshControlProps>;
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useScreenInsets();
  return (
    <ScrollView
      ref={scrollRef}
      refreshControl={refreshControl}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }, style]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

/** Шкала шагов на синем: пройденные и текущий — белые, впереди — полупрозрачные. */
export function BrandSteps({ labels, current }: { labels: string[]; current: number }) {
  const { t } = useTranslation();
  return (
    <View
      style={styles.steps}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('checkout.stepOf', { n: current, total: labels.length })}
      accessibilityValue={{ min: 1, max: labels.length, now: current }}
    >
      {labels.map((label, i) => {
        const done = i < current;
        return (
          <View key={label} style={styles.step} importantForAccessibility="no-hide-descendants">
            <View
              style={[
                styles.stepBar,
                { backgroundColor: done ? onDark.text : onDark.track },
                i === current - 1 && styles.stepGlow,
              ]}
            />
            <Text
              numberOfLines={1}
              style={[styles.stepLabel, { color: done ? onDark.text : onDark.textSecondary }]}
            >
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Синяя шапка вкладки (профиль, уведомления): заголовок 30 pt и кнопки справа, под ними — что угодно.
 * Лежит первым элементом прокрутки экрана с полями screenPadding; экран — без верхней safe area.
 */
export function BrandTabHeader({
  title,
  right,
  children,
  arcY = 200,
}: {
  title: string;
  right?: ReactNode;
  children?: ReactNode;
  arcY?: number;
}) {
  const colors = useColors();
  const safe = useSafeAreaInsets();
  return (
    <View style={[styles.tabHeader, { paddingTop: safe.top + spacing.sm }]}>
      {/* Оттяжка прокрутки вниз не открывает светлый фон над шапкой. */}
      <View style={[styles.overscroll, { backgroundColor: colors.brand }]} />
      <BrandBackdrop arcY={arcY} style={styles.tabHeaderBg} />
      <View style={styles.tabHeaderTop}>
        <Text style={styles.tabTitle} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {children}
    </View>
  );
}

/** Крупная сумма на синем: «К оплате · 41 200 ₸». */
export function BrandAmount({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.amount} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.amountLabel}>{label}</Text>
      <Text style={styles.amountValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

/** Стеклянная карточка на синем: маршрут с ценой, назначение платежа, предложение пушей. */
export function GlassCard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.glass, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  spacer: { width: 44, height: 44 },
  right: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  heading: { paddingHorizontal: spacing.lg, marginTop: spacing.md },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.7,
    color: onDark.text,
  },
  subtitle: {
    marginTop: spacing.xs,
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 21,
    color: onDark.textSecondary,
  },
  hero: { paddingHorizontal: spacing.md, marginTop: spacing.md },
  panel: { flex: 1, marginTop: spacing.lg },
  content: { gap: spacing.md, paddingHorizontal: 20, paddingTop: spacing.lg },
  static: { flex: 1, paddingHorizontal: 20, paddingTop: spacing.lg },
  steps: { flexDirection: 'row', gap: 6, paddingHorizontal: spacing.xs },
  step: { flex: 1, gap: 6 },
  stepBar: { height: 5, borderRadius: 3 },
  stepGlow: { boxShadow: '0 0 10px rgba(255,255,255,0.7)' },
  stepLabel: { fontFamily: fonts.bold, fontSize: 12 },
  tabHeader: {
    marginHorizontal: -screenPadding,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.md,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
  },
  overscroll: { position: 'absolute', left: 0, right: 0, top: -1000, height: 1000 },
  tabHeaderBg: { borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  tabHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    gap: spacing.sm,
  },
  tabTitle: {
    flexShrink: 1,
    paddingLeft: spacing.xxs,
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: onDark.text,
  },
  amount: { paddingHorizontal: spacing.xs },
  amountLabel: { fontFamily: fonts.bold, fontSize: 14, color: onDark.textSecondary },
  amountValue: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 50,
    letterSpacing: -1.2,
    color: onDark.text,
    fontVariant: ['tabular-nums'],
  },
  glass: {
    borderRadius: 24,
    padding: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
  },
});
