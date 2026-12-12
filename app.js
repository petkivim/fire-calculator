import {
  calculate, roundSavingsRows, roundWithdrawalRows, simulateWithdrawals, yearLabel,
} from './calc.js';

const STORAGE_KEY = 'fire-calculator:inputs';
const MAX_YEARS = 100;
const MAX_WITHDRAWAL_YEARS = 100;

const form = document.getElementById('calc-form');
const fields = {
  currency: document.getElementById('currency'),
  initial: document.getElementById('initial'),
  monthly: document.getElementById('monthly'),
  rate: document.getElementById('rate'),
  years: document.getElementById('years'),
  startyear: document.getElementById('startyear'),
  withdraw: document.getElementById('withdraw'),
  wmode: document.getElementById('wmode'),
  wfreq: document.getElementById('wfreq'),
  wamount: document.getElementById('wamount'),
  wrate: document.getElementById('wrate'),
  inflate: document.getElementById('inflate'),
  inflation: document.getElementById('inflation'),
};
const errorEl = document.getElementById('error');
const resultsEl = document.getElementById('results');
const tableBody = document.getElementById('table-body');
const withdrawalsEl = document.getElementById('withdrawals');
const wTableBody = document.getElementById('w-table-body');
const headlineEl = document.getElementById('headline');
const statusEl = document.getElementById('status');

// Screen readers hear one short summary after typing pauses, not every re-rendered table.
const STATUS_DELAY_MS = 600;
let statusTimer;
function announce(text) {
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    statusEl.textContent = text;
  }, STATUS_DELAY_MS);
}

// True once results have been shown; after that an invalid input dims them instead of
// hiding them, so the page does not jump while a field is being retyped.
let hasResults = false;

// True once the starting year comes from the user (typed, or restored from the URL or
// storage). Until then it is not saved, so the default keeps following the current year.
let startYearSet = false;

// True while the page shows a shared link that the visitor has not edited yet. Until then
// the visitor's own saved inputs are neither mixed into the link nor overwritten by it.
let fromLink = false;

const isCheckbox = (el) => el.type === 'checkbox';
const isSelect = (el) => el.tagName === 'SELECT';
const allowedOptions = (el) => Array.from(el.options, (o) => o.value);

/**
 * Restore inputs. A URL with any calculator parameter is a shared link: it is used on its
 * own, over the HTML defaults. Otherwise the inputs saved in localStorage are used.
 */
function restoreInputs() {
  const params = new URLSearchParams(location.search);
  fromLink = Object.keys(fields).some((name) => params.has(name));
  let saved = {};
  if (!fromLink) {
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      saved = {};
    }
  }
  for (const [name, el] of Object.entries(fields)) {
    const value = params.get(name) ?? saved[name];
    if (name === 'startyear') {
      // Default to the current year; an explicit empty value means plain year numbers.
      startYearSet = value != null;
      el.value = value ?? String(new Date().getFullYear());
      continue;
    }
    if (value == null || value === '') continue;
    if (isCheckbox(el)) {
      el.checked = value === '1';
    } else if (isSelect(el)) {
      if (allowedOptions(el).includes(value)) el.value = value;
    } else {
      el.value = value;
    }
  }
}

function persistInputs() {
  const values = {};
  for (const [name, el] of Object.entries(fields)) {
    values[name] = isCheckbox(el) ? (el.checked ? '1' : '0') : el.value.trim();
  }
  if (!startYearSet) delete values.startyear;
  if (!fromLink) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    } catch {
      // Storage may be unavailable (private mode); ignore.
    }
  }
  const params = new URLSearchParams(values);
  history.replaceState(null, '', `${location.pathname}?${params}`);
}

function readNumber(el) {
  const raw = el.value.trim();
  return raw === '' ? NaN : Number(raw);
}

/** Show only the withdrawal inputs that apply to the current choices. */
function syncWithdrawalInputs() {
  const on = fields.withdraw.checked;
  document.getElementById('withdraw-fields').hidden = !on;
  const byRate = fields.wmode.value === 'rate';
  document.getElementById('wamount-field').hidden = byRate;
  document.getElementById('wamount-hint').hidden = byRate;
  document.getElementById('wrate-field').hidden = !byRate;
  // A withdrawal rate is always annual; only a fixed amount can be defined per month.
  document.getElementById('wfreq-field').hidden = byRate;
  const period = fields.wfreq.value === 'monthly' ? 'month' : 'year';
  document.querySelectorAll('[data-period]').forEach((el) => {
    el.textContent = period;
  });
  fields.inflation.disabled = !fields.inflate.checked;
}

function validate() {
  const values = {
    initial: readNumber(fields.initial),
    monthly: readNumber(fields.monthly),
    rate: readNumber(fields.rate),
    years: readNumber(fields.years),
    startyear: readNumber(fields.startyear),
    wamount: readNumber(fields.wamount),
    wrate: readNumber(fields.wrate),
    inflation: readNumber(fields.inflation),
  };
  const errors = [];
  const check = (key, ok, message) => {
    fields[key].setAttribute('aria-invalid', String(!ok));
    if (!ok) errors.push(message);
  };
  const skip = (key) => fields[key].setAttribute('aria-invalid', 'false');

  check('initial', Number.isFinite(values.initial) && values.initial >= 0,
    'Initial investment must be zero or a positive number.');
  check('monthly', Number.isFinite(values.monthly) && values.monthly >= 0,
    'Monthly investment must be zero or a positive number.');
  check('rate', Number.isFinite(values.rate) && values.rate >= 0 && values.rate <= 100,
    'Annual interest rate must be between 0 and 100 %.');
  check('years', Number.isInteger(values.years) && values.years >= 1 && values.years <= MAX_YEARS,
    `Evaluation period must be a whole number of years between 1 and ${MAX_YEARS}.`);
  check('startyear',
    fields.startyear.value.trim() === ''
      || (Number.isInteger(values.startyear) && values.startyear >= 1900 && values.startyear <= 2200),
    'Starting year must be a whole year between 1900 and 2200, or left empty.');

  const withdraw = fields.withdraw.checked;
  const byRate = fields.wmode.value === 'rate';
  if (withdraw && !byRate) {
    check('wamount', Number.isFinite(values.wamount) && values.wamount > 0,
      'Withdrawal amount must be a positive number.');
  } else {
    skip('wamount');
  }
  if (withdraw && byRate) {
    check('wrate', Number.isFinite(values.wrate) && values.wrate > 0 && values.wrate <= 100,
      'Withdrawal rate must be more than 0 % and at most 100 %.');
  } else {
    skip('wrate');
  }
  if (withdraw && fields.inflate.checked) {
    check('inflation',
      Number.isFinite(values.inflation) && values.inflation >= 0 && values.inflation <= 100,
      'Inflation must be between 0 and 100 %.');
  } else {
    skip('inflation');
  }
  return { values, errors };
}

function currencySymbol(currency) {
  const part = new Intl.NumberFormat(undefined, { style: 'currency', currency })
    .formatToParts(0)
    .find((p) => p.type === 'currency');
  return part ? part.value : currency;
}

/** Fill a table body: the first cell of each row is a row header. */
function renderRows(tbody, rows, cellsFn, rowClassFn = () => '') {
  const fragment = document.createDocumentFragment();
  for (const row of rows) {
    const tr = document.createElement('tr');
    const className = rowClassFn(row);
    if (className) tr.className = className;
    cellsFn(row).forEach((text, i) => {
      const cell = document.createElement(i === 0 ? 'th' : 'td');
      if (i === 0) cell.scope = 'row';
      cell.textContent = text;
      tr.appendChild(cell);
    });
    fragment.appendChild(tr);
  }
  tbody.replaceChildren(fragment);
}

/** A headline part shown in bold. */
const strong = (text) => ({ strong: text });

/**
 * Set the headline from plain strings and strong() parts. Built with textContent, never
 * innerHTML, so no input value can ever become markup.
 */
function setHeadline(parts) {
  headlineEl.replaceChildren(...parts.map((part) => {
    if (typeof part === 'string') return document.createTextNode(part);
    const el = document.createElement('strong');
    el.textContent = part.strong;
    return el;
  }));
}

const TOO_LARGE ='The result is too large to show. Lower the amounts, the interest rate or '
  + 'the evaluation period.';

function showError(message) {
  errorEl.textContent = hasResults ? `Results not updated: ${message}` : message;
  errorEl.hidden = false;
  for (const el of [headlineEl, resultsEl, withdrawalsEl]) el.classList.add('stale');
  clearTimeout(statusTimer);
}

function setStale(stale) {
  for (const el of [headlineEl, resultsEl, withdrawalsEl]) el.classList.toggle('stale', stale);
}

function render() {
  syncWithdrawalInputs();

  const currency = fields.currency.value;
  const symbol = currencySymbol(currency);
  document.querySelectorAll('[data-currency-symbol]').forEach((el) => {
    el.textContent = symbol;
  });

  const { values, errors } = validate();
  if (errors.length) {
    showError(errors.join(' '));
    return;
  }

  persistInputs();

  // Show whole amounts only: values are rounded to the nearest integer for display.
  const fmt = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  const rawRows = calculate({
    initial: values.initial,
    monthly: values.monthly,
    annualRate: values.rate,
    years: values.years,
  });
  if (!Number.isFinite(rawRows[rawRows.length - 1].totalValue)) {
    showError(TOO_LARGE);
    return;
  }
  // Round once, so the shown figures add up (total = parts, profit = total − invested).
  const rows = roundSavingsRows(rawRows);
  const label = (n) => yearLabel(n, values.startyear);

  // Simulate the withdrawals before changing the page, so a too-large result leaves the
  // previous results in place.
  const withdraw = fields.withdraw.checked;
  const firstYear = values.years + 1;
  let rawWRows = [];
  let depleted = false;
  if (withdraw) {
    ({ rows: rawWRows, depleted } = simulateWithdrawals({
      startCapital: rawRows[rawRows.length - 1].totalValue,
      annualRate: values.rate,
      mode: fields.wmode.value,
      frequency: fields.wfreq.value,
      amount: values.wamount,
      withdrawalRate: values.wrate,
      inflationAdjust: fields.inflate.checked,
      inflationRate: values.inflation,
      firstYear,
      maxYears: MAX_WITHDRAWAL_YEARS,
    }));
    if (!rawWRows.every((row) => Number.isFinite(row.startCapital))) {
      showError(TOO_LARGE);
      return;
    }
  }

  errorEl.hidden = true;
  setStale(false);
  hasResults = true;
  resultsEl.hidden = false;
  headlineEl.hidden = false;

  const last = rows[rows.length - 1];
  document.getElementById('summary-years').textContent = String(values.years);
  document.getElementById('sum-total').textContent = fmt.format(last.totalValue);
  document.getElementById('sum-invested').textContent = fmt.format(last.invested);
  document.getElementById('sum-profit').textContent = fmt.format(last.profit);

  renderRows(tableBody, rows, (row) => [
    label(row.year),
    fmt.format(row.initialValue),
    fmt.format(row.monthlyValue),
    fmt.format(row.invested),
    fmt.format(row.profit),
    fmt.format(row.totalValue),
  ]);

  const savingsHeadline = [
    strong(fmt.format(last.totalValue)),
    ` after ${values.years} ${values.years === 1 ? 'year' : 'years'}.`,
  ];

  withdrawalsEl.hidden = !withdraw;
  if (!withdraw) {
    setHeadline(savingsHeadline);
    announce(headlineEl.textContent);
    return;
  }

  const wRows = roundWithdrawalRows(rawWRows);

  document.getElementById('w-first-year').textContent = label(firstYear);
  document.getElementById('w-start').textContent = fmt.format(last.totalValue);
  document.getElementById('w-first').textContent = fmt.format(wRows[0].annualWithdrawal);
  const lastW = wRows[wRows.length - 1];
  // Counts the years whose withdrawal was paid in full; the money runs out during the next one.
  const fullYears = wRows.length - 1;
  const nothingWithdrawn = rawWRows[0].annualWithdrawal === 0;
  const yearsWord = fullYears === 1 ? 'year' : 'years';
  let lasts;
  let lastsSentence;
  if (nothingWithdrawn) {
    lasts = 'Nothing is withdrawn (no capital)';
    lastsSentence = ['There is no capital to withdraw.'];
  } else if (depleted) {
    lasts = `${fullYears} full ${yearsWord};`
      + ` runs out during year ${label(lastW.year)}`;
    lastsSentence = [
      'the money lasts ',
      strong(`${fullYears} full ${yearsWord}`),
      ` and runs out during year ${label(lastW.year)}.`,
    ];
  } else {
    lasts = `Over ${MAX_WITHDRAWAL_YEARS} years`;
    lastsSentence = ['the money lasts ', strong(`over ${MAX_WITHDRAWAL_YEARS} years`), '.'];
  }
  document.getElementById('w-lasts').textContent = lasts;

  const raised = fields.inflate.checked ? ', raised yearly by inflation' : '';
  setHeadline(nothingWithdrawn
    ? [...savingsHeadline, ' ', ...lastsSentence]
    : [
      ...savingsHeadline,
      ` Withdrawing ${fmt.format(wRows[0].annualWithdrawal)} a year${raised}, `,
      ...lastsSentence,
    ]);
  announce(headlineEl.textContent);

  // With nothing to withdraw, every row would be the same: show the first one only.
  renderRows(wTableBody, nothingWithdrawn ? wRows.slice(0, 1) : wRows, (row) => [
    label(row.year),
    fmt.format(row.startCapital),
    fmt.format(row.change),
    row.partial ? `${fmt.format(row.annualWithdrawal)} (partial)` : fmt.format(row.annualWithdrawal),
    fmt.format(row.monthlyWithdrawal),
    fmt.format(row.endCapital),
  ], (row) => (row.partial ? 'partial' : ''));
}

restoreInputs();
fields.startyear.addEventListener('input', () => {
  startYearSet = true;
});
// The first edit makes the calculation the visitor's own, so it is saved from then on.
// Registered before render, so that edit is already saved.
form.addEventListener('input', () => {
  fromLink = false;
});
form.addEventListener('input', render);
form.addEventListener('change', render);
form.addEventListener('submit', (e) => e.preventDefault());
render();
