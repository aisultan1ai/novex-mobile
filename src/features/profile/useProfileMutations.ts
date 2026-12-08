import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';

import { profileKeys } from './useProfile';

/** Личные данные: имя, телефон, компания, ИИН/БИН. Email не меняется. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: components['schemas']['ProfileUpdateRequest']) =>
      unwrap(api.PATCH('/api/v1/profile', { body })),
    onSuccess: (profile) => queryClient.setQueryData(profileKeys.me, profile),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: components['schemas']['ChangePasswordRequest']) =>
      unwrap(api.POST('/api/v1/profile/change-password', { body })),
  });
}

/** Новый адрес в книге. Редактирования в API нет: правка = удалить и создать заново. */
export function useAddAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: components['schemas']['AddressEntryCreate']) =>
      unwrap(api.POST('/api/v1/profile/addresses', { body })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: profileKeys.addresses }),
  });
}

export function useDeleteAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(
        api.DELETE('/api/v1/profile/addresses/{entry_id}', { params: { path: { entry_id: id } } }),
      ),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: profileKeys.addresses }),
  });
}

/**
 * Удаление аккаунта (DELETE /profile, задача B7). Сервер отменяет неоплаченные заказы,
 * обезличивает данные и закрывает все сессии. 400 — неверный пароль, 409 — есть заказы
 * в пути или долг по договору (текст ответа объясняет, что сделать).
 */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: (password: string) => unwrap(api.DELETE('/api/v1/profile', { body: { password } })),
  });
}
