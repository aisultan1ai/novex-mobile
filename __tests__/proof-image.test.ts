import { File } from 'expo-file-system';
import { ImageManipulator } from 'expo-image-manipulator';

import {
  TARGET_IMAGE_BYTES,
  isImage,
  jpegName,
  prepareProofFile,
} from '@/lib/proofImage';

jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: jest.fn() },
}));

const manipulate = ImageManipulator.manipulate as jest.Mock;
const FileMock = File as unknown as jest.Mock;

/** Каждая попытка сжатия даёт файл следующего размера из списка. */
function mockRenders(sizes: (number | null)[]) {
  let n = 0;
  manipulate.mockImplementation(() => ({
    release: jest.fn(),
    renderAsync: jest.fn(async () => ({
      release: jest.fn(),
      saveAsync: jest.fn(async () => ({ uri: `file:///out-${n++}.jpg`, width: 2000, height: 1500 })),
    })),
  }));
  FileMock.mockImplementation((uri: string) => ({ size: sizes[Number(uri.match(/out-(\d+)/)![1])] }));
}

const photo = { uri: 'file:///IMG_0042.HEIC', name: 'IMG_0042.HEIC', mimeType: 'image/heic', size: 9e6 };

beforeEach(() => jest.clearAllMocks());

test('isImage и jpegName', () => {
  expect(isImage('image/png')).toBe(true);
  expect(isImage('application/pdf')).toBe(false);
  expect(jpegName('IMG_0042.HEIC', 'receipt')).toBe('IMG_0042.jpg');
  expect(jpegName('', 'receipt-5')).toBe('receipt-5.jpg');
});

test('PDF отправляется как есть', async () => {
  const pdf = { uri: 'file:///a.pdf', name: 'a.pdf', mimeType: 'application/pdf', size: 100 };
  await expect(prepareProofFile(pdf, 'r')).resolves.toBe(pdf);
  expect(manipulate).not.toHaveBeenCalled();
});

test('фото → JPEG до 2000 px за одну попытку, если уже легче 2 МБ', async () => {
  mockRenders([1.2e6]);
  const out = await prepareProofFile(photo, 'receipt-1');
  expect(manipulate).toHaveBeenCalledTimes(1);
  expect(manipulate).toHaveBeenCalledWith(photo.uri, { maxWidth: 2000, maxHeight: 2000 });
  expect(out).toEqual({ uri: 'file:///out-0.jpg', name: 'IMG_0042.jpg', mimeType: 'image/jpeg', size: 1.2e6 });
});

test('тяжёлое фото ужимается сильнее, пока не станет легче 2 МБ', async () => {
  mockRenders([4e6, 3e6, TARGET_IMAGE_BYTES - 1]);
  const out = await prepareProofFile(photo, 'receipt-1');
  expect(manipulate).toHaveBeenCalledTimes(3);
  expect(manipulate.mock.calls[2][1]).toEqual({ maxWidth: 1600, maxHeight: 1600 });
  expect(out.size).toBe(TARGET_IMAGE_BYTES - 1);
});

test('ошибка обработки — отправляем оригинал', async () => {
  manipulate.mockImplementation(() => {
    throw new Error('decode failed');
  });
  await expect(prepareProofFile(photo, 'r')).resolves.toBe(photo);
});
