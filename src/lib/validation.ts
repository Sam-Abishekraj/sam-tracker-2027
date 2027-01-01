import { isValidLocalDate } from './dates';
import type { AppExportBundle, HabitCategory, HabitInputType } from '@/types';

export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB

const VALID_CATEGORIES = new Set<HabitCategory>([
  'Recovery',
  'Nutrition',
  'Training',
  'Activity',
  'Hydration',
  'Supplements',
  'Wellbeing',
  'Journal',
  'Progress',
]);

const VALID_INPUT_TYPES = new Set<HabitInputType>([
  'binary',
  'yes_no_rest',
  'yes_no_na',
  'duration',
  'integer',
  'decimal',
  'scale',
  'enum',
  'text',
  'photo',
  'supplements_group',
]);

export function isValidTimeHHMM(val: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(val);
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateHabitInput(input: {
  name: string;
  category: string;
  inputType: string;
  scheduleDays: number[];
  target?: number;
  startDate?: string;
}): ValidationResult {
  if (!input.name || input.name.trim().length < 1) {
    return { valid: false, error: 'Habit name is required.' };
  }
  if (input.name.trim().length > 80) {
    return { valid: false, error: 'Habit name must be 80 characters or fewer.' };
  }
  if (!VALID_CATEGORIES.has(input.category as HabitCategory)) {
    return { valid: false, error: 'Invalid category.' };
  }
  if (!VALID_INPUT_TYPES.has(input.inputType as HabitInputType)) {
    return { valid: false, error: 'Invalid input type.' };
  }
  if (!Array.isArray(input.scheduleDays) || input.scheduleDays.length === 0) {
    return { valid: false, error: 'Select at least one active weekday.' };
  }
  if (input.scheduleDays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
    return { valid: false, error: 'Invalid weekday value.' };
  }
  if (input.target !== undefined && (Number.isNaN(input.target) || input.target < 0)) {
    return { valid: false, error: 'Target must be a non-negative number.' };
  }
  if (input.startDate && !isValidLocalDate(input.startDate)) {
    return { valid: false, error: 'Start date must be a valid YYYY-MM-DD date.' };
  }
  return { valid: true };
}

export function validateSupplementInput(input: {
  name: string;
  reminderTime: string;
  scheduleDays: number[];
}): ValidationResult {
  if (!input.name || input.name.trim().length < 1) {
    return { valid: false, error: 'Supplement name is required.' };
  }
  if (!isValidTimeHHMM(input.reminderTime)) {
    return { valid: false, error: 'Reminder time must be in HH:mm format.' };
  }
  if (!Array.isArray(input.scheduleDays) || input.scheduleDays.length === 0) {
    return { valid: false, error: 'Select at least one scheduled weekday.' };
  }
  return { valid: true };
}

/** Validates image file magic bytes to prevent spoofed file extensions. */
export function detectImageMimeFromBytes(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateExportBundle(raw: unknown): { valid: boolean; error?: string; bundle?: AppExportBundle } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Backup file is not a valid JSON object.' };
  }
  const obj = raw as Partial<AppExportBundle>;
  if (obj.app !== 'SAM_TRACKER_2027') {
    return { valid: false, error: 'Unrecognized backup format (expected SAM_TRACKER_2027).' };
  }
  if (!obj.profile || !Array.isArray(obj.habits) || !Array.isArray(obj.dailyLogs)) {
    return { valid: false, error: 'Backup file is missing required collections.' };
  }
  return { valid: true, bundle: obj as AppExportBundle };
}
