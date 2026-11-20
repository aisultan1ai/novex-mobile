import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const LIMIT = 4;

export interface RecentRoute {
  /** Города как в API (русское value). */
  from: string;
  to: string;
}

interface RecentRoutesState {
  routes: RecentRoute[];
  remember: (route: RecentRoute) => void;
}

const same = (a: RecentRoute, b: RecentRoute) => a.from === b.from && a.to === b.to;

/** Недавние маршруты расчёта — чипы под блоком маршрута на главной (минимум ввода, PRODUCT.md). */
export const useRecentRoutes = create<RecentRoutesState>()(
  persist(
    (set) => ({
      routes: [],
      remember: (route) =>
        set((s) =>
          route.from && route.to && route.from !== route.to
            ? { routes: [route, ...s.routes.filter((r) => !same(r, route))].slice(0, LIMIT) }
            : s,
        ),
    }),
    {
      name: 'novex.recentRoutes',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ routes }) => ({ routes }),
    },
  ),
);
