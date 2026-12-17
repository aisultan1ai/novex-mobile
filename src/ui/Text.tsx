import type { ReactNode } from 'react';
import { StyleSheet, Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { currentLocale } from '@/i18n';

import { useColors } from './theme';
import { fonts, typography, type TypographyVariant } from './tokens';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: 'default' | 'muted';
}

/** Manrope → такое же по жирности начертание Inter. */
const INTER_TWIN: Record<string, string> = {
  [fonts.display]: fonts.extrabold,
  [fonts.displaySemibold]: fonts.bold,
  [fonts.displayMedium]: fonts.semibold,
};
/** Букв нет в Manrope: система подставила бы их тонкими из своего шрифта. */
const NOT_IN_MANROPE = /[әғқңұӘҒҚҢҰ]/;
const CYRILLIC = /[Ѐ-ӿ]/;
const TENGE = '₸';

/** Текст без вложенных элементов одной строкой; иначе null — вложенные <Text> разберутся сами. */
function plainText(children: ReactNode): string | null {
  if (typeof children === 'string') return children;
  if (typeof children === 'number') return String(children);
  if (!Array.isArray(children)) return null;
  let text = '';
  for (const part of children as ReactNode[]) {
    if (part === null || part === undefined || typeof part === 'boolean') continue;
    if (typeof part !== 'string' && typeof part !== 'number') return null;
    text += part;
  }
  return text;
}

/**
 * Заголовочный Manrope не знает казахских букв и знака ₸. Казахский текст целиком рисуем Inter
 * (в нём они есть), а в ценах подменяем только сам знак — цифры остаются в Manrope.
 */
export function brandGlyphs(
  text: string,
  family: string | undefined,
): { fontFamily?: string; children: ReactNode } {
  const twin = family ? INTER_TWIN[family] : undefined;
  if (!twin) return { children: text };
  if (NOT_IN_MANROPE.test(text) || (currentLocale() === 'kk' && CYRILLIC.test(text))) {
    return { fontFamily: twin, children: text };
  }
  if (!text.includes(TENGE)) return { children: text };
  return {
    children: text.split(TENGE).flatMap((part, i) =>
      i === 0
        ? [part]
        : [
            <RNText key={i} style={{ fontFamily: twin }}>
              {TENGE}
            </RNText>,
            part,
          ],
    ),
  };
}

// Системный размер шрифта учитывается (allowFontScaling по умолчанию), вёрстка должна это выдерживать.
export function Text({ variant = 'body', tone = 'default', style, children, ...rest }: TextProps) {
  const colors = useColors();
  const text = plainText(children);
  const glyphs =
    text === null
      ? null
      : brandGlyphs(text, StyleSheet.flatten([typography[variant], style])?.fontFamily);
  return (
    <RNText
      style={[
        typography[variant],
        { color: tone === 'muted' ? colors.textMuted : colors.text },
        style,
        glyphs?.fontFamily ? { fontFamily: glyphs.fontFamily } : null,
      ]}
      {...rest}
    >
      {glyphs ? glyphs.children : children}
    </RNText>
  );
}
