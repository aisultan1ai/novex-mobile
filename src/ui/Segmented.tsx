import { Pressable, StyleSheet, View } from 'react-native';

import { GlassSurface } from './glass/GlassSurface';
import { Text } from './Text';
import { useColors } from './theme';
import { fonts, shadows } from './tokens';

export interface SegmentedProps<T extends string> {
  items: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}

const HEIGHT = 44;
const PAD = 4;

/**
 * Сегментный переключатель (направление E): стеклянная капсула 44 pt, выбранный сегмент —
 * чёрная пилюля с белым текстом (в тёмной теме — светлая с тёмным). Для фильтров списков.
 */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedProps<T>) {
  const colors = useColors();
  return (
    <GlassSurface style={styles.bar}>
      <View style={styles.row} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
        {items.map((item) => {
          const selected = item.value === value;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={item.label}
              onPress={() => {
                if (!selected) onChange(item.value);
              }}
              style={({ pressed }) => [
                styles.segment,
                selected && { backgroundColor: colors.card, boxShadow: shadows.raised },
                pressed && !selected && styles.pressed,
              ]}
            >
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={[
                  styles.label,
                  { color: selected ? colors.text : colors.textMuted },
                  selected && styles.labelSelected,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  bar: { height: HEIGHT, borderRadius: HEIGHT / 2 },
  row: { flex: 1, flexDirection: 'row', padding: PAD },
  segment: {
    flex: 1,
    borderRadius: (HEIGHT - PAD * 2) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  // 13 pt — чтобы казахское «Бас тартылғандар» помещалось целиком.
  label: { fontFamily: fonts.semibold, fontSize: 13 },
  labelSelected: { fontFamily: fonts.bold },
  pressed: { opacity: 0.6 },
});
