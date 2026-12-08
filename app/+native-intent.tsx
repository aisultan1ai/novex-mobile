import { appPathFromLink } from '@/lib/appLinks';

/**
 * Входящая ссылка (с сайта, из письма, из push) → экран приложения. Работает вне React:
 * ни сессии, ни навигации здесь нет — экран сам отправит на вход, если он нужен.
 * Не должна падать: при любой ошибке открываем ссылку как есть.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return appPathFromLink(path);
  } catch {
    return path;
  }
}
