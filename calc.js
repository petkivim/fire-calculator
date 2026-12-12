/**
 * Compound-interest projection used by the FIRE calculator.
 *
 * Convention:
 * - annualRate is the effective annual return: an amount invested for a full
 *   year grows by exactly annualRate %. Interest is credited monthly at the
 *   equivalent monthly rate (1 + annualRate/100)^(1/12) - 1.
 * - Monthly investments are deposited at the beginning of each month, so each
 *   deposit earns interest for the month it is made in: January's deposit earns
 *   12 months of interest by year end, February's 11, ..., December's 1.
 *
 * The math is currency-agnostic: all amounts are in whatever currency the user chose.
 *
 * @param {object} params
 * @param {number} params.initial    Initial investment (>= 0).
 * @param {number} params.monthly    Monthly investment (>= 0).
 * @param {number} params.annualRate Expected annual interest rate in percent (e.g. 7 for 7 %).
 * @param {number} params.years      Evaluation period in whole years (>= 1).
 * @returns {Array<{year: number, initialValue: number, monthlyValue: number,
 *   totalValue: number, invested: number, profit: number}>}
 */
export function calculate({ initial, monthly, annualRate, years }) {
  const monthlyRate = (1 + annualRate / 100) ** (1 / 12) - 1;
  let initialPot = initial;
  let monthlyPot = 0;
  const rows = [];

  for (let year = 1; year <= years; year++) {
    for (let month = 0; month < 12; month++) {
      initialPot *= 1 + monthlyRate;
      monthlyPot = (monthlyPot + monthly) * (1 + monthlyRate);
    }
    const totalValue = initialPot + monthlyPot;
    const invested = initial + monthly * 12 * year;
    rows.push({
      year,
      initialValue: initialPot,
      monthlyValue: monthlyPot,
      totalValue,
      invested,
      profit: totalValue - invested,
    });
  }

  return rows;
}

/**
 * Label for year number n. With a starting year, year 1 is that calendar year,
 * so year n is shown as "n (startYear + n − 1)"; without one, just "n".
 *
 * @param {number} n          Running year number (1-based).
 * @param {number} [startYear] Calendar year of year 1; ignored unless an integer.
 * @returns {string}
 */
export function yearLabel(n, startYear) {
  return Number.isInteger(startYear) ? `${n} (${startYear + n - 1})` : String(n);
}

/**
 * Withdrawal (spending) phase that follows the accumulation phase.
 *
 * Convention:
 * - No new capital is added. The remaining capital keeps growing at annualRate.
 * - Withdrawals are always annualised and taken in one go at the start of each year,
 *   whether the user defined them per month or per year. A monthly figure is multiplied by 12.
 *   A withdrawal rate is always an annual rate; frequency only applies to a fixed amount.
 * - A withdrawal rate is a percentage of the capital when withdrawals start (the "4 % rule"):
 *   it fixes the first year's amount, which is then kept, or raised every year by
 *   inflationRate if inflationAdjust is true.
 * - endCapital is the capital at the end of the year before that year's interest is added:
 *   startCapital − annualWithdrawal. The interest is credited on it at the turn of the year,
 *   so the next year starts with endCapital × (1 + annualRate/100).
 * - change is the year's startCapital minus the previous year's startCapital. The first year
 *   starts with the capital when withdrawals start (the saving phase's final total), so its
 *   change is 0.
 * - The simulation stops after the first year whose endCapital is negative (that year is
 *   included), or after maxYears years.
 *
 * @param {object} params
 * @param {number} params.startCapital    Capital when withdrawals start.
 * @param {number} params.annualRate      Annual interest rate in percent.
 * @param {'amount'|'rate'} params.mode   Fixed sum or a rate of startCapital.
 * @param {'monthly'|'annual'} params.frequency  Whether amount is per month or per year (mode 'amount').
 * @param {number} [params.amount]          Fixed withdrawal per period (mode 'amount').
 * @param {number} [params.withdrawalRate]  Annual withdrawal rate in percent (mode 'rate').
 * @param {boolean} [params.inflationAdjust] Raise the withdrawal every year by inflationRate.
 * @param {number} [params.inflationRate]   Annual inflation in percent.
 * @param {number} [params.firstYear]       Number of the first withdrawal year (default 1).
 * @param {number} [params.maxYears]        Maximum number of years simulated (default 100).
 * @returns {{rows: Array<{year: number, startCapital: number, annualWithdrawal: number,
 *   monthlyWithdrawal: number, endCapital: number, change: number}>, depleted: boolean}}
 */
export function simulateWithdrawals({
  startCapital,
  annualRate,
  mode,
  frequency,
  amount = 0,
  withdrawalRate = 0,
  inflationAdjust = false,
  inflationRate = 0,
  firstYear = 1,
  maxYears = 100,
}) {
  const firstWithdrawal = mode === 'rate'
    ? (startCapital * withdrawalRate) / 100
    : amount * (frequency === 'monthly' ? 12 : 1);
  const growth = 1 + annualRate / 100;
  const inflation = inflationAdjust ? 1 + inflationRate / 100 : 1;

  const rows = [];
  let yearStart = startCapital;
  let previousStart = startCapital;
  for (let n = 0; n < maxYears; n++) {
    const annualWithdrawal = firstWithdrawal * inflation ** n;
    const endCapital = yearStart - annualWithdrawal;
    rows.push({
      year: firstYear + n,
      startCapital: yearStart,
      annualWithdrawal,
      monthlyWithdrawal: annualWithdrawal / 12,
      endCapital,
      change: yearStart - previousStart,
    });
    if (endCapital < 0) return { rows, depleted: true };
    previousStart = yearStart;
    yearStart = endCapital * growth;
  }
  return { rows, depleted: false };
}
