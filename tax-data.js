// Shared tax-year figures for the Overview and the tax-year summary. All amounts are whole pence or cents.
export const countries = { UK: "United Kingdom", GR: "Greece" };
const airbnbMonths = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

export function money(cents, currency) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(cents / 100);
}

export function today(now = new Date()) {
  const pad = value => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The UK tax year runs from 6 April to 5 April; the Greek one is the calendar year.
export function taxYear(date, country) {
  const year = Number(date.slice(0, 4));
  return country === "UK" && date.slice(5) < "04-06" ? year - 1 : year;
}

export function yearLabel(year, country) {
  return country === "UK" ? `${year}–${String(year + 1).slice(-2)}` : String(year);
}

export function yearDates(year, country) {
  return country === "UK" ? `6 April ${year} to 5 April ${year + 1}` : `1 January to 31 December ${year}`;
}

export function ledgerFor(entries, country, year) {
  return entries.filter(entry => entry.country === country && taxYear(entry.date, country) === year)
    .sort((a, b) => a.date.localeCompare(b.date) || a.source.localeCompare(b.source));
}

// Amounts in different currencies are never added together.
export function totalsBy(entries, keyOf) {
  const groups = new Map();
  for (const entry of entries) {
    const key = keyOf(entry);
    const group = groups.get(key) ?? { source: entry.source, currency: entry.currency, gross: 0, fees: 0, withheld: 0, net: 0 };
    group.gross += entry.gross;
    group.fees += entry.fees;
    group.withheld += entry.withheld;
    group.net += entry.gross - entry.fees - entry.withheld;
    groups.set(key, group);
  }
  return [...groups.keys()].sort().map(key => groups.get(key));
}

// Report years start in April. Amounts edited on the report replace the imported ones.
export function airbnbFor(report, overrides, year) {
  const label = Object.keys(report).find(name => Number(name.slice(0, 4)) === year);
  const imported = label ? report[label].months : [];
  const edited = new Map(overrides.filter(row => row.year === year).map(row => [`${row.month}/${row.metric}`, row.cents]));
  const months = airbnbMonths.map((name, index) => {
    const month = (index + 3) % 12 + 1;
    const calendarYear = index < 9 ? year : year + 1;
    return {
      name: `${name} ${calendarYear}`,
      period: `${calendarYear}-${String(month).padStart(2, "0")}`,
      income: edited.get(`${month}/income`) ?? imported[index]?.income,
      expense: edited.get(`${month}/expense`) ?? imported[index]?.expense
    };
  }).filter(row => row.income !== undefined || row.expense !== undefined);
  if (!months.length) return null;
  const income = months.reduce((sum, row) => sum + (row.income ?? 0), 0);
  const expense = months.reduce((sum, row) => sum + (row.expense ?? 0), 0);
  return { months, income, expense, profit: income - expense, through: months.at(-1).name };
}

export function availableYears(country, entries, report, overrides, date = today()) {
  const years = new Set([taxYear(date, country)]);
  for (const entry of entries) if (entry.country === country) years.add(taxYear(entry.date, country));
  if (country === "UK") {
    for (const name of Object.keys(report)) years.add(Number(name.slice(0, 4)));
    for (const row of overrides) years.add(row.year);
  }
  return [...years].sort((a, b) => b - a);
}

const amount = cents => (cents / 100).toFixed(2);

function csvField(value) {
  const text = String(value);
  const number = /^-?\d+\.\d{2}$/.test(text);
  const safe = !number && /^\s*[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

// One row per Airbnb month and ledger entry, without total rows, so a spreadsheet can sum each column.
export function taxYearCsv(country, year, entries, airbnb) {
  const label = yearLabel(year, country);
  const rows = [["Tax year", "Country", "Record", "Date or month", "Source", "Currency", "Gross income", "Fees or expenses", "Tax withheld", "Net"]];
  for (const row of airbnb?.months ?? []) {
    rows.push([label, countries[country], "Airbnb report", row.period, "Airbnb", "GBP",
      row.income === undefined ? "" : amount(row.income), row.expense === undefined ? "" : amount(row.expense), "",
      amount((row.income ?? 0) - (row.expense ?? 0))]);
  }
  for (const entry of entries) {
    rows.push([label, countries[country], "Income ledger", entry.date, entry.source, entry.currency,
      amount(entry.gross), amount(entry.fees), amount(entry.withheld), amount(entry.gross - entry.fees - entry.withheld)]);
  }
  return rows.map(row => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}

async function read(path) {
  const response = await fetch(path, { headers: { Accept: "application/json" } });
  if (response.status === 401 || response.redirected) throw new Error("session");
  if (!response.ok) throw new Error("request");
  return response.json();
}

export async function loadFigures() {
  const [{ entries }, { overrides }, report] = await Promise.all([
    read("/api/income"), read("/api/airbnb-months"), read("/airbnb-data.json")
  ]);
  return { entries, overrides, report };
}

export function loadError(error) {
  return error.message === "session"
    ? "Your session expired. Sign in again to see these figures."
    : "These figures could not be loaded. Reload to try again.";
}

// Entries from before the ledger moved to the database stay in the browser until the Income page opens there.
export function hasUnmovedEntries() {
  try {
    const saved = JSON.parse(localStorage.getItem("controlcenter.income.v1"));
    return Array.isArray(saved) && saved.length > 0;
  } catch {
    return false;
  }
}

export function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function figureList(rows) {
  const list = element("dl", "", "figures");
  for (const [label, value] of rows) list.append(element("dt", label), element("dd", value));
  return list;
}
