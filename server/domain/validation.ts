import { EXPENSE_CATEGORIES, type DetailLevel, type ExpenseCategory } from '../../src/types/domain.ts';
import { parseDateStringToUtcMs } from './allowanceMath.ts';

const MOBILE_RE = /^(\+639|09)\d{9}$/;
const ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export class ValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function assertValidId(val: unknown, label = 'id'): string {
  if (typeof val !== 'string' || !ID_RE.test(val)) {
    throw new ValidationError(`Invalid ${label}`);
  }
  return val;
}

export function assertValidDate(val: unknown, label = 'date'): string {
  if (typeof val !== 'string') {
    throw new ValidationError(`${label} must be a YYYY-MM-DD string`);
  }
  try {
    parseDateStringToUtcMs(val);
    return val;
  } catch {
    throw new ValidationError(`Invalid ${label}: expected YYYY-MM-DD`);
  }
}

export function assertValidName(val: unknown, label = 'Name', maxLen = 100): string {
  if (typeof val !== 'string') {
    throw new ValidationError(`${label} is required`);
  }
  const trimmed = val.trim();
  if (trimmed.length < 1 || trimmed.length > maxLen) {
    throw new ValidationError(`${label} must be between 1 and ${maxLen} characters`);
  }
  return trimmed;
}

export function assertValidMobile(val: unknown): string {
  if (typeof val !== 'string') {
    throw new ValidationError('Mobile number is required');
  }
  const normalized = val.replace(/[\s-]/g, '');
  if (!MOBILE_RE.test(normalized)) {
    throw new ValidationError('Enter a valid Philippine mobile number (e.g. 09171234567 or +639171234567)');
  }
  return normalized;
}

export function assertValidAmountCentavos(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new ValidationError('Amount must be a valid number');
  }
  const pesos = Number(val);
  if (pesos <= 0 || pesos > 1_000_000) {
    throw new ValidationError('Amount must be greater than ₱0 and at most ₱1,000,000');
  }
  return Math.round(pesos * 100);
}

export function assertValidCategory(val: unknown): ExpenseCategory {
  if (typeof val !== 'string' || !(EXPENSE_CATEGORIES as readonly string[]).includes(val)) {
    throw new ValidationError('Invalid expense category');
  }
  return val as ExpenseCategory;
}

export function assertValidNote(val: unknown): string {
  if (val === undefined || val === null) return '';
  if (typeof val !== 'string') {
    throw new ValidationError('Note must be text');
  }
  const trimmed = val.trim();
  if (trimmed.length > 200) {
    throw new ValidationError('Note must be 200 characters or fewer');
  }
  return trimmed;
}

export function assertValidBoolean(val: unknown, fallback = false): boolean {
  if (val === undefined || val === null) return fallback;
  if (typeof val !== 'boolean') {
    throw new ValidationError('Expected boolean flag');
  }
  return val;
}

export function assertValidThresholdDays(val: unknown): number {
  if (typeof val !== 'number' || !Number.isInteger(val) || val < 1 || val > 14) {
    throw new ValidationError('Threshold days must be a whole number between 1 and 14');
  }
  return val;
}

export function assertValidDetailLevel(val: unknown): DetailLevel {
  if (val !== 'TotalsOnly' && val !== 'FullTransactions') {
    throw new ValidationError('Detail level must be TotalsOnly or FullTransactions');
  }
  return val;
}

export function assertValidTotpCode(val: unknown): string {
  if (typeof val !== 'string') {
    throw new ValidationError('Enter the 6-digit code from your authenticator app');
  }
  const normalized = val.replace(/[\s-]+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    throw new ValidationError('Authenticator code must be 6 digits');
  }
  return normalized;
}

