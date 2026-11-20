import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { SelectableCard, Text, fonts, radii, spacing } from '@/ui';
import { IsoBox } from '@/ui/illustrations';

import { SIZE_PRESETS, type SizePreset } from '../quoteForm';

// Размер коробки на иллюстрации — из макета iOS-Home.
const BOX: Record<SizePreset, { w: number; h: number }> = {
  S: { w: 22, h: 16 },
  M: { w: 30, h: 22 },
  L: { w: 38, h: 29 },
};

export interface SizePresetsProps {
  value: SizePreset | null;
  onSelect: (preset: SizePreset) => void;
}

/**
 * Размеры S / M / L: карточки выбора 100 pt с изометрической коробкой (верхняя грань cyan
 * у выбранной) — одинаково на iOS и Android (DESIGN.md).
 */
export function SizePresets({ value, onSelect }: SizePresetsProps) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('quote.size')} style={styles.row}>
      {(Object.keys(SIZE_PRESETS) as SizePreset[]).map((name) => {
        const selected = value === name;
        const caption = t('quote.presetLimit', { kg: SIZE_PRESETS[name].limitKg });
        return (
          <SelectableCard
            key={name}
            selected={selected}
            radius={radii.card}
            checkSize={20}
            accessibilityLabel={`${name}, ${caption}`}
            onPress={() => {
              if (selected) return;
              haptics.select();
              onSelect(name);
            }}
            style={styles.card}
          >
            <IsoBox w={BOX[name].w} h={BOX[name].h} selected={selected} />
            <View>
              <Text style={styles.name}>{name}</Text>
              <Text variant="caption" tone="muted" numberOfLines={2}>
                {caption}
              </Text>
            </View>
          </SelectableCard>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xs },
  card: { flex: 1, padding: spacing.sm, minHeight: 100, justifyContent: 'space-between' },
  name: { fontFamily: fonts.display, fontSize: 17, lineHeight: 21 },
});
