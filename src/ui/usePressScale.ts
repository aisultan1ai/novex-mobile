import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion } from './tokens';

/**
 * Нажатие: сжатие до 0.96 за 120 мс и пружинистый возврат (макет F6 «Тактильность»).
 * При «уменьшить движение» — без анимации.
 */
export function usePressScale(pressedScale = 0.96) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return {
    style,
    onPressIn: () => {
      if (!reduceMotion) scale.set(withTiming(pressedScale, { duration: motion.press }));
    },
    onPressOut: () => {
      if (!reduceMotion) scale.set(withSpring(1, { damping: 12, stiffness: 320 }));
    },
  };
}
