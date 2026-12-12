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
