import type { TFunction } from 'i18next';
import type { FieldError, FieldValues, UseFormReturn } from 'react-hook-form';

import { haptics } from '@/lib/haptics';

/**
 * В схемах zod сообщения об ошибках — ключи переводов (`validation.required`),
 * экран переводит их здесь. Так текст меняется вместе с языком без пересоздания схемы.
 */
export function fieldError(t: TFunction, error: FieldError | undefined): string | undefined {
  if (!error?.message) return undefined;
  return t(error.message as never);
}

/** Второй аргумент handleSubmit: форма не прошла проверку — жёсткая двойная вибрация. */
export function onInvalidForm() {
  haptics.error();
}

/**
 * Проверка шага без отправки. Не form.trigger(): handleSubmit ставит фокус на первое поле с ошибкой
 * (экран прокручивается к нему), и дальше красная подпись пропадает, как только поле исправили.
 */
export async function passesValidation<T extends FieldValues>(
  form: Pick<UseFormReturn<T>, 'handleSubmit'>,
): Promise<boolean> {
  let ok = false;
  await form.handleSubmit(() => {
    ok = true;
  })();
  return ok;
}

/** После «Далее» в форме остались ошибки — нижняя панель просит проверить красные поля. */
export const hasShownErrors = ({
  isSubmitted,
  errors,
}: {
  isSubmitted: boolean;
  errors: object;
}): boolean => isSubmitted && Object.keys(errors).length > 0;
