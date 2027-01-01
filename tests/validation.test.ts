import { describe, expect, it } from 'vitest';
import {
  detectImageMimeFromBytes,
  validateExportBundle,
  validateHabitInput,
  validateSupplementInput,
} from '@/lib/validation';

describe('validation helpers', () => {
  it('validates habit inputs', () => {
    expect(
      validateHabitInput({ name: 'Walk', category: 'Activity', inputType: 'integer', scheduleDays: [1, 2, 3], target: 8000 }),
    ).toEqual({ valid: true });

    expect(
      validateHabitInput({ name: '', category: 'Activity', inputType: 'integer', scheduleDays: [1] }).valid,
    ).toBe(false);

    expect(
      validateHabitInput({ name: 'Walk', category: 'Activity', inputType: 'integer', scheduleDays: [] }).valid,
    ).toBe(false);
  });

  it('validates supplement reminder inputs', () => {
    expect(validateSupplementInput({ name: 'Vitamin D', reminderTime: '13:00', scheduleDays: [4] }).valid).toBe(true);
    expect(validateSupplementInput({ name: 'Vitamin D', reminderTime: '25:00', scheduleDays: [4] }).valid).toBe(false);
  });

  it('detects image MIME types strictly from magic bytes', () => {
    expect(detectImageMimeFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(
      detectImageMimeFromBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe('image/png');
    expect(
      detectImageMimeFromBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe('image/webp');
    expect(detectImageMimeFromBytes(new Uint8Array([0x3c, 0x73, 0x76, 0x67]))).toBeNull();
  });

  it('rejects unrecognized backup JSON', () => {
    expect(validateExportBundle({ app: 'OTHER_APP' }).valid).toBe(false);
    expect(validateExportBundle(null).valid).toBe(false);
  });
});
