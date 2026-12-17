import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

const ScreenFocusContext = createContext(true);

/**
 * Экран сейчас открыт. Вкладки и экраны под текущим остаются смонтированными, поэтому бесконечные
 * анимации на них без этой проверки продолжают рисовать кадры и тратить батарею.
 */
export const useScreenFocused = () => useContext(ScreenFocusContext);

/** Отдельный компонент: при уходе с экрана перерисовываются только те, кто читает контекст. */
export function ScreenFocus({ children }: { children: ReactNode }) {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return <ScreenFocusContext.Provider value={focused}>{children}</ScreenFocusContext.Provider>;
}
