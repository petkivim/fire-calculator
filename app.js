import { calculate } from './calc.js';

const STORAGE_KEY = 'fire-calculator:inputs';
const CURRENCIES = ['EUR', 'USD', 'GBP', 'SEK', 'NOK', 'DKK', 'CHF', 'JPY', 'CAD', 'AUD'];
const MAX_YEARS = 100;

const form = document.getElementById('calc-form');
const fields = {
  currency: document.getElementById('currency'),
  initial: document.getElementById('initial'),
  monthly: document.getElementById('monthly'),
  rate: document.getElementById('rate'),
  years: document.getElementById('years'),
};
const errorEl = document.getElementById('error');
const resultsEl = document.getElementById('results');
const tableBody = document.getElementById('table-body');

/** Restore inputs: URL query string wins over localStorage, which wins over HTML defaults. */
function restoreInputs() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    saved = {};
  }
  const params = new URLSearchParams(location.search);
  for (const [name, el] of Object.entries(fields)) {
    const value = params.get(name) ?? saved[name];
    if (value == null || value === '') continue;
    if (name === 'currency' && !CURRENCIES.includes(value)) continue;
    el.value = value;
  }
}

function persistInputs(values) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch {
    // Storage may be unavailable (private mode); ignore.
  }
  const params = new URLSearchParams(values);
  history.replaceState(null, '', `${location.pathname}?${params}`);
}

function readNumber(el) {
  const raw = el.value.trim();
  return raw === '' ? NaN : Number(raw);
}

function validate() {
  const values = {
    initial: readNumber(fields.initial),
    monthly: readNumber(fields.monthly),
    rate: readNumber(fields.rate),
    years: readNumber(fields.years),
  };
  const errors = [];
  const check = (key, ok, message) => {
    fields[key].setAttribute('aria-invalid', String(!ok));
    if (!ok) errors.push(message);
  };
  check('initial', Number.isFinite(values.initial) && values.initial >= 0,
    'Initial investment must be zero or a positive number.');
  check('monthly', Number.isFinite(values.monthly) && values.monthly >= 0,
    'Monthly investment must be zero or a positive number.');
  check('rate', Number.isFinite(values.rate) && values.rate >= 0 && values.rate <= 100,
    'Annual interest rate must be between 0 and 100 %.');
  check('years', Number.isInteger(values.years) && values.years >= 1 && values.years <= MAX_YEARS,
    `Evaluation period must be a whole number of years between 1 and ${MAX_YEARS}.`);
  return { values, errors };
}

function currencySymbol(currency) {
  const part = new Intl.NumberFormat(undefined, { style: 'currency', currency })
    .formatToParts(0)
    .find((p) => p.type === 'currency');
  return part ? part.value : currency;
}

function render() {
  const currency = fields.currency.value;
  const symbol = currencySymbol(currency);
  document.querySelectorAll('[data-currency-symbol]').forEach((el) => {
    el.textContent = symbol;
  });

  const { values, errors } = validate();
  if (errors.length) {
    errorEl.textContent = errors.join(' ');
    errorEl.hidden = false;
    resultsEl.hidden = true;
    return;
  }
  errorEl.hidden = true;
  resultsEl.hidden = false;

  persistInputs({
    currency,
    initial: fields.initial.value.trim(),
    monthly: fields.monthly.value.trim(),
    rate: fields.rate.value.trim(),
    years: fields.years.value.trim(),
  });

  // Show whole amounts only: values are rounded to the nearest integer for display.
  const fmt = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  const rows = calculate({
    initial: values.initial,
    monthly: values.monthly,
    annualRate: values.rate,
    years: values.years,
  });

  const last = rows[rows.length - 1];
  document.getElementById('summary-years').textContent = String(values.years);
  document.getElementById('sum-total').textContent = fmt.format(last.totalValue);
  document.getElementById('sum-invested').textContent = fmt.format(last.invested);
  document.getElementById('sum-profit').textContent = fmt.format(last.profit);

  const fragment = document.createDocumentFragment();
  for (const row of rows) {
    const tr = document.createElement('tr');
    const cells = [
      String(row.year),
      fmt.format(row.initialValue),
      fmt.format(row.monthlyValue),
      fmt.format(row.totalValue),
      fmt.format(row.invested),
      fmt.format(row.profit),
    ];
    cells.forEach((text, i) => {
      const cell = document.createElement(i === 0 ? 'th' : 'td');
      if (i === 0) cell.scope = 'row';
      cell.textContent = text;
      tr.appendChild(cell);
    });
    fragment.appendChild(tr);
  }
  tableBody.replaceChildren(fragment);
}

restoreInputs();
form.addEventListener('input', render);
form.addEventListener('submit', (e) => e.preventDefault());
render();
