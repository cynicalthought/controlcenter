import {
  airbnbFor, element, figureList, hasUnmovedEntries, ledgerFor, loadError, loadFigures,
  money, taxYear, today, totalsBy, yearLabel
} from "./tax-data.js";

const grid = document.querySelector("#money-grid");
const note = document.querySelector("#money-note");
let loaded = false;

function card(title, period, lists, empty) {
  const node = element("article", "", "record-card money-card");
  node.append(element("h3", title), element("p", period));
  node.append(...(lists.length ? lists : [element("p", empty, "money-empty")]));
  return node;
}

function ledgerCard(country, entries, date) {
  const year = taxYear(date, country);
  const totals = totalsBy(ledgerFor(entries, country, year), entry => entry.currency);
  return card(country === "UK" ? "UK ledger" : "Greek ledger", `${yearLabel(year, country)} tax year`,
    totals.map(({ currency, gross, fees, withheld, net }) => figureList([
      ["Gross income", money(gross, currency)],
      ["Fees and tax withheld", money(fees + withheld, currency)],
      ["Net income", money(net, currency)]
    ])), "No ledger entries for this tax year.");
}

async function refresh() {
  try {
    const { entries, overrides, report } = await loadFigures();
    const date = today();
    const year = taxYear(date, "UK");
    const airbnb = airbnbFor(report, overrides, year);
    grid.replaceChildren(
      card("UK Airbnb", airbnb ? `${yearLabel(year, "UK")}, recorded to ${airbnb.through}` : yearLabel(year, "UK"),
        airbnb ? [figureList([
          ["Income", money(airbnb.income, "GBP")],
          ["Expenses", money(airbnb.expense, "GBP")],
          ["Profit", money(airbnb.profit, "GBP")]
        ])] : [], "No Airbnb amounts for this tax year."),
      ledgerCard("UK", entries, date),
      ledgerCard("GR", entries, date)
    );
    loaded = true;
    note.textContent = hasUnmovedEntries()
      ? "Some income is saved only in this browser. Open the Income page to add it to these totals." : "";
  } catch (error) {
    note.textContent = loaded ? "These figures may be out of date. Reload to try again." : loadError(error);
  }
  note.hidden = !note.textContent;
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
refresh();
