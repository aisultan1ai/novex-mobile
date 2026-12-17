import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Keyboard, Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { ScreenFocus } from './screenFocus';
import { useTabBarInset } from './tabBarInset';
import { useColors } from './theme';
import { screenPadding } from './tokens';

export interface ScreenProps {
  children: ReactNode;
  /**
   * Нижняя панель (CTA, BottomBar). Лежит поверх контента — контент прокручивается под ней;
   * ScrollView экрана добавляет снизу отступ из useScreenInsets().bottom.
   */
  footer?: ReactNode;
  /** Слой поверх контента сверху (стеклянная шапка при прокрутке, кнопки на карте). */
  overlay?: ReactNode;
  /** Экран — вкладка: снизу плавающий таб-бар, футер встаёт над ним. */
  withTabBar?: boolean;
  /** Боковые поля iOS 20 / Android 16. false — экран сам управляет полями (карта во всю ширину). */
  padded?: boolean;
  edges?: Edge[];
  contentStyle?: ViewStyle;
  /** Фон экрана, если не стандартный (navy онбординга). */
  background?: string;
}

interface ScreenInsets {
  /** Отступ снизу для прокручиваемого контента: футер + таб-бар + safe area. */
  bottom: number;
  /**
   * Нижняя safe area под футером. Футер-панель (BottomBar) растягивает свой фон на эту высоту,
   * чтобы список не просвечивал в зоне жестов под ней.
   */
  footerSafe: number;
}

const ScreenInsetsContext = createContext<ScreenInsets>({ bottom: 0, footerSafe: 0 });

/** Нижний отступ, чтобы последний элемент списка не прятался под футером и таб-баром. */
export const useScreenInsets = () => useContext(ScreenInsetsContext);

export function Screen({
  children,
  footer,
  overlay,
  withTabBar = false,
  padded = true,
  edges = ['top'],
  contentStyle,
  background,
}: ScreenProps) {
  const colors = useColors();
  const safe = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const [footerHeight, setFooterHeight] = useState(0);
  const keyboard = useAndroidKeyboardHeight();

  const tabBarSpace = withTabBar ? tabInset : 0;
  // Без таб-бара нижнюю safe area забирает футер (или сам контент, если футера нет).
  const bottomSafe = withTabBar ? 0 : safe.bottom;
  // Клавиатура на Android: от низа экрана до её верхнего края (RN отдаёт высоту без панели навигации).
  const keyboardSpace = keyboard > 0 ? keyboard + safe.bottom : 0;
  // Пока открыта клавиатура, контент кончается над футером, а не уходит под него: иначе
  // прокрутка считает поле видимым, хотя его закрывает панель с кнопкой.
  const contentCut = keyboardSpace ? keyboardSpace + (footer ? footerHeight : 0) : 0;
  const insets = useMemo<ScreenInsets>(
    () => ({
      bottom: keyboardSpace ? 0 : tabBarSpace + (footer ? footerHeight : bottomSafe),
      footerSafe: footer && !keyboardSpace ? bottomSafe : 0,
    }),
    [tabBarSpace, footer, footerHeight, bottomSafe, keyboardSpace],
  );

  const safeEdges = edges.filter((e) => e !== 'bottom');

  return (
    <SafeAreaView
      edges={safeEdges}
      style={[styles.root, { backgroundColor: background ?? colors.background }]}
    >
      <ScreenFocus>
        <ScreenInsetsContext.Provider value={insets}>
          <View
            style={[
              styles.fill,
              padded && styles.padded,
              contentStyle,
              contentCut ? { paddingBottom: contentCut } : null,
            ]}
          >
            {children}
          </View>
          {footer ? (
            <View
              style={[
                styles.footer,
                keyboardSpace
                  ? { bottom: keyboardSpace }
                  : { bottom: tabBarSpace, paddingBottom: bottomSafe },
              ]}
              onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
            >
              {footer}
            </View>
          ) : null}
          {overlay ? (
            // Слой шапки начинается под статус-баром: SafeAreaView даёт отступ только потоку,
            // а абсолютные дети с top: 0 иначе заезжают под часы.
            <View
              pointerEvents="box-none"
              style={[styles.overlay, { top: safeEdges.includes('top') ? safe.top : 0 }]}
            >
              {overlay}
            </View>
          ) : null}
        </ScreenInsetsContext.Provider>
      </ScreenFocus>
    </SafeAreaView>
  );
}

/**
 * Высота клавиатуры на Android. В edge-to-edge (Android 15+) система игнорирует adjustResize:
 * окно не сжимается, и поле ввода или кнопка футера оказываются под клавиатурой. Поэтому экран
 * сам укорачивает контент и поднимает футер. На iOS — 0: там прокрутка учитывает клавиатуру сама.
 */
function useAndroidKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  padded: { paddingHorizontal: screenPadding },
  footer: { position: 'absolute', left: 0, right: 0 },
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
