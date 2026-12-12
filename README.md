# FIRE Calculator

A small, static compound-interest calculator for FIRE (financial independence, retire early)
planning. It runs entirely in the browser with plain HTML, CSS and JavaScript. It has no
dependencies and no build step, so GitHub Pages can serve it as is.

## Features

- Inputs: initial investment, monthly investment, expected annual interest rate (%) and
  evaluation period (years).
- Optional starting year (the current year by default, until you change it). With it, the
  tables show each year as its number and calendar year: with 2026 as the starting year,
  year 1 is shown as `1 (2026)`. Clear it to show only year numbers.
- Currency selector (EUR, USD, GBP, SEK, NOK, DKK, CHF, JPY, CAD, AUD). The currency only
  affects formatting. No exchange-rate conversion is done.
- Year-by-year table with, at the end of each year:
  - the initial investment plus its earned interest
  - the value of the monthly investments plus their earned interest
  - the invested capital
  - the earned profit (total value − invested capital)
  - the total value
- Optional withdrawal simulation (on by default) for spending the savings after the
  evaluation period:
  - withdraw a fixed amount, defined per month or per year, or an annual withdrawal rate
  - optionally raise the withdrawal every year by inflation (2 % by default, configurable)
  - year-by-year table with the capital at the start of the year, the change from the
    previous year, the annual and monthly withdrawal, and the capital at the end of the year
    (before interest).
    It runs until the capital runs out (at most 100 years); in that last year only the
    remaining capital is withdrawn, marked "partial". "Capital lasts" counts the years whose
    withdrawal is paid in full; the money runs out during the next year.
- Results update as you type. The inputs are saved in the browser and in the URL, so you can
  bookmark or share a calculation. Opening a shared link shows that calculation without
  touching your own saved inputs; they are replaced only once you edit a field.

## Calculation assumptions

- The interest rate is the effective annual return: an amount invested for a whole year
  grows by exactly that rate (300 000 at 5 % becomes 315 000). Interest is credited
  monthly at the equivalent monthly rate, (1 + rate)^(1/12) − 1 (about 0.407 % for 5 %).
- Monthly investments are made at the beginning of each month. Each one earns interest
  for the month it is made in, so by the end of the year January's investment has earned
  12 months of interest, February's 11, and December's 1.
- In the withdrawal phase no new capital is added, and the capital keeps earning the same
  rate. Withdrawals are annualised and taken in one go at the start of each year, even when
  a fixed amount is defined per month (the monthly amount is multiplied by 12). A
  withdrawal rate is always an annual rate.
- A withdrawal rate is a share of the capital when withdrawals start (the "4 % rule"). It
  fixes the first year's withdrawal, which then stays the same, or rises every year by
  inflation if you choose that option. It is not recomputed from the remaining capital.
- In the withdrawal table, the capital at the end of the year is the capital at the start
  of the year minus the withdrawal, before that year's interest. The interest is added to
  the next year's starting capital. The change compares the capital at the start of the year
  with the previous year's. The first withdrawal year starts with the saving phase's final
  total, so its change is 0.
- A fixed withdrawal amount is in money at the time withdrawals start. It is not raised for
  inflation during the evaluation period, so to plan in today's money, enter the amount
  already raised by the inflation you expect until then.
- Taxes and fees are not taken into account. Inflation only affects the withdrawal amounts.
- Amounts are shown rounded to whole currency units. The parts are rounded first and the
  totals are computed from them, so the shown figures add up (total value = its two parts,
  profit = total value − invested capital, end capital = start capital − withdrawal).

The calculation lives in [`calc.js`](calc.js) as two pure functions, `calculate()` for the
saving phase and `simulateWithdrawals()` for the withdrawal phase.

## Run locally with Docker

```bash
docker compose up --build
```

Then open <http://localhost:8080>. Stop it with `Ctrl+C`, or with `docker compose down`
if you started it with `-d`.

Without Docker Compose:

```bash
docker build -t fire-calculator .
docker run --rm -p 8080:80 fire-calculator
```

## Develop with live reload

For development, use the dev setup instead. It mounts the working folder into the
container, so your edits are served at once and open browser tabs reload by themselves.
There is no need to rebuild or restart:

```bash
docker compose -f docker-compose.dev.yml up
```

Then open <http://localhost:8080>. The inputs are kept in the URL, so a reload keeps them.

Or, with Node installed (18 or later), without Docker:

```bash
npm run dev
```

The dev server is [`scripts/dev-server.js`](scripts/dev-server.js). It has no dependencies
and is not part of the production image, which still serves the files with nginx.

The dev server is reachable only from this computer, and answers only requests addressed
to `localhost`, `127.0.0.1` or `[::1]`. To open it from another device, for example a
phone, publish the port on your network address in a `docker-compose.override.yml` and
list that address in `ALLOWED_HOSTS` (comma-separated).

## Run the tests

The unit tests use Node's built-in test runner (Node 18 or later):

```bash
npm test
```

Or, without Node installed:

```bash
docker run --rm -v "$PWD":/app -w /app node:22-alpine node --test
```

## Publish with GitHub Pages

1. Push the repository to GitHub.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and
   `/ (root)`, and save.

The site is published at `https://<user>.github.io/fire-calculator/`.

## Search engines and sharing

- `index.html` has the title, description, canonical URL, Open Graph and Twitter Card tags,
  and JSON-LD structured data (`WebApplication` and `FAQPage`). The FAQ in the structured
  data must match the visible FAQ on the page word for word, so update both together.
- The canonical URL is `https://petkivim.github.io/fire-calculator/`. The calculator keeps its
  inputs in the URL query string, and the canonical link tells search engines that all those
  URLs are the same page. If the site moves, update the canonical URL in `index.html`,
  `robots.txt` and `sitemap.xml`.
- [`sitemap.xml`](sitemap.xml) lists the page. Update its `lastmod` when the content changes.
- [`robots.txt`](robots.txt) allows all crawlers. Search engines only read `robots.txt` from
  the root of a host, so on a project site (`<user>.github.io/fire-calculator/`) it has no
  effect: submit the sitemap in Google Search Console instead. It takes effect with a custom
  domain or a user site.
- [`favicon.svg`](favicon.svg) is the icon, also used by
  [`manifest.webmanifest`](manifest.webmanifest).

## Disclaimer

This calculator is an illustration, not financial advice.

## License

See [LICENSE](LICENSE).
