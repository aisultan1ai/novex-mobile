import { Check } from '@/ui/icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Switch, Text, fonts, radii, sizes, spacing, useColors } from '@/ui';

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
              borderColor: error ? colors.danger : checked ? colors.accent : colors.lineStrong,
              backgroundColor: checked ? colors.accent : 'transparent',
            },
          ]}
        >
          {checked ? <Check color={colors.onPrimary} size={16} strokeWidth={3} /> : null}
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
