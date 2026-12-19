"use strict";

const data = JSON.parse(document.querySelector("#report-data").textContent);
const period = document.querySelector("#period");
const rows = document.querySelector("#rows");
const status = document.querySelector("#edit-status");
const editHelp = document.querySelector("#edit-help");
const endpoint = "/api/airbnb-months";
const monthNames = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const metrics = [["income", "Income"], ["expense", "Expenses"], ["profit", "Profit"]];
const currency = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const scaleCurrency = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const money = cents => currency.format(cents / 100);
const overrides = new Map();
let editable = false;

for (const label of Object.keys(data)) period.add(new Option(label, label));
for (const name of monthNames) {
  const heading = document.createElement("th");
  heading.scope = "col";
  heading.textContent = name;
  document.querySelector("#months").append(heading);
}

function key({ year, month, metric }) {
  return `${year}/${month}/${metric}`;
}

function rowFor(sourceMonth, year, index) {
  const month = (index + 3) % 12 + 1;
  const income = overrides.get(key({ year, month, metric: "income" })) ?? sourceMonth?.income;
  const expense = overrides.get(key({ year, month, metric: "expense" })) ?? sourceMonth?.expense;
  const profit = income === undefined || expense === undefined ? undefined : income - expense;
  return { month, income, expense, profit };
}

function renderChart(months) {
  const chart = document.querySelector("#chart");
  chart.style.setProperty("--months", months.length);
  const peak = Math.max(1, ...months.flatMap(row => [row.income ?? 0, row.expense ?? 0]).map(Math.abs));
  const step = Math.max(25000, Math.ceil(peak / 100000) * 25000);
  document.querySelector("#chart-scale").innerHTML = [4, 3, 2, 1, 0]
    .map(tick => `<span>${scaleCurrency.format(tick * step / 100)}</span>`).join("");
  chart.innerHTML = months.map((row, index) => {
    const bars = metrics.slice(0, 2).map(([field, label]) => {
      const value = row[field];
      const size = Math.abs(value ?? 0) * 100 / (4 * step);
      const note = value === undefined ? "No recorded data" : money(value);
      return `<div class="bar ${field}${value < 0 ? " adjustment" : ""}" title="${monthNames[index]} ${label}: ${note}" style="--size:${size}%"></div>`;
    }).join("");
    return `<div class="month"><div class="bars">${bars}</div>${monthNames[index]}</div>`;
  }).join("");
  document.querySelector("#chart-adjustments").hidden =
    !months.some(row => row.income < 0 || row.expense < 0);
}

function moneyCell(row, field, label, index) {
  const value = row[field];
  const text = value === undefined ? "—" : money(value);
  if (!editable || field === "profit") {
    return value === undefined
      ? '<td class="missing" aria-label="No recorded data">—</td>'
      : `<td>${text}</td>`;
  }
  const editingLabel = `Edit ${monthNames[index]} ${label.toLowerCase()}: ${value === undefined ? "no recorded data" : text}`;
  return `<td><button type="button" class="cell-edit${value === undefined ? " missing" : ""}" data-field="${field}" data-month="${row.month}" data-value="${value ?? ""}" aria-label="${editingLabel}">${text}</button></td>`;
}

function render() {
  const selection = period.value;
  const year = Number(selection.slice(0, 4));
  const { months: sourceMonths, source } = data[selection];
  const months = monthNames.map((_, index) => rowFor(sourceMonths[index], year, index));
  const income = months.reduce((sum, row) => sum + (row.income ?? 0), 0);
  const expense = months.reduce((sum, row) => sum + (row.expense ?? 0), 0);
  const totals = [income, expense, income - expense];
  document.querySelector("#summary").innerHTML = metrics.map(([, label], i) =>
    `<div><span>${label}</span><strong>${money(totals[i])}</strong></div>`).join("");

  const coverage = document.querySelector("#coverage");
  const missing = months.some(row => row.income === undefined || row.expense === undefined);
  coverage.hidden = !missing;
  coverage.textContent = "A dash means no amount is recorded. Monthly profit appears once both amounts are recorded. The year’s profit total uses all recorded amounts.";

  renderChart(months);
  document.querySelector("#monthly-caption").textContent = `${selection} monthly breakdown (£)`;
  rows.innerHTML = metrics.map(([field, label]) =>
    `<tr><th scope="row">${label}</th>${months.map((row, i) => moneyCell(row, field, label, i)).join("")}</tr>`).join("");
  document.querySelector("#source").href = `https://docs.google.com/spreadsheets/d/${source}/edit`;
}

function parseAmount(value) {
  const input = value.trim();
  if (!input) return null;
  if (!/^-?£?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(input)) return NaN;
  const [whole, fraction = ""] = input.replace(/[£,-]/g, "").split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > 99999999999) return NaN;
  return input.startsWith("-") ? -cents : cents;
}

function parseCellAmount(value) {
  const input = value.trim();
  if (!input.startsWith("=")) return parseAmount(input);

  const expression = input.slice(1).trim();
  const terms = expression.match(/[+-]?[^+-]+/g);
  if (!terms || terms.join("") !== expression) return NaN;

  // Add signed integer pence so decimal inputs do not accumulate rounding errors.
  let total = 0;
  for (const term of terms) {
    const sign = term.startsWith("-") ? -1 : 1;
    const cents = parseAmount(term.replace(/^[+-]/, ""));
    if (cents === null || Number.isNaN(cents)) return NaN;
    total += sign * cents;
  }
  return Number.isSafeInteger(total) && Math.abs(total) <= 99999999999 ? total : NaN;
}

function beginEdit(button) {
  if (rows.querySelector("form")) return;
  const { field: metric, month, value } = button.dataset;
  const year = Number(period.value.slice(0, 4));
  const cell = button.closest("td");
  const form = document.createElement("form");
  form.className = "cell-editor";
  form.innerHTML = '<input type="text" spellcheck="false" maxlength="120"><div><button type="submit">Save</button><button type="button">Cancel</button></div>';
  const input = form.querySelector("input");
  input.setAttribute("aria-label", button.getAttribute("aria-label").split(":")[0] + " (£)");
  input.value = value === "" ? "" : (Number(value) / 100).toFixed(2);
  const cancel = form.querySelector('button[type="button"]');
  const controls = [...form.elements];
  const finish = () => {
    period.disabled = false;
    cell.replaceChildren(button);
    button.focus({ preventScroll: true });
  };

  status.textContent = "";
  cell.replaceChildren(form);
  period.disabled = true;
  input.focus();
  input.select();
  cancel.addEventListener("click", finish);
  form.addEventListener("keydown", event => {
    if (event.key === "Escape" && !cancel.disabled) finish();
  });
  input.addEventListener("input", () => input.setCustomValidity(""));

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const cents = parseCellAmount(input.value);
    if (Number.isNaN(cents)) {
      input.setCustomValidity("Enter a GBP amount or a formula using + and −, such as =532.15+682.15.");
      input.reportValidity();
      return;
    }
    const change = { year, month: Number(month), metric, cents };
    controls.forEach(control => { control.disabled = true; });
    status.textContent = "Saving…";
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change)
      });
      if (!response.ok) throw new Error(response.status === 401 ? "session" : "write");
      if (cents === null) overrides.delete(key(change));
      else overrides.set(key(change), cents);
      period.disabled = false;
      render();
      rows.querySelector(`button[data-month="${month}"][data-field="${metric}"]`).focus({ preventScroll: true });
      status.textContent = cents === null ? "Original value restored." : "Amount saved.";
    } catch (error) {
      status.textContent = error.message === "session"
        ? "Your session expired. Sign in again before saving this amount."
        : "Could not save this amount. Try again.";
      controls.forEach(control => { control.disabled = false; });
      input.focus();
    }
  });
}

rows.addEventListener("click", event => {
  const button = event.target.closest("button.cell-edit");
  if (button) beginEdit(button);
});
period.addEventListener("change", () => {
  status.textContent = "";
  document.querySelector(".monthly-grid").parentElement.scrollLeft = 0;
  render();
});

const exportButton = document.createElement("button");
exportButton.type = "button";
exportButton.className = "report-export";
exportButton.textContent = "Export CSV";
exportButton.disabled = true;
const controls = document.createElement("div");
controls.className = "report-controls";
const picker = period.closest(".year-picker");
picker.before(controls);
controls.append(picker, exportButton);

exportButton.addEventListener("click", () => {
  const year = Number(period.value.slice(0, 4));
  const amount = cents => cents === undefined ? "" : (cents / 100).toFixed(2);
  const lines = ["Month,Income (GBP),Expenses (GBP),Profit (GBP)"];
  monthNames.forEach((_, index) => {
    const { month, income, expense, profit } = rowFor(data[period.value].months[index], year, index);
    if (income === undefined && expense === undefined) return;
    lines.push([`${index < 9 ? year : year + 1}-${String(month).padStart(2, "0")}`, amount(income), amount(expense), amount(profit)].join(","));
  });
  const url = URL.createObjectURL(new Blob(["\uFEFF", lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `airbnb-${period.value.replace("–", "-")}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

async function loadOverrides() {
  if (location.protocol !== "https:") return render();
  period.disabled = true;
  status.textContent = "Loading saved amounts…";
  try {
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error();
    const saved = await response.json();
    for (const change of saved.overrides) overrides.set(key(change), change.cents);
    editable = true;
    exportButton.disabled = false;
    editHelp.hidden = false;
    status.textContent = "";
  } catch {
    status.textContent = "Saved amounts could not be loaded. Reload to try again.";
  } finally {
    period.disabled = false;
    render();
  }
}

loadOverrides();
