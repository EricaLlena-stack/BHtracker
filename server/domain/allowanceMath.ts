import type { Expense, PeriodComputation, PeriodStatus } from '../../src/types/domain.ts';

export const MANILA_TZ = 'Asia/Manila';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns YYYY-MM-DD in Asia/Manila timezone for a given Date.
 */
export function getManilaDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MANILA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error('Failed to format Manila date');
  }
  return `${year}-${month}-${day}`;
}

/**
 * Returns day of week in Asia/Manila (0 = Sun, 6 = Sat).
 */
export function getManilaDayOfWeek(dateStr: string): number {
  const utcMs = parseDateStringToUtcMs(dateStr);
  return new Date(utcMs).getUTCDay();
}

export function isWeekendManila(dateStr: string): boolean {
  const dow = getManilaDayOfWeek(dateStr);
  return dow === 0 || dow === 6;
}

/**
 * Returns Monday YYYY-MM-DD of the week containing `dateStr` in Asia/Manila.
 */
export function getManilaWeekStart(dateStr: string): string {
  const utcMs = parseDateStringToUtcMs(dateStr);
  const dow = new Date(utcMs).getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  const mondayMs = utcMs + offsetToMonday * 86_400_000;
  return new Date(mondayMs).toISOString().slice(0, 10);
}

/**
 * Parses YYYY-MM-DD into UTC midnight milliseconds (calendar day math, DST-free).
 */
export function parseDateStringToUtcMs(dateStr: string): number {
  if (!DATE_RE.test(dateStr)) {
    throw new Error(`Invalid YYYY-MM-DD date string: ${dateStr}`);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    throw new Error(`Non-existent calendar date: ${dateStr}`);
  }
  return ms;
}

/**
 * Adds `days` calendar days to a YYYY-MM-DD date string.
 */
export function addCalendarDays(dateStr: string, days: number): string {
  const ms = parseDateStringToUtcMs(dateStr) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Signed calendar days from `fromDateStr` to `toDateStr`.
 */
export function calendarDaysBetween(fromDateStr: string, toDateStr: string): number {
  const fromMs = parseDateStringToUtcMs(fromDateStr);
  const toMs = parseDateStringToUtcMs(toDateStr);
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Converts a peso amount (number or string) to integer centavos safely.
 */
export function pesosToCentavos(pesos: number): number {
  if (!Number.isFinite(pesos)) {
    throw new Error('Amount must be a finite number');
  }
  return Math.round(pesos * 100);
}

/**
 * Formats integer centavos as Philippine peso string (e.g., ₱1,250.00 or ₱1,250).
 */
export function formatCentavosPhp(centavos: number, showDecimals = true): string {
  const safe = Math.max(0, Math.round(centavos));
  const pesos = safe / 100;
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(pesos);
}

export interface AllowanceCalcInput {
  startingAmountCentavos: number;
  startDate: string;
  nextPadalaDate: string;
  expenses: Pick<Expense, 'amountCentavos' | 'isBiglaangGastos'>[];
  thresholdDays: number;
  todayManila: string;
  alreadyClosed?: boolean;
}

/**
 * Exact server-side calculations:
 * - periodDays = max(1, days from startDate to nextPadalaDate)
 * - dailyBudget = startingAmount / periodDays
 * - remaining = max(0, startingAmount - totalExpenses)
 * - daysCovered = floor(remaining / dailyBudget)
 * - daysUntilPadala = calendar days from today to nextPadalaDate
 * - Status:
 *   - Closed: today >= nextPadalaDate (or alreadyClosed)
 *   - Depleted: remaining <= 0
 *   - LowBalance: daysCovered <= thresholdDays && daysCovered < daysUntilPadala
 *   - Active: otherwise
 */
export function computeAllowancePeriod(input: AllowanceCalcInput): PeriodComputation {
  if (!Number.isInteger(input.startingAmountCentavos) || input.startingAmountCentavos <= 0) {
    throw new Error('startingAmountCentavos must be a positive integer');
  }
  if (!Number.isInteger(input.thresholdDays) || input.thresholdDays < 1 || input.thresholdDays > 14) {
    throw new Error('thresholdDays must be an integer between 1 and 14');
  }

  const periodDays = Math.max(1, calendarDaysBetween(input.startDate, input.nextPadalaDate));
  const dailyBudgetCentavos = Math.round(input.startingAmountCentavos / periodDays);

  let totalSpentCentavos = 0;
  let unexpectedTotalCentavos = 0;
  for (const exp of input.expenses) {
    totalSpentCentavos += exp.amountCentavos;
    if (exp.isBiglaangGastos) {
      unexpectedTotalCentavos += exp.amountCentavos;
    }
  }

  const rawRemaining = input.startingAmountCentavos - totalSpentCentavos;
  const remainingCentavos = Math.max(0, rawRemaining);

  // Exact integer math for floor(remaining / (startingAmount / periodDays))
  const daysCovered =
    remainingCentavos <= 0
      ? 0
      : Math.floor((remainingCentavos * periodDays) / input.startingAmountCentavos);

  const rawDaysUntilPadala = calendarDaysBetween(input.todayManila, input.nextPadalaDate);
  const daysUntilPadala = Math.max(0, rawDaysUntilPadala);

  let status: PeriodStatus;
  if (input.alreadyClosed || input.todayManila >= input.nextPadalaDate) {
    status = 'Closed';
  } else if (rawRemaining <= 0) {
    status = 'Depleted';
  } else if (daysCovered <= input.thresholdDays && daysCovered < rawDaysUntilPadala) {
    status = 'LowBalance';
  } else {
    status = 'Active';
  }

  return {
    periodDays,
    dailyBudgetCentavos,
    totalSpentCentavos,
    unexpectedTotalCentavos,
    remainingCentavos,
    daysCovered,
    daysUntilPadala,
    status,
  };
}
