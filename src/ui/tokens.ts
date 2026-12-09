import { Platform } from 'react-native';

// Единственный источник цветов, шрифтов, отступов и анимаций (ТЗ 4, правило 3; DESIGN.md).
//
// Направление E (макеты F): светлый фон и белые контейнеры с мягкой тенью, королевский синий —
// главные кнопки, выбранное, фирменные шапки (градиент со светящейся линией); стекло — навигация.
// Цвета логотипа (navy, cyan, steel) не меняются. Абрикос — только иллюстрации.

const brand = {
  /** Логотип: знак и словесный знак — не меняются вместе с интерфейсом. */
  navy: '#0B2545',
  cyan: '#22C9E0',
  steel: '#3E6E8A',
  /** Интерфейс (направление E): почти чёрный «вес», королевский синий — фирменная карточка. */
  ink: '#0B0B14',
  royal: '#2F54C8',
  royalRaised: '#4362CC',
  /** Верх градиента кнопок и шапок. */
  royalLight: '#4A6BDB',
  /** Низ градиента шапок. */
  royalDeep: '#2547B3',
  white: '#FFFFFF',
  apricot: '#F4B183',
  apricotSoft: '#FCE6D4',
} as const;

/** Цвета знака Novex — одинаковые в обеих темах. */
export const logoColors = { node: brand.cyan, branch: brand.steel, wordmark: brand.navy } as const;

/** Заливки иллюстраций онбординга — одинаковы в обеих темах; линии и «бумага» берутся из темы. */
export const illustration = {
  apricot: brand.apricot,
  apricotSoft: brand.apricotSoft,
  cyan: brand.cyan,
} as const;

const status = {
  neutral: '#8FA3B2',
  transit: '#F5A623',
  danger: '#E24B4A',
  success: '#12B886',
} as const;

export interface ColorScheme {
  /** Фон экранов. */
  background: string;
  card: string;
  /** Поле поиска, блок маршрута, вторичные кнопки, сгруппированные списки, плитки. */
  subtle: string;
  text: string;
  /** Вторичный текст, контраст ≥ 4.5:1 на background и subtle. */
  textMuted: string;
  /** Шевроны, пунктиры — не для текста мельче 18 pt. */
  textSubtle: string;
  /** Вторичные иконки. */
  icon: string;
  /** Неактивные иконки таб-бара. */
  iconInactive: string;
  line: string;
  /** Рамки полей Android, пунктир билета. */
  lineStrong: string;
  /** Разделители строк в сгруппированных списках. */
  divider: string;
  /** Пунктир таймлайна. */
  dashed: string;
  /** Главная кнопка (CTA) — королевский синий с градиентом и свечением. */
  primary: string;
  primaryPressed: string;
  /** Верх градиента главной кнопки. */
  primaryTop: string;
  /** Свечение под главной кнопкой. */
  primaryGlow: string;
  onPrimary: string;
  /** «Вес» интерфейса: активная вкладка, цены, выбранный чип. Navy; в тёмной теме — почти белый. */
  strong: string;
  onStrong: string;
  /** Рамка и галочка выбранного элемента. */
  accent: string;
  accentGlow: string;
  /** Круги иконок уведомлений, подложка бейджа «Дешевле всех». */
  accentTint: string;
  accentTintStrong: string;
  /** Подложка выбранного: активная вкладка, выбранный чип, вторичная кнопка (светло-синяя). */
  selectedFill: string;
  /** Текст и иконки на selectedFill. */
  onSelected: string;
  /** Тёплая подложка: круг за сценой онбординга. */
  warmTint: string;
  /** Подложки кругов уведомлений: проблема / доставлено. */
  dangerTint: string;
  successTint: string;
  mapBackground: string;
  /** Фирменная зона: шапка главной, карточка активной посылки. */
  brand: string;
  /** Карточки и поля внутри фирменной зоны. */
  brandRaised: string;
  brandLine: string;
  onBrand: string;
  /** Вторичный текст на brand и brandRaised — контраст ≥ 4.5:1. */
  onBrandMuted: string;
  /** Ссылки и текстовые действия («Как измерить», «Свои габариты»). */
  link: string;
  /** Текст деструктивных действий («Выйти»). */
  danger: string;
  status: typeof status;
}

// Светлая тема E: серый фон, белые контейнеры, чёрные главные кнопки и выбранные элементы,
// королевский синий — только фирменная зона (карточка активной посылки, шапка трекинга) и ссылки.
export const lightColors: ColorScheme = {
  background: '#F4F5F8',
  card: brand.white,
  subtle: '#EDEFF3',
  text: brand.ink,
  textMuted: '#5C5F6A',
  textSubtle: '#8E9099',
  icon: '#3A3D47',
  iconInactive: '#5C5F6A',
  line: '#E3E5EA',
  lineStrong: '#D3D6DD',
  divider: 'rgba(11,11,20,0.07)',
  dashed: '#C3C6CE',
  primary: brand.royal,
  primaryPressed: '#2547B3',
  primaryTop: brand.royalLight,
  primaryGlow: 'rgba(47,84,200,0.32)',
  onPrimary: brand.white,
  strong: brand.ink,
  onStrong: brand.white,
  accent: brand.royal,
  accentGlow: 'rgba(47,84,200,0.18)',
  accentTint: 'rgba(47,84,200,0.10)',
  accentTintStrong: 'rgba(47,84,200,0.18)',
  selectedFill: '#EBF0FE',
  onSelected: brand.royal,
  warmTint: brand.apricotSoft,
  dangerTint: 'rgba(226,75,74,0.12)',
  successTint: 'rgba(18,184,134,0.14)',
  mapBackground: '#16295F',
  brand: brand.royal,
  brandRaised: brand.royalRaised,
  brandLine: 'rgba(255,255,255,0.28)',
  onBrand: brand.white,
  onBrandMuted: '#EEF2FD',
  link: brand.royal,
  danger: '#B3302F',
  status,
};

// Тёмная тема E: почти чёрный фон, графитовые контейнеры, «вес» — почти белый.
// Фирменная карточка остаётся королевской синей. Контраст пар проверяет __tests__/tokens.test.ts.
export const darkColors: ColorScheme = {
  background: '#0E0F12',
  card: '#1A1B20',
  subtle: '#24262C',
  text: '#F2F3F5',
  textMuted: '#9EA1AA',
  textSubtle: '#6E717A',
  icon: '#C9CCD4',
  iconInactive: '#9EA1AA',
  line: '#2A2C33',
  lineStrong: '#3A3D45',
  divider: 'rgba(255,255,255,0.08)',
  dashed: '#3A3D45',
  primary: '#3A5FD6',
  primaryPressed: '#2F54C8',
  primaryTop: '#5476E3',
  primaryGlow: 'rgba(84,118,227,0.35)',
  onPrimary: brand.white,
  strong: '#F2F3F5',
  onStrong: brand.ink,
  accent: '#7C9BF5',
  accentGlow: 'rgba(124,155,245,0.2)',
  accentTint: 'rgba(124,155,245,0.16)',
  accentTintStrong: 'rgba(124,155,245,0.26)',
  selectedFill: 'rgba(124,155,245,0.18)',
  onSelected: '#B9CBFA',
  warmTint: 'rgba(244,177,131,0.18)',
  dangerTint: 'rgba(226,75,74,0.18)',
  successTint: 'rgba(18,184,134,0.2)',
  mapBackground: '#122152',
  brand: brand.royal,
  brandRaised: brand.royalRaised,
  brandLine: 'rgba(255,255,255,0.24)',
  onBrand: brand.white,
  onBrandMuted: '#EEF2FD',
  link: '#9DB4F7',
  danger: '#F07A79',
  status,
};

/**
 * Стекло. iOS 26+ — нативное Liquid Glass (expo-glass-effect); старше — BlurView; Android и
 * «Уменьшить прозрачность» — полупрозрачная заливка fallback.
 */
export const glass = {
  light: {
    tint: 'light',
    intensity: 60,
    fallback: 'rgba(255,255,255,0.92)',
    overlay: 'rgba(255,255,255,0.55)',
    border: 'rgba(11,11,20,0.06)',
  },
  dark: {
    tint: 'dark',
    intensity: 60,
    fallback: 'rgba(40,42,50,0.94)',
    overlay: 'rgba(40,42,50,0.55)',
    border: 'rgba(255,255,255,0.14)',
  },
  /** Поверх королевской синей зоны: белое матовое стекло. */
  onDark: {
    tint: 'light',
    intensity: 30,
    fallback: 'rgba(255,255,255,0.16)',
    overlay: 'rgba(255,255,255,0.16)',
    border: 'rgba(255,255,255,0.28)',
  },
  /** Затемнение под нижним листом. */
  scrim: 'rgba(11,11,20,0.32)',
} as const;

/** Экран камеры (сканер): чёрный фон под превью и полупрозрачные круглые кнопки. */
export const camera = {
  background: '#000000',
  text: '#FFFFFF',
  button: 'rgba(0,0,0,0.45)',
  /** Светящаяся линия сканирования в рамке. */
  scanLine: '#8FA8FF',
  scanGlow: 'rgba(120,150,255,0.8)',
  /** Затемнение вокруг рамки. */
  dim: 'rgba(0,0,0,0.35)',
} as const;

/** Градиент фирменных шапок (вход, посылки, трекинг): светлее в правом верхнем углу. */
export const brandGradient = {
  light: brand.royalLight,
  mid: brand.royal,
  deep: brand.royalDeep,
} as const;

/** Онбординг: фон студийных фото и тень под верхней панелью. */
export const onboarding = { backdrop: '#2A49BE', shade: '#101E5A' } as const;

/** Текст и линии на тёмно-синем фоне (схема трекинга, онбординг) — одинаковы в обеих темах. */
export const onDark = {
  text: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.82)',
  track: 'rgba(255,255,255,0.3)',
} as const;

export type GlassVariant = 'light' | 'dark' | 'onDark';

export const fonts = {
  // Inter — весь интерфейс. Manrope (геометричный) — заголовки, цены, коды и цифры.
  // Space Grotesk — только словесный знак.
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
  display: 'Manrope_800ExtraBold',
  displaySemibold: 'Manrope_700Bold',
  displayMedium: 'Manrope_600SemiBold',
  wordmark: 'SpaceGrotesk_700Bold',
} as const;

/** Трекинг в pt из em: letterSpacing = fontSize × em. */
const track = (fontSize: number, em: number) => Math.round(fontSize * em * 100) / 100;

/** Цифры одной ширины — цены и суммы не «прыгают» при пересчёте. */
const tabular = { fontVariant: ['tabular-nums' as const] };

export const typography = {
  /** Заголовки вкладок. */
  largeTitle: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: track(34, -0.015),
  },
  /** Онбординг, «Заказ оформлен», приветствие на главной. */
  hero: {
    fontFamily: fonts.display,
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: track(38, -0.03),
  },
  /** Коды городов ALA / NQZ — как в посадочном талоне. */
  codeSm: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: track(22, 0.01),
  },
  code: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: track(28, 0.01),
  },
  codeLg: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: track(36, 0.01),
  },
  /** Имя в профиле, заголовки листов и шагов оформления. */
  title: {
    fontFamily: fonts.displaySemibold,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: track(21, -0.015),
  },
  /** «Что отправляете», «Статус доставки». */
  section: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: track(17, -0.01),
  },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  /** Цена в списке; итог — priceLarge. Цвет — strong (navy). */
  price: {
    fontFamily: fonts.displaySemibold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: track(18, -0.01),
    ...tabular,
  },
  priceLarge: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: track(24, -0.015),
    ...tabular,
  },
  /** Подписи полей, вторичный текст. */
  label: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  /** «СЕЙЧАС» на карте — с textTransform: 'uppercase'. */
  overline: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: track(12, 0.08),
  },
  /** Заголовок пустого состояния и ошибки. */
  heading: {
    fontFamily: fonts.displaySemibold,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: track(21, -0.015),
  },
  /** Устаревший вариант (был до v2) — оставлен, пока на него есть ссылки. */
  display: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: track(32, -0.025),
  },
} as const;

export type TypographyVariant = keyof typeof typography;

/** Сетка 4/8. */
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

/** Боковые поля экрана: iOS 20, Android 16. */
export const screenPadding = Platform.OS === 'android' ? 16 : 20;

export const radii = {
  input: 16,
  tile: 22,
  group: 24,
  card: 26,
  sheet: 32,
  badge: 10,
  pill: 999,
  button: 999,
} as const;

export const sizes = {
  /** Главная кнопка; на онбординге и экране успеха — buttonHeightLarge. */
  buttonHeight: 56,
  buttonHeightLarge: 60,
  /** Минимальная область нажатия: iOS 44, Android 48. */
  hitTarget: Platform.OS === 'android' ? 48 : 44,
  inputHeight: Platform.OS === 'android' ? 56 : 54,
  /** Таб-бар: высота строки с иконкой и подписью. */
  navBar: 62,
  navItem: 48,
  /** Таб-бар Android на всю ширину. */
  navBarAndroid: 72,
  tabIcon: 22,
} as const;

/** Анимации; при «уменьшить движение» — без анимации. */
export const motion = {
  press: 120,
  fast: 150,
  normal: 200,
  slow: 250,
  sheet: 300,
  progress: 500,
} as const;

export const shadows = {
  /** Активный сегмент переключателя. */
  raised: '0 1px 3px rgba(11,11,20,0.12)',
  /** Карточки-билеты. */
  ticket: '0 4px 14px rgba(11,11,20,0.05)',
  /** Плавающий таб-бар. */
  floating: '0 10px 30px rgba(20,24,40,0.12)',
  /** Маркеры на карте. */
  marker: '0 6px 16px rgba(0,0,0,0.35)',
  /** Белая круглая кнопка «поменять» на сером блоке. */
  button: '0 2px 8px rgba(11,11,20,0.12)',
  /** Стопка карточек посылок: тень вверх, карточки «лежат» друг на друге. */
  sheet: '0 -4px 18px rgba(20,24,40,0.12)',
  card: {
    shadowColor: brand.ink,
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;

/** Конфетти экрана «Заказ оформлен» — светлые тона, заметные на фирменном синем. */
export const confetti = ['#FFFFFF', '#FFD166', '#7C9BF5', '#22C9E0', '#F4B183', '#9BE7C4'] as const;
