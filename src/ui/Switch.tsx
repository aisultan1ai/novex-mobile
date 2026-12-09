import { Platform, Switch as RNSwitch, type SwitchProps as RNSwitchProps } from 'react-native';

import { useColors } from './theme';

export interface SwitchProps extends Omit<RNSwitchProps, 'trackColor' | 'thumbColor'> {
  accessibilityLabel: string;
}

/** Нативный переключатель: включён — navy (в тёмной теме — cyan) (DESIGN-TZ 4). */
export function Switch({ accessibilityLabel, ...rest }: SwitchProps) {
  const colors = useColors();
  return (
    <RNSwitch
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      trackColor={{ true: colors.accent, false: colors.lineStrong }}
      ios_backgroundColor={colors.lineStrong}
      // Android по умолчанию красит ползунок системным бирюзовым, а выключенный почти сливается
      // с дорожкой. Свои цвета: включён — на фоне navy/cyan, выключен — заметный серый.
      thumbColor={
        Platform.OS === 'android' ? (rest.value ? colors.onPrimary : colors.textMuted) : undefined
      }
      {...rest}
    />
  );
}
