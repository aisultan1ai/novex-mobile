import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

/**
 * Системная «Назад» на Android внутри экрана с шагами: на предыдущий шаг, а не закрыть всё целиком.
 * На iOS свайп назад для таких экранов выключен в app/_layout.tsx.
 */
export function useAndroidBack(onBack: () => void) {
  const ref = useRef(onBack);
  useEffect(() => {
    ref.current = onBack;
  });
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        ref.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
}
