import i18n from '@/i18n';

import type { components } from './schema';

type ValidationError = components['schemas']['ValidationError'];

export type ApiErrorKind =
  | 'network' // нет сети или сервер недоступен
  | 'unauthorized' // 401 после неудачного обновления токена
  | 'validation' // 422 — ошибки по полям
  | 'rate_limit' // 429 — не повторять автоматически
  | 'server' // 5xx
  | 'http'; // прочие 4xx с текстом в detail

/**
 * Ошибка API в одном виде для всех экранов (ТЗ 5.4).
 * `message` — текст от бэкенда на языке пользователя; пустой — экран показывает свой текст по `kind`.
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  /** 422: поле формы → текст ошибки. Ключ — последний элемент `loc`. */
  readonly fieldErrors: Record<string, string>;

  constructor(
    kind: ApiErrorKind,
    status: number | null,
    message = '',
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }

  /** Имеет смысл повторить запрос (кнопка «Повторить» или автоповтор react-query). */
  get isRetryable() {
    return this.kind === 'network' || this.kind === 'server';
  }

  /**
   * Запрос не дошёл до сервера. `cause` — исходная ошибка: в разработке печатаем её, чтобы сбой в коде
   * (например, неподдерживаемое тело запроса) не выглядел как «нет сети».
   */
  static network(cause?: unknown) {
    if (__DEV__ && cause) console.warn('Запрос не отправлен:', cause);
    const error = new ApiError('network', null);
    error.cause = cause;
    return error;
  }

  /** `body` — уже разобранное тело ответа (openapi-fetch отдаёт его в `error`). */
  static fromResponse(status: number, body: unknown): ApiError {
    const detail = isObject(body) ? body.detail : undefined;

    if (status === 422 && Array.isArray(detail)) {
      const fieldErrors: Record<string, string> = {};
      for (const item of detail as ValidationError[]) {
        const field = item.loc[item.loc.length - 1];
        if (field !== undefined && !(String(field) in fieldErrors)) {
          fieldErrors[String(field)] = fieldMessage(String(field), item.msg);
        }
      }
      return new ApiError('validation', status, '', fieldErrors);
    }

    const message = typeof detail === 'string' ? detail : '';
    if (status === 401) return new ApiError('unauthorized', status, message);
    if (status === 429) return new ApiError('rate_limit', status, message);
    if (status >= 500) return new ApiError('server', status, message);
    return new ApiError('http', status, message);
  }
}

const PYDANTIC_PREFIX = 'Value error, ';
const CYRILLIC = /[Ѐ-ӿ]/;

/**
 * Текст ошибки поля для пользователя. Свои сообщения бэкенда приходят с английским префиксом
 * Pydantic («Value error, …») — убираем его. Встроенные проверки Pydantic пишут по-английски
 * («value is not a valid email address…») — такие заменяем своим текстом.
 */
export function fieldMessage(field: string, msg: string): string {
  const body = msg.startsWith(PYDANTIC_PREFIX) ? msg.slice(PYDANTIC_PREFIX.length) : msg;
  if (CYRILLIC.test(body)) return body;
  return i18n.t(field === 'email' ? 'validation.email' : 'validation.invalid');
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
