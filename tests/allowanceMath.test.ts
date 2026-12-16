import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addCalendarDays,
  calendarDaysBetween,
  computeAllowancePeriod,
  getManilaDateString,
  getManilaWeekStart,
  isWeekendManila,
  pesosToCentavos,
} from '../server/domain/allowanceMath.ts';

describe('Allowance Tracker centavo & Manila date math', () => {
  it('converts pesos to exact integer centavos without floating point drift', () => {
    assert.equal(pesosToCentavos(19.99), 1999);
    assert.equal(pesosToCentavos(1500), 150000);
    assert.equal(pesosToCentavos(45.5), 4550);
  });

  it('uses Asia/Manila timezone for date string formatting', () => {
    // 2026-12-16 17:00 UTC is 2026-12-17 01:00 Asia/Manila
    const utcEvening = new Date('2026-12-16T17:00:00.000Z');
    assert.equal(getManilaDateString(utcEvening), '2026-12-17');
  });

  it('detects Manila weekends and week starts accurately', () => {
    assert.equal(isWeekendManila('2026-12-19'), true); // Saturday
    assert.equal(isWeekendManila('2026-12-20'), true); // Sunday
    assert.equal(isWeekendManila('2026-12-21'), false); // Monday
    assert.equal(getManilaWeekStart('2026-12-20'), '2026-12-14');
    assert.equal(getManilaWeekStart('2026-12-16'), '2026-12-14');
  });

  it('enforces periodDays minimum of 1', () => {
    const result = computeAllowancePeriod({
      startingAmountCentavos: 100000,
      startDate: '2026-12-16',
      nextPadalaDate: '2026-12-16',
      expenses: [],
      thresholdDays: 2,
      todayManila: '2026-12-15',
    });
    assert.equal(result.periodDays, 1);
    assert.equal(result.dailyBudgetCentavos, 100000);
    assert.equal(result.daysCovered, 1);
  });
});

describe('Allowance status transitions and edge cases', () => {
  it('stays Active when daysCovered > thresholdDays', () => {
    // ₱1,400 for 7 days = ₱200/day. Spent ₱400 => remaining ₱1,000 (5 days covered)
    const result = computeAllowancePeriod({
      startingAmountCentavos: 140000,
      startDate: '2026-12-14',
      nextPadalaDate: '2026-12-21',
      expenses: [
        { amountCentavos: 25000, isBiglaangGastos: false },
        { amountCentavos: 15000, isBiglaangGastos: false },
      ],
      thresholdDays: 2,
      todayManila: '2026-12-16', // 5 days until padala
    });
    assert.equal(result.periodDays, 7);
    assert.equal(result.dailyBudgetCentavos, 20000);
    assert.equal(result.remainingCentavos, 100000);
    assert.equal(result.daysCovered, 5);
    assert.equal(result.daysUntilPadala, 5);
    assert.equal(result.status, 'Active');
  });

  it('switches to LowBalance when a biglaang gastos drops daysCovered <= thresholdDays and < daysUntilPadala', () => {
    // ₱1,400 for 7 days (₱200/day). Biglaang gastos ₱1,000 => remaining ₱400 (2 days covered), 5 days left until padala
    const result = computeAllowancePeriod({
      startingAmountCentavos: 140000,
      startDate: '2026-12-14',
      nextPadalaDate: '2026-12-21',
      expenses: [{ amountCentavos: 100000, isBiglaangGastos: true }],
      thresholdDays: 2,
      todayManila: '2026-12-16',
    });
    assert.equal(result.daysCovered, 2);
    assert.equal(result.daysUntilPadala, 5);
    assert.equal(result.unexpectedTotalCentavos, 100000);
    assert.equal(result.status, 'LowBalance');
  });

  it('stays Active when daysCovered == daysUntilPadala even if <= thresholdDays', () => {
    // 1 day left until padala, 1 day of baon left => on track, NOT LowBalance
    const result = computeAllowancePeriod({
      startingAmountCentavos: 140000,
      startDate: '2026-12-14',
      nextPadalaDate: '2026-12-21',
      expenses: [{ amountCentavos: 120000, isBiglaangGastos: false }],
      thresholdDays: 2,
      todayManila: '2026-12-20', // 1 day until padala
    });
    assert.equal(result.daysCovered, 1);
    assert.equal(result.daysUntilPadala, 1);
    assert.equal(result.status, 'Active');
  });

  it('clamps remaining at 0 and sets Depleted when total expenses >= startingAmount', () => {
    const result = computeAllowancePeriod({
      startingAmountCentavos: 100000,
      startDate: '2026-12-14',
      nextPadalaDate: '2026-12-21',
      expenses: [
        { amountCentavos: 60000, isBiglaangGastos: false },
        { amountCentavos: 55000, isBiglaangGastos: true },
      ],
      thresholdDays: 2,
      todayManila: '2026-12-16',
    });
    assert.equal(result.totalSpentCentavos, 115000);
    assert.equal(result.remainingCentavos, 0);
    assert.equal(result.daysCovered, 0);
    assert.equal(result.status, 'Depleted');
  });

  it('recovers from Depleted or LowBalance back to Active after editing/deleting an expense in an open period', () => {
    const depleted = computeAllowancePeriod({
      startingAmountCentavos: 100000,
      startDate: '2026-12-14',
      nextPadalaDate: '2026-12-21',
      expenses: [{ amountCentavos: 100000, isBiglaangGastos: true }],
      thresholdDays: 2,
      todayManila: '2026-12-16',
    });
    assert.equal(depleted.status, 'Depleted');

    // After deleting or reducing the expense to ₱200
    const recovered = computeAllowancePeriod({
      startingAmountCentavos: 100000,
      startDate: '2026-12-14',
      nextPadalaDate: '2026-12-21',
      expenses: [{ amountCentavos: 20000, isBiglaangGastos: false }],
      thresholdDays: 2,
      todayManila: '2026-12-16',
    });
    assert.equal(recovered.status, 'Active');
    assert.equal(recovered.remainingCentavos, 80000);
  });

  it('marks period Closed when today >= nextPadalaDate', () => {
    const result = computeAllowancePeriod({
      startingAmountCentavos: 140000,
      startDate: '2026-12-14',
      nextPadalaDate: '2026-12-21',
      expenses: [{ amountCentavos: 20000, isBiglaangGastos: false }],
      thresholdDays: 2,
      todayManila: '2026-12-21',
    });
    assert.equal(result.daysUntilPadala, 0);
    assert.equal(result.status, 'Closed');
    assert.equal(calendarDaysBetween('2026-12-14', addCalendarDays('2026-12-14', 7)), 7);
  });
});
