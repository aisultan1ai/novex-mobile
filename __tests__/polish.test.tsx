import { onlineManager } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { isRowComplete, presetFor, rowFromExcel } from '@/features/batches/batchExcel';
import {
  BATCH_MAX_ROWS,
  batchTotal,
  choicesFor,
  commonCarriers,
  useBatchDraft,
} from '@/features/batches/batchForm';
import { orderEta } from '@/features/orders/orderActions';
import { SubScreen } from '@/features/profile/SubScreen';
import { computeBadges, type RateQuote } from '@/features/quote/tariffs';
import i18n from '@/i18n';
import { parseApiDate } from '@/lib/format';
import { shouldRetry } from '@/lib/queryClient';
import { filePart } from '@/lib/uploadFile';
import { Text, brandGlyphs } from '@/ui/Text';
import { tabBarInset } from '@/ui';
import { fonts } from '@/ui/tokens';

describe('шрифт заголовков: казахские буквы и ₸', () => {
  afterEach(() => i18n.changeLanguage('ru'));

  it('русский текст остаётся в Manrope, казахский целиком уходит в Inter', async () => {
    expect(brandGlyphs('Заказы', fonts.display).fontFamily).toBeUndefined();
    expect(brandGlyphs('Жаңа жөнелтілім', fonts.display).fontFamily).toBe(fonts.extrabold);
    // Букв вне Manrope нет, но язык казахский — заголовки не должны прыгать между шрифтами.
    await i18n.changeLanguage('kk');
    expect(brandGlyphs('Тапсырыстар', fonts.displaySemibold).fontFamily).toBe(fonts.bold);
    expect(brandGlyphs('24', fonts.display).fontFamily).toBeUndefined();
  });

  it('в цене подменяется только знак ₸, текст для поиска и диктора прежний', async () => {
    await render(<Text style={{ fontFamily: fonts.display }}>{'1 000 ₸'}</Text>);
    expect(screen.getByText('1 000 ₸')).toBeTruthy();
    const sign = screen.getByText('₸');
    expect(StyleSheet.flatten(sign.props.style).fontFamily).toBe(fonts.extrabold);
  });
});

describe('срок в шапке заказа', () => {
  const now = new Date('2026-12-17T12:00:00');
  const order = (status: string, created_at = '2026-12-15T10:00:00') =>
    ({ status, created_at, eta_days_min_snapshot: 3, eta_days_max_snapshot: 10 }) as never;

  it('отменённый и возврат — без срока', () => {
    expect(orderEta(order('cancelled'), null, now)).toBeNull();
    expect(orderEta(order('returned'), null, now)).toBeNull();
  });

  it('неоплаченный — срок в днях, в пути — дата, просроченный — отдельно', () => {
    expect(orderEta(order('awaiting_payment'), null, now)).toEqual({
      kind: 'term',
      min: 3,
      max: 10,
    });
    expect(orderEta(order('in_transit'), null, now)?.kind).toBe('expected');
    expect(orderEta(order('in_transit', '2026-07-14T10:00:00'), null, now)?.kind).toBe('overdue');
  });

  it('доставлен: есть дата — показываем, нет — молчим', () => {
    expect(orderEta(order('delivered'), '2026-12-16T09:00:00', now)?.kind).toBe('delivered');
    expect(orderEta(order('delivered'), null, now)).toBeNull();
  });
});

describe('бейджи тарифов при равной цене', () => {
  const quote = (id: number, price: string, eta: number) =>
    ({ id, price, eta_days_min: 1, eta_days_max: eta }) as RateQuote;

  it('«Дешевле всех» — только у одного, более быстрого', () => {
    const list = [quote(1, '24', 10), quote(2, '24', 5), quote(3, '90', 3)];
    const badges = computeBadges(list);
    expect(list.filter((q) => badges.get(q)!.cheapest).map((q) => q.id)).toEqual([2]);
    expect(list.filter((q) => badges.get(q)!.fastest).map((q) => q.id)).toEqual([3]);
  });

  it('все одинаковые — бейджей нет', () => {
    const list = [quote(1, '24', 5), quote(2, '24', 5)];
    const badges = computeBadges(list);
    expect(list.some((q) => badges.get(q)!.cheapest || badges.get(q)!.fastest)).toBe(false);
  });
});

describe('Excel для нескольких отправлений', () => {
  const fields = {
    recipient_full_name: 'Тестовый Получатель',
    recipient_phone: '+77011234567',
    recipient_tax_id: '',
    recipient_city: 'Астана',
    recipient_address: 'ул. Кенесары, 40, кв. 12',
    description: 'Документы',
    quantity: 1,
    weight_kg: 0.5,
    width_cm: 10,
    height_cm: 5,
    depth_cm: 2,
  };

  it('строка файла раскладывается по полям формы', () => {
    const row = rowFromExcel({ fields });
    expect(row.recipient).toMatchObject({
      fullName: 'Тестовый Получатель',
      phone: '+7 701 123 45 67',
      city: 'Астана',
      street: 'ул. Кенесары',
      house: '40',
      apartment: '12',
    });
    expect(row.parcel).toEqual({
      size: 'S',
      weightKg: '0,5',
      quantity: '1',
      contents: 'Документы',
    });
  });

  it('строка без обязательных данных не проходит в расчёт', () => {
    expect(isRowComplete(rowFromExcel({ fields }))).toBe(false); // нет ИИН
    expect(isRowComplete(rowFromExcel({ fields: {} }))).toBe(false);
  });

  it('коробка подбирается по габаритам, без них — M', () => {
    expect(presetFor({ width: 0, height: 0, depth: 0 })).toBe('M');
    expect(presetFor({ width: 500, height: 500, depth: 500 })).toBe('L');
  });

  it('в пакет помещается не больше 50 получателей', () => {
    const rows = Array.from({ length: 60 }, () => rowFromExcel({ fields }));
    useBatchDraft.getState().addRows(rows);
    expect(useBatchDraft.getState().rows).toHaveLength(BATCH_MAX_ROWS);
    useBatchDraft.getState().reset();
  });
});

describe('пакет: один перевозчик на всех', () => {
  const q = (id: number, carrier_code: string, price: string) => ({
    id,
    carrier_code,
    carrier_name: carrier_code.toUpperCase(),
    price,
  });
  const results = [
    { index: 0, quotes: [q(1, 'cse', '50'), q(2, 'cse', '40'), q(3, 'azimuth', '10')] },
    { index: 1, quotes: [q(4, 'cse', '70'), q(5, 'exline', '5')] },
  ] as never;

  it('предлагает только тех, кто довезёт все отправления, и берёт их дешёвый тариф', () => {
    expect(commonCarriers(results)).toEqual([{ code: 'cse', name: 'CSE' }]);
    expect(choicesFor(results, 'cse')).toEqual({ 0: 2, 1: 4 });
    expect(batchTotal(results, choicesFor(results, 'cse'))).toBe(110);
    expect(batchTotal(results, choicesFor(results, null))).toBe(15);
  });
});

describe('файл для отправки', () => {
  it('expo/fetch нужен объект с bytes(), а не { uri }', () => {
    const part = filePart({
      uri: 'file:///x',
      name: 'чек.pdf',
      type: 'application/pdf',
    }) as never as {
      name: string;
      type: string;
      bytes: unknown;
    };
    expect(part).toMatchObject({ name: 'чек.pdf', type: 'application/pdf' });
    expect(typeof part.bytes).toBe('function');
  });
});

describe('время из API', () => {
  it('без пояса — это UTC, с поясом — как есть', () => {
    expect(parseApiDate('2026-12-08T11:22:02.976267').toISOString()).toBe(
      '2026-12-08T11:22:02.976Z',
    );
    expect(parseApiDate('2026-12-08T11:22:02+05:00').toISOString()).toBe(
      '2026-12-08T06:22:02.000Z',
    );
    expect(parseApiDate('2026-12-08T11:22:02Z').toISOString()).toBe('2026-12-08T11:22:02.000Z');
  });
});

describe('сеть', () => {
  afterEach(() => onlineManager.setOnline(true));

  it('без сети запрос не повторяется, а сразу показывает ошибку', () => {
    const error = new Error('network');
    expect(shouldRetry(0, error)).toBe(true);
    onlineManager.setOnline(false);
    expect(shouldRetry(0, error)).toBe(false);
  });
});

describe('раздел профиля', () => {
  it('кнопка внизу стоит над таб-баром, а не под ним', async () => {
    await renderRouter({
      index: () => (
        <SubScreen title="Пароль" footer={<Text>Сменить пароль</Text>}>
          <Text>Поля</Text>
        </SubScreen>
      ),
    });
    let node = screen.getByText('Сменить пароль').parent;
    let bottom: unknown;
    while (node && bottom === undefined) {
      const style = StyleSheet.flatten(node.props.style) as { bottom?: number; position?: string };
      if (style?.position === 'absolute') bottom = style.bottom;
      node = node.parent;
    }
    expect(bottom).toBe(tabBarInset(0));
  });
});
