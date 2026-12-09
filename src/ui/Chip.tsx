import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { Text } from './Text';
import { useColors } from './theme';
import { fonts, radii, sizes, spacing } from './tokens';

export interface ChipProps {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  selected?: boolean;
  /**
   * filter — фон subtle (фильтры заказов, «Прочитать все»);
   * outline — белая с рамкой (тип отправления, сортировка). Выбранная — navy с белым текстом.
   */
  variant?: 'filter' | 'outline';
  /** Растянуть на всю ширину ячейки сетки. */
  stretch?: boolean;
  /** Высота пилюли: 38–46 pt. */
  height?: number;
  accessibilityHint?: string;
}

/**
 * Чип-пилюля — одинаковый на iOS и Android (DESIGN.md): выбранный — navy с белым текстом.
 * Область нажатия добирается hitSlop до 44 / 48.
 */
export function Chip({
  label,
  onPress,
  icon: Icon,
  selected = false,
  variant = 'filter',
  stretch = false,
  height = 40,
  accessibilityHint,
}: ChipProps) {
  const colors = useColors();

  // Выбранное — светло-синяя подложка с синей рамкой (макеты F).
  const bg = selected ? colors.selectedFill : variant === 'outline' ? colors.card : colors.subtle;
  const fg = selected ? colors.onSelected : colors.text;
  const border = selected ? colors.accent : variant === 'outline' ? colors.line : 'transparent';
  const chipHeight = height;
  const ShownIcon = Icon;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      hitSlop={Math.max(0, (sizes.hitTarget - chipHeight) / 2)}
      style={({ pressed }) => [
        styles.chip,
        {
          height: chipHeight,
          borderRadius: radii.pill,
          backgroundColor: bg,
          borderColor: border,
        },
        stretch && styles.stretch,
        pressed && styles.pressed,
      ]}
    >
      {ShownIcon ? <ShownIcon color={fg} size={18} strokeWidth={1.75} /> : null}
      <Text variant="label" numberOfLines={1} style={[styles.label, { color: fg }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
  },
  stretch: { flex: 1, paddingHorizontal: spacing.xs },
  label: { fontFamily: fonts.semibold, fontSize: 14, flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
