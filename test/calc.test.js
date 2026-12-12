import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculate, roundSavingsRows, roundWithdrawalRows, simulateWithdrawals, wholeUnits, yearLabel,
} from '../calc.js';

const close = (actual, expected, eps = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < eps, `${actual} != ${expected}`);

test('zero interest: values equal invested capital, no profit', () => {
  const rows = calculate({ initial: 1000, monthly: 100, annualRate: 0, years: 3 });
  assert.equal(rows.length, 3);
  rows.forEach((r, i) => {
    const y = i + 1;
    assert.equal(r.year, y);
    close(r.initialValue, 1000);
    close(r.monthlyValue, 1200 * y);
    close(r.totalValue, 1000 + 1200 * y);
    close(r.invested, 1000 + 1200 * y);
    close(r.profit, 0);
  });
});

test('initial investment grows by exactly the annual rate each year', () => {
  const [y1, y2] = calculate({ initial: 300000, monthly: 0, annualRate: 5, years: 2 });
  close(y1.initialValue, 315000);
  close(y2.initialValue, 330750);
  close(y2.monthlyValue, 0);
  close(y2.invested, 300000);
  close(y2.profit, 30750);
});

test('monthly deposits at start of month: Jan earns 12 months, Dec earns 1', () => {
  const r = 1.06 ** (1 / 12) - 1;
  const [y1] = calculate({ initial: 0, monthly: 100, annualRate: 6, years: 1 });
  let expected = 0;
  for (let monthsInvested = 12; monthsInvested >= 1; monthsInvested--) {
    expected += 100 * (1 + r) ** monthsInvested;
  }
  close(y1.monthlyValue, expected);
  // Same thing via the annuity-due formula.
  close(y1.monthlyValue, ((100 * ((1 + r) ** 12 - 1)) / r) * (1 + r));
  close(y1.invested, 1200);
});

test('mixed case: total = initial part + monthly part, profit = total - invested', () => {
  const rows = calculate({ initial: 10000, monthly: 500, annualRate: 7, years: 20 });
  assert.equal(rows.length, 20);
  const r = 1.07 ** (1 / 12) - 1;
  const last = rows[19];
  close(last.initialValue, 10000 * 1.07 ** 20, 1e-4);
  close(last.monthlyValue, ((500 * ((1 + r) ** 240 - 1)) / r) * (1 + r), 1e-4);
  for (const row of rows) {
    close(row.totalValue, row.initialValue + row.monthlyValue);
    close(row.invested, 10000 + 500 * 12 * row.year);
    close(row.profit, row.totalValue - row.invested);
  }
});

test('withdrawals: fixed monthly amount at 0 % interest stops when the money runs out', () => {
  const { rows, depleted } = simulateWithdrawals({
    startCapital: 30000, annualRate: 0, mode: 'amount', frequency: 'monthly', amount: 1000,
    firstYear: 21,
  });
  assert.equal(depleted, true);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.year), [21, 22, 23]);
  rows.forEach((r) => {
    close(r.plannedWithdrawal, 12000);
    close(r.endCapital, r.startCapital - r.annualWithdrawal);
  });
  assert.deepEqual(rows.map((r) => r.partial), [false, false, true]);
  close(rows[0].annualWithdrawal, 12000);
  close(rows[0].monthlyWithdrawal, 1000);
  // The last year pays out only the 6000 that is left.
  close(rows[2].annualWithdrawal, 6000);
  close(rows[2].monthlyWithdrawal, 500);
  close(rows[0].change, 0);
  close(rows[1].change, -12000);
  close(rows[2].change, -12000);
  close(rows[0].startCapital, 30000);
  close(rows[0].endCapital, 18000);
  close(rows[1].startCapital, 18000);
  close(rows[2].endCapital, 0);
});

test('withdrawals: rate is taken from starting capital at the start of the year', () => {
  const { rows } = simulateWithdrawals({
    startCapital: 100000, annualRate: 5, mode: 'rate', frequency: 'annual', withdrawalRate: 4,
    maxYears: 2,
  });
  close(rows[0].annualWithdrawal, 4000);
  // End of year is before interest; the interest goes into next year's starting capital.
  close(rows[0].endCapital, 96000);
  close(rows[1].startCapital, 96000 * 1.05);
  // The amount stays fixed; it is not recomputed from the current capital.
  close(rows[1].annualWithdrawal, 4000);
  close(rows[1].endCapital, 96000 * 1.05 - 4000);
});

test('withdrawals: inflation adjustment raises the amount every year', () => {
  const { rows } = simulateWithdrawals({
    startCapital: 1e6, annualRate: 5, mode: 'amount', frequency: 'annual', amount: 10000,
    inflationAdjust: true, inflationRate: 2, maxYears: 3,
  });
  close(rows[0].annualWithdrawal, 10000);
  close(rows[1].annualWithdrawal, 10200);
  close(rows[2].annualWithdrawal, 10000 * 1.02 ** 2);
});

test('withdrawals: change is relative to the previous year, including growth', () => {
  const { rows } = simulateWithdrawals({
    startCapital: 100000, annualRate: 10, mode: 'amount', frequency: 'annual', amount: 5000,
    maxYears: 2,
  });
  close(rows[0].change, 0);
  close(rows[1].change, 95000 * 1.1 - 100000);
});

test('withdrawals: monthly and annual amounts are annualised identically', () => {
  const base = { startCapital: 200000, annualRate: 6 };
  const same = (a, b) => {
    assert.equal(a.rows.length, b.rows.length);
    a.rows.forEach((r, i) => close(r.endCapital, b.rows[i].endCapital));
  };
  same(
    simulateWithdrawals({ ...base, mode: 'amount', frequency: 'monthly', amount: 1000 }),
    simulateWithdrawals({ ...base, mode: 'amount', frequency: 'annual', amount: 12000 }),
  );
});

test('withdrawals: a rate is always annual, whatever the frequency', () => {
  const base = { startCapital: 200000, annualRate: 6, mode: 'rate', withdrawalRate: 4 };
  const monthly = simulateWithdrawals({ ...base, frequency: 'monthly' });
  const annual = simulateWithdrawals({ ...base, frequency: 'annual' });
  close(monthly.rows[0].annualWithdrawal, 8000);
  assert.equal(monthly.rows.length, annual.rows.length);
  monthly.rows.forEach((r, i) => close(r.endCapital, annual.rows[i].endCapital));
});

test('withdrawals: capital that never runs out stops at maxYears', () => {
  const { rows, depleted } = simulateWithdrawals({
    startCapital: 100000, annualRate: 7, mode: 'rate', frequency: 'annual', withdrawalRate: 3,
  });
  assert.equal(depleted, false);
  assert.equal(rows.length, 100);
  assert.ok(rows.every((r) => r.endCapital > 0));
});

test('yearLabel: shows the calendar year when a starting year is given', () => {
  assert.equal(yearLabel(1, 2027), '1 (2027)');
  assert.equal(yearLabel(21, 2027), '21 (2047)');
});

test('yearLabel: plain number without a starting year', () => {
  assert.equal(yearLabel(1), '1');
  assert.equal(yearLabel(5, NaN), '5');
});

test('wholeUnits rounds and never returns -0', () => {
  assert.equal(wholeUnits(10.4), 10);
  assert.equal(wholeUnits(10.5), 11);
  assert.ok(Object.is(wholeUnits(-2.2e-16), 0));
  assert.ok(Object.is(wholeUnits(-0.4), 0));
});

test('rounded savings rows add up', () => {
  // Parts that each round up: 0.5 + 0.5 = 1, invested 0.4 rounds down.
  const [row] = roundSavingsRows([{
    year: 1, initialValue: 10.5, monthlyValue: 20.5, totalValue: 31, invested: 0.4, profit: 30.6,
  }]);
  assert.deepEqual(row, {
    year: 1, initialValue: 11, monthlyValue: 21, totalValue: 32, invested: 0, profit: 32,
  });
  for (const r of roundSavingsRows(
    calculate({ initial: 1234.56, monthly: 98.76, annualRate: 6.3, years: 40 }),
  )) {
    assert.equal(r.totalValue, r.initialValue + r.monthlyValue);
    assert.equal(r.profit, r.totalValue - r.invested);
    assert.ok(Number.isInteger(r.totalValue));
  }
});

test('zero interest shows a profit of exactly 0, not -0', () => {
  for (const r of roundSavingsRows(
    calculate({ initial: 0, monthly: 0.1, annualRate: 0, years: 5 }),
  )) {
    assert.ok(Object.is(r.profit, 0));
  }
});

test('rounded withdrawal rows add up', () => {
  const { rows } = simulateWithdrawals({
    startCapital: 123456.78, annualRate: 4.4, mode: 'rate', withdrawalRate: 7.3,
    inflationAdjust: true, inflationRate: 2.7,
  });
  const shown = roundWithdrawalRows(rows);
  assert.equal(shown[0].change, 0);
  shown.forEach((r, i) => {
    assert.equal(r.endCapital, r.startCapital - r.annualWithdrawal);
    if (i > 0) assert.equal(r.change, r.startCapital - shown[i - 1].startCapital);
  });
});
