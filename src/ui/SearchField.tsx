import { Search } from '@/ui/icons';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useColors } from './theme';
import { fonts, glass, onDark, radii, spacing } from './tokens';

export interface SearchFieldProps extends Omit<TextInputProps, 'style'> {
  /** Подпись для диктора; на экране — placeholder. */
  label: string;
  /** На синей шапке: матовое стекло и белый текст. */
  onBrand?: boolean;
}

/** Поиск-пилюля: белая на сером фоне, высота 46, лупа слева (DESIGN-TZ 6.10). */
export function SearchField({ label, onBrand = false, ...input }: SearchFieldProps) {
  const colors = useColors();
  const muted = onBrand ? onDark.textSecondary : colors.textMuted;
  return (
    <View style={[styles.box, onBrand ? styles.onBrand : { backgroundColor: colors.card }]}>
      <Search color={muted} size={20} strokeWidth={onBrand ? 2.2 : 1.75} />
      <TextInput
        accessibilityLabel={label}
        accessibilityRole="search"
        placeholderTextColor={muted}
        selectionColor={onBrand ? onDark.text : colors.accent}
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={[styles.input, { color: onBrand ? onDark.text : colors.text }]}
        {...input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 46,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm - 2,
    paddingHorizontal: 14,
  },
  onBrand: {
    minHeight: 48,
    backgroundColor: glass.onDark.fallback,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.onDark.border,
  },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 15, paddingVertical: spacing.sm - 2 },
});
