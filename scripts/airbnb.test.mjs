import test from "node:test";
import assert from "node:assert/strict";
import { airbnbTotals, reportYear, yearLabel } from "../airbnb.js";

const report = { "2026–27": { months: [{ income: 1000, expense: 300 }, { income: 0, expense: 500 }] } };

test("report years start in April", () => {
  assert.equal(reportYear(new Date(2027, 2, 31)), 2026);
  assert.equal(reportYear(new Date(2027, 3, 1)), 2027);
  assert.equal(yearLabel(2026), "2026–27");
});

test("Airbnb totals use edited amounts, skip unrecorded months and keep January to March in the starting year", () => {
  assert.deepEqual(airbnbTotals(report, [], 2026), { income: 1000, expense: 800, profit: 200, through: "May 2026" });
  const edits = [
    { year: 2026, month: 5, metric: "income", cents: 2000 }, { year: 2026, month: 1, metric: "income", cents: 70 },
    { year: 2025, month: 4, metric: "income", cents: 9999 }
  ];
  assert.deepEqual(airbnbTotals(report, edits, 2026), { income: 3070, expense: 800, profit: 2270, through: "Jan 2027" });
  assert.equal(airbnbTotals(report, [], 2030), null);
});
