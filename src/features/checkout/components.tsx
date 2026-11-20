import { ArrowLeft, Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Switch, Text, fonts, radii, sizes, spacing, useColors } from '@/ui';

/** Шапка шагов оформления и оплаты: «назад», заголовок, «Шаг 2 из 4 · Получатель». */
export function FlowHeader({
  title,
  step,
  onBack,
}: {
  title: string;
  step?: string;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <View style={styles.header}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        style={styles.back}
      >
        <ArrowLeft color={colors.text} size={24} strokeWidth={1.75} />
      </Pressable>
      <View style={styles.headerText}>
        <Text variant="title" accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {step ? (
          <Text variant="label" tone="muted" numberOfLines={1}>
            {step}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Строка услуги: название, подсказка, переключатель справа (вся строка нажимается). */
export function ToggleRow({
  title,
  hint,
  value,
  onChange,
}: {
  title: string;
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={title}
      accessibilityHint={hint}
      style={[styles.toggle, { borderBottomColor: colors.line }]}
    >
      <View style={styles.toggleText} importantForAccessibility="no-hide-descendants">
        <Text variant="bodyStrong">{title}</Text>
        {hint ? (
          <Text variant="label" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={title}
        importantForAccessibility="no"
        accessibilityElementsHidden
      />
    </Pressable>
  );
}

/** Квадратный флажок с текстом — согласие на передачу данных. */
export function CheckRow({
  label,
  checked,
  onChange,
  error,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  error?: string;
}) {
  const colors = useColors();
  return (
    <View>
      <Pressable
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
        style={styles.check}
      >
        <View
          style={[
            styles.box,
            {
              borderColor: error ? colors.danger : checked ? colors.strong : colors.lineStrong,
              backgroundColor: checked ? colors.strong : 'transparent',
            },
          ]}
        >
          {checked ? <Check color={colors.onStrong} size={16} strokeWidth={3} /> : null}
        </View>
        <Text variant="label" style={styles.checkText}>
          {label}
        </Text>
      </Pressable>
      {error ? (
        <Text variant="caption" style={{ color: colors.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** Блок сводки на шаге проверки: подпись, содержимое, «Изменить». */
export function SummaryBlock({
  label,
  onEdit,
  children,
}: {
  label: string;
  onEdit?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <View style={[styles.summary, { borderBottomColor: colors.line }]}>
      <View style={styles.summaryHead}>
        <Text variant="label" tone="muted">
          {label}
        </Text>
        {onEdit ? (
          <Pressable
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel={`${t('checkout.edit')}: ${label}`}
            hitSlop={spacing.sm}
          >
            <Text variant="label" style={[styles.edit, { color: colors.link }]}>
              {t('checkout.edit')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  back: {
    width: sizes.hitTarget,
    height: sizes.hitTarget,
    marginLeft: -spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, paddingTop: 8, gap: 2 },
  toggle: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
  },
  toggleText: { flex: 1, gap: 2 },
  check: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    minHeight: sizes.hitTarget,
    paddingVertical: spacing.xs,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkText: { flex: 1, fontSize: 14, lineHeight: 20 },
  summary: { paddingVertical: spacing.sm, gap: 4, borderBottomWidth: 1 },
  summaryHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  edit: { fontFamily: fonts.semibold },
  radius: { borderRadius: radii.card },
});
