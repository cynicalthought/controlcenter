import { airbnbTotals, reportYear, yearLabel } from "./airbnb.js";

const note = document.querySelector("#airbnb-note");
const figures = document.querySelector("#airbnb-figures");
const currency = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

async function read(path) {
  const response = await fetch(path, { headers: { Accept: "application/json" } });
  if (response.status === 401 || response.redirected) throw new Error("session");
  if (!response.ok) throw new Error("request");
  return response.json();
}

async function refresh() {
  try {
    const [{ overrides }, report] = await Promise.all([read("/api/airbnb-months"), read("/airbnb-data.json")]);
    const year = reportYear();
    const totals = airbnbTotals(report, overrides, year);
    figures.hidden = !totals;
    if (totals) {
      for (const field of ["income", "expense", "profit"]) {
        document.querySelector(`#airbnb-${field}`).textContent = currency.format(totals[field] / 100);
      }
    }
    note.textContent = totals
      ? `April ${year} to March ${year + 1}, recorded to ${totals.through}.`
      : `No amounts recorded for ${yearLabel(year)} yet.`;
  } catch (error) {
    if (!figures.hidden) note.textContent = "These figures may be out of date. Reload to try again.";
    else note.textContent = error.message === "session"
      ? "Your session expired. Sign in again to see these figures."
      : "These figures could not be loaded. Reload to try again.";
  }
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
refresh();
