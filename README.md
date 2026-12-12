# FIRE Calculator

A small, static compound-interest calculator for FIRE (financial independence, retire early)
planning. It runs entirely in the browser with plain HTML, CSS and JavaScript. It has no
dependencies and no build step, so GitHub Pages can serve it as is.

## Features

- Inputs: initial investment, monthly investment, expected annual interest rate (%) and
  evaluation period (years).
- Currency selector (EUR, USD, GBP, SEK, NOK, DKK, CHF, JPY, CAD, AUD). The currency only
  affects formatting. No exchange-rate conversion is done.
- Year-by-year table with, at the end of each year:
  - the initial investment plus its earned interest
  - the value of the monthly investments plus their earned interest
  - the total value
  - the invested capital
  - the earned profit (total value − invested capital)
- Results update as you type. The inputs are saved in the browser and in the URL, so you can
  bookmark or share a calculation.

## Calculation assumptions

- The interest rate is the effective annual return: an amount invested for a whole year
  grows by exactly that rate (300 000 at 5 % becomes 315 000). Interest is credited
  monthly at the equivalent monthly rate, (1 + rate)^(1/12) − 1 (about 0.407 % for 5 %).
- Monthly investments are made at the beginning of each month. Each one earns interest
  for the month it is made in, so by the end of the year January's investment has earned
  12 months of interest, February's 11, and December's 1.
- Taxes, fees and inflation are not taken into account.

The calculation lives in [`calc.js`](calc.js) as a pure function, `calculate()`.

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

## Disclaimer

This calculator is an illustration, not financial advice.

## License

See [LICENSE](LICENSE).
