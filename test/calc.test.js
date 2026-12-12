import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../calc.js';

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

test('initial investment only compounds monthly', () => {
  const [y1, y2] = calculate({ initial: 10000, monthly: 0, annualRate: 12, years: 2 });
  close(y1.initialValue, 10000 * 1.01 ** 12);
  close(y2.initialValue, 10000 * 1.01 ** 24);
  close(y2.monthlyValue, 0);
  close(y2.invested, 10000);
  close(y2.profit, 10000 * 1.01 ** 24 - 10000);
});

test('monthly deposits at start of month: Jan earns 12 months, Dec earns 1', () => {
  const r = 0.06 / 12;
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
  const r = 0.07 / 12;
  const last = rows[19];
  close(last.initialValue, 10000 * (1 + r) ** 240, 1e-4);
  close(last.monthlyValue, ((500 * ((1 + r) ** 240 - 1)) / r) * (1 + r), 1e-4);
  for (const row of rows) {
    close(row.totalValue, row.initialValue + row.monthlyValue);
    close(row.invested, 10000 + 500 * 12 * row.year);
    close(row.profit, row.totalValue - row.invested);
  }
});
