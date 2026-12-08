import { ApiError, fieldMessage } from '@/api/errors';
import i18n from '@/i18n';

describe('ошибки полей от сервера (422)', () => {
  beforeAll(() => i18n.changeLanguage('ru'));

  it('убирает английский префикс Pydantic у своих сообщений бэкенда', () => {
    expect(fieldMessage('email', 'Value error, Используйте постоянный email адрес')).toBe(
      'Используйте постоянный email адрес',
    );
  });

  it('оставляет русский текст как есть', () => {
    expect(fieldMessage('phone', 'Неверный номер телефона')).toBe('Неверный номер телефона');
  });

  it('английский текст проверки email заменяет своим', () => {
    expect(
      fieldMessage(
        'email',
        'value is not a valid email address: The part after the @-sign is a special-use name.',
      ),
    ).toBe(i18n.t('validation.email'));
  });

  it('прочие английские тексты — общая подсказка на языке приложения', () => {
    expect(fieldMessage('weight', 'Input should be greater than 0')).toBe(
      i18n.t('validation.invalid'),
    );
  });

  it('fromResponse раскладывает переведённые ошибки по полям', () => {
    const error = ApiError.fromResponse(422, {
      detail: [
        { loc: ['body', 'email'], msg: 'value is not a valid email address', type: 'value_error' },
        { loc: ['body', 'password'], msg: 'Value error, Пароль слишком короткий', type: 'value_error' },
      ],
    });
    expect(error.kind).toBe('validation');
    expect(error.fieldErrors).toEqual({
      email: i18n.t('validation.email'),
      password: 'Пароль слишком короткий',
    });
  });
});
