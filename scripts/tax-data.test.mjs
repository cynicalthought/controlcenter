import test from "node:test";
import assert from "node:assert/strict";
import { airbnbFor, availableYears, ledgerFor, taxYear, taxYearCsv, totalsBy, yearLabel } from "../tax-data.js";

const entry = (date, country, currency, gross, fees, withheld, source = "Client") =>
  ({ id: date, source, date, country, currency, gross, fees, withheld });
const report = {
  "2026–27": { months: [{ income: 1000, expense: 300 }, { income: 0, expense: 500 }] },
  "2025–26": { months: Array.from({ length: 12 }, () => ({ income: 100, expense: 10 })) }
};

test("UK tax years change on 6 April and Greek ones on 1 January", () => {
  assert.equal(taxYear("2026-04-05", "UK"), 2025);
  assert.equal(taxYear("2026-04-06", "UK"), 2026);
  assert.equal(taxYear("2027-01-01", "UK"), 2026);
  assert.equal(taxYear("2026-12-31", "GR"), 2026);
  assert.equal(taxYear("2027-01-01", "GR"), 2027);
  assert.equal(yearLabel(2099, "UK"), "2099–00");
  assert.equal(yearLabel(2026, "GR"), "2026");
});

test("ledger totals stay within one country and tax year and never mix currencies", () => {
  const entries = [
    entry("2026-04-05", "UK", "GBP", 9900, 0, 0), entry("2026-04-06", "UK", "GBP", 1000, 100, 200),
    entry("2027-04-05", "UK", "GBP", 500, 0, 50), entry("2026-06-01", "UK", "EUR", 700, 0, 0),
    entry("2026-06-01", "GR", "EUR", 800, 0, 0)
  ];
  const totals = totalsBy(ledgerFor(entries, "UK", 2026), row => row.currency);
  assert.deepEqual(totals.map(({ currency, gross, fees, withheld, net }) => [currency, gross, fees, withheld, net]),
    [["EUR", 700, 0, 0, 700], ["GBP", 1500, 100, 250, 1150]]);
  assert.deepEqual(availableYears("UK", entries, report, [{ year: 2028 }], "2026-12-19"), [2028, 2026, 2025]);
  assert.deepEqual(availableYears("GR", entries, report, [{ year: 2028 }], "2026-12-19"), [2026]);
});

test("Airbnb totals use edited amounts, skip unrecorded months and keep January to March in the starting year", () => {
  const edits = [
    { year: 2026, month: 5, metric: "income", cents: 2000 }, { year: 2026, month: 1, metric: "income", cents: 70 },
    { year: 2025, month: 4, metric: "income", cents: 9999 }
  ];
  const result = airbnbFor(report, edits, 2026);
  assert.deepEqual([result.income, result.expense, result.profit, result.through], [3070, 800, 2270, "Jan 2027"]);
  assert.deepEqual(result.months.map(row => row.period), ["2026-04", "2026-05", "2027-01"]);
  assert.equal(airbnbFor(report, [], 2030), null);
});

test("CSV keeps negative amounts numeric and neutralizes formulas in source names", () => {
  const csv = taxYearCsv("UK", 2026, [entry("2026-05-01", "UK", "GBP", 1000, 0, 0, '=1+1 "x"')], airbnbFor(report, [], 2026));
  const lines = csv.trim().split("\r\n");
  assert.equal(lines.length, 4);
  assert.match(lines[2], /"2026-05","Airbnb","GBP","0\.00","5\.00","","-5\.00"$/);
  assert.match(lines[3], /"'=1\+1 ""x"""/);
});
