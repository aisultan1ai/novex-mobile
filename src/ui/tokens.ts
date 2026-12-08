import { Platform } from 'react-native';

// Единственный источник цветов, шрифтов, отступов и анимаций (ТЗ 4, правило 3; DESIGN.md).
//
// Мир «Novex Navy»: navy — цвет «веса» (активная вкладка, выбранный чип, цены) и фирменных зон
// (шапка главной, карточка посылки, трекинг, онбординг). Cyan — главная кнопка, выбранное и акценты
// внутри navy-зон, но не текст на белом. Steel — ссылки на белом. Абрикос — только иллюстрации.

const brand = {
  navy: '#0B2545',
  navyRaised: '#14335A',
  cyan: '#22C9E0',
  cyanPressed: '#1AB3C8',
  cyanGlow: 'rgba(34,201,224,0.18)',
  steel: '#3E6E8A',
  ink: '#0E1826',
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
  /** Главная кнопка (CTA) — cyan в обеих темах. */
  primary: string;
  primaryPressed: string;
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

export const lightColors: ColorScheme = {
  background: brand.white,
  card: brand.white,
  subtle: '#F2F4F7',
  text: brand.ink,
  // На subtle #6B7685 даёт 4.26:1 — чуть темнее, чтобы держать AA и на сером блоке.
  textMuted: '#646F7E',
  textSubtle: '#8A94A3',
  icon: '#4A5565',
  iconInactive: '#5B6676',
  line: '#E8EBEF',
  lineStrong: '#D6DBE2',
  divider: 'rgba(14,24,38,0.07)',
  dashed: '#B9C1CB',
  primary: brand.cyan,
  primaryPressed: brand.cyanPressed,
  onPrimary: brand.ink,
  strong: brand.navy,
  onStrong: brand.white,
  accent: brand.cyan,
  accentGlow: brand.cyanGlow,
  accentTint: 'rgba(34,201,224,0.16)',
  accentTintStrong: 'rgba(34,201,224,0.24)',
  warmTint: brand.apricotSoft,
  dangerTint: 'rgba(226,75,74,0.12)',
  successTint: 'rgba(18,184,134,0.14)',
  mapBackground: '#0E2A4D',
  brand: brand.navy,
  brandRaised: brand.navyRaised,
  brandLine: 'rgba(255,255,255,0.14)',
  onBrand: brand.white,
  onBrandMuted: '#AFC0D3',
  link: brand.steel,
  danger: '#B3302F',
  status,
};

// Тёмная тема: фон ink, «вес» — почти белый, фирменная зона остаётся navy и отделяется от фона светом.
// Контраст пар проверяет тест __tests__/tokens.test.ts.
export const darkColors: ColorScheme = {
  background: brand.ink,
  card: '#16233A',
  subtle: '#1E2D47',
  text: '#F1F5F9',
  textMuted: '#A3B1C2',
  textSubtle: '#7D8BA0',
  icon: '#A3B1C2',
  iconInactive: '#A3B1C2',
  line: '#2A3A55',
  lineStrong: '#3A4C6A',
  divider: 'rgba(255,255,255,0.08)',
  dashed: '#3A4C6A',
  primary: brand.cyan,
  primaryPressed: brand.cyanPressed,
  onPrimary: brand.ink,
  strong: '#F1F5F9',
  onStrong: brand.ink,
  accent: brand.cyan,
  accentGlow: brand.cyanGlow,
  accentTint: 'rgba(34,201,224,0.18)',
  accentTintStrong: 'rgba(34,201,224,0.28)',
  warmTint: 'rgba(244,177,131,0.18)',
  dangerTint: 'rgba(226,75,74,0.18)',
  successTint: 'rgba(18,184,134,0.2)',
  mapBackground: '#0B1F3A',
  brand: '#102C52',
  brandRaised: '#1A3A66',
  brandLine: 'rgba(255,255,255,0.12)',
  onBrand: brand.white,
  onBrandMuted: '#B4C4D6',
  link: '#8ADDE9',
  danger: '#F07A79',
  status,
};

/** Стекло: BlurView + фолбэк, если размытие недоступно или «уменьшить прозрачность». */
export const glass = {
  light: {
    tint: 'light',
    intensity: 60,
    fallback: 'rgba(255,255,255,0.94)',
    overlay: 'rgba(255,255,255,0.72)',
    border: 'rgba(14,24,38,0.07)',
  },
  dark: {
    tint: 'dark',
    intensity: 60,
    fallback: 'rgba(22,35,58,0.94)',
    overlay: 'rgba(22,35,58,0.72)',
    border: 'rgba(255,255,255,0.08)',
  },
  onDark: {
    tint: 'dark',
    intensity: 40,
    fallback: 'rgba(14,42,77,0.85)',
    overlay: 'rgba(255,255,255,0.14)',
    border: 'rgba(255,255,255,0.22)',
  },
  /** Затемнение под нижним листом. */
  scrim: 'rgba(14,24,38,0.32)',
} as const;

/** Экран камеры (сканер): чёрный фон под превью и полупрозрачные круглые кнопки. */
export const camera = {
  background: '#000000',
  text: '#FFFFFF',
  button: 'rgba(0,0,0,0.45)',
} as const;

/** Текст и линии на тёмно-синем фоне (схема трекинга, онбординг) — одинаковы в обеих темах. */
export const onDark = {
  text: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.82)',
  track: 'rgba(255,255,255,0.3)',
} as const;

export type GlassVariant = 'light' | 'dark' | 'onDark';

export const fonts = {
  // Inter — весь интерфейс. Space Grotesk — голос бренда: заголовки, цены, коды городов, словесный знак.
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
  display: 'SpaceGrotesk_700Bold',
  displaySemibold: 'SpaceGrotesk_600SemiBold',
  displayMedium: 'SpaceGrotesk_500Medium',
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
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: track(30, -0.025),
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
  input: 12,
  tile: 14,
  group: 16,
  card: 16,
  sheet: 28,
  badge: 8,
  pill: 999,
  button: 999,
} as const;

export const sizes = {
  /** Главная кнопка; на онбординге и экране успеха — buttonHeightLarge. */
  buttonHeight: 54,
  buttonHeightLarge: 56,
  /** Минимальная область нажатия: iOS 44, Android 48. */
  hitTarget: Platform.OS === 'android' ? 48 : 44,
  inputHeight: Platform.OS === 'android' ? 56 : 54,
  /** Таб-бар: высота строки с иконкой и подписью. */
  navBar: 64,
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
  raised: '0 1px 3px rgba(14,24,38,0.12)',
  /** Карточки-билеты. */
  ticket: '0 4px 14px rgba(14,24,38,0.05)',
  /** Плавающий таб-бар. */
  floating: '0 12px 32px rgba(14,24,38,0.14)',
  /** Маркеры на карте. */
  marker: '0 6px 16px rgba(0,0,0,0.35)',
  /** Белая круглая кнопка «поменять» на сером блоке. */
  button: '0 2px 8px rgba(14,24,38,0.12)',
  /** Лист расчёта, наезжающий на navy-шапку главной. */
  sheet: '0 -6px 24px rgba(11,37,69,0.10)',
  card: {
    shadowColor: brand.ink,
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;
