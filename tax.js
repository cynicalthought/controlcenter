import {
  airbnbFor, availableYears, element, figureList, hasUnmovedEntries, ledgerFor, loadError, loadFigures,
  money, taxYearCsv, totalsBy, yearDates, yearLabel
} from "./tax-data.js";

const notice = document.querySelector("#tax-notice");
let figures = null;

function summaryCard(title, rows) {
  const card = element("div", "", "summary-card");
  card.append(element("h3", title), figureList(rows));
  return card;
}

function tableRow(values) {
  const row = element("tr");
  row.append(...values.map(value => element("td", value)));
  return row;
}

function selection(panel) {
  const { country } = panel.dataset;
  const year = Number(panel.querySelector("select").value);
  return {
    country, year,
    entries: ledgerFor(figures.entries, country, year),
    airbnb: country === "UK" ? airbnbFor(figures.report, figures.overrides, year) : null
  };
}

function render(panel) {
  const { country, year, entries, airbnb } = selection(panel);
  const cards = [];
  const rows = [];
  if (airbnb) {
    cards.push(summaryCard("Airbnb report · GBP", [
      ["Income", money(airbnb.income, "GBP")],
      ["Expenses", money(airbnb.expense, "GBP")],
      ["Tax withheld", "Not recorded"],
      ["Profit", money(airbnb.profit, "GBP")]
    ]));
    rows.push(tableRow(["Airbnb report", "Airbnb", "GBP", money(airbnb.income, "GBP"), money(airbnb.expense, "GBP"), "—", money(airbnb.profit, "GBP")]));
  }
  for (const { currency, gross, fees, withheld, net } of totalsBy(entries, entry => entry.currency)) {
    cards.push(summaryCard(`Income ledger · ${currency}`, [
      ["Gross income", money(gross, currency)],
      ["Fees deducted", money(fees, currency)],
      ["Tax withheld", money(withheld, currency)],
      ["Net income", money(net, currency)]
    ]));
  }
  for (const { source, currency, gross, fees, withheld, net } of totalsBy(entries, entry => `${entry.source.toLowerCase()}\n${entry.currency}`)) {
    rows.push(tableRow(["Income ledger", source, currency, money(gross, currency), money(fees, currency), money(withheld, currency), money(net, currency)]));
  }

  const notes = [];
  if (airbnb) notes.push(`Airbnb amounts are monthly, recorded to ${airbnb.through}, and run from 1 April to 31 March.`);
  if (airbnb && entries.some(entry => /airbnb/i.test(entry.source))) {
    notes.push("The ledger also has Airbnb entries for this year. Check that the same income is not in both records.");
  }
  panel.querySelector(".tax-dates").textContent = yearDates(year, country);
  panel.querySelector(".summary").replaceChildren(...cards);
  panel.querySelector("tbody").replaceChildren(...rows);
  panel.querySelector(".table-wrap").hidden = !rows.length;
  panel.querySelector(".tax-notes").textContent = notes.join(" ");
  panel.querySelector(".tax-notes").hidden = !notes.length;
  const empty = panel.querySelector(".tax-empty");
  empty.textContent = `No income recorded for ${yearLabel(year, country)}.`;
  empty.hidden = Boolean(rows.length);
  panel.querySelector(".tax-export").disabled = !rows.length;
}

const panels = [...document.querySelectorAll(".tax-panel")];
for (const panel of panels) {
  panel.querySelector("select").addEventListener("change", () => render(panel));
  panel.querySelector(".tax-export").addEventListener("click", () => {
    const { country, year, entries, airbnb } = selection(panel);
    const url = URL.createObjectURL(new Blob(["\uFEFF", taxYearCsv(country, year, entries, airbnb)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${country === "UK" ? "uk" : "greece"}-tax-year-${yearLabel(year, country).replace("–", "-")}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

async function refresh() {
  try {
    figures = await loadFigures();
    for (const panel of panels) {
      const { country } = panel.dataset;
      const select = panel.querySelector("select");
      const chosen = select.value;
      const years = availableYears(country, figures.entries, figures.report, figures.overrides);
      select.replaceChildren(...years.map(year => new Option(yearLabel(year, country), year)));
      if (years.includes(Number(chosen))) select.value = chosen;
      select.disabled = false;
      render(panel);
    }
    notice.textContent = hasUnmovedEntries()
      ? "Some income is saved only in this browser. Open the Income page to add it to this summary." : "";
  } catch (error) {
    notice.textContent = figures ? "These figures may be out of date. Reload to try again." : loadError(error);
    if (!figures) for (const empty of document.querySelectorAll(".tax-empty")) empty.textContent = "Figures are unavailable.";
  }
  notice.hidden = !notice.textContent;
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
refresh();
