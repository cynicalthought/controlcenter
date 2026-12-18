"use strict";

const storageKey = "controlcenter.income.v1";
const countries = { UK: "United Kingdom", GR: "Greece" };
const currencies = { UK: "GBP", GR: "EUR" };
const form = document.querySelector("#entry-form");
const filters = document.querySelector("#filters");
const exportButton = document.querySelector("#export");
const storageWarning = document.querySelector("#storage-warning");
const status = document.querySelector("#entry-status");
const submitButton = form.querySelector('button[type="submit"]');
const submitHeading = document.querySelector("#entry-heading");

let entries = readEntries();
let editingId = null;

function isEntry(entry) {
  return entry && typeof entry.id === "string" && typeof entry.source === "string" &&
    typeof entry.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
    Object.hasOwn(countries, entry.country) && Object.values(currencies).includes(entry.currency) &&
    Number.isSafeInteger(entry.gross) && entry.gross > 0 &&
    Number.isSafeInteger(entry.fees ?? 0) && (entry.fees ?? 0) >= 0 &&
    Number.isSafeInteger(entry.withheld) && entry.withheld >= 0 && entry.withheld + (entry.fees ?? 0) <= entry.gross;
}

function readEntries() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (Array.isArray(saved) && saved.every(isEntry)) return saved;
  } catch {
    // Continue with an empty ledger when browser storage is unavailable.
  }
  storageWarning.textContent = "Saved income could not be loaded from this browser.";
  storageWarning.hidden = false;
  return [];
}

function saveEntries(updated) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(updated));
    storageWarning.hidden = true;
  } catch {
    storageWarning.textContent = "Browser storage is unavailable. Changes last until you close or reload this page.";
    storageWarning.hidden = false;
  }
  entries = updated;
  render();
}

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function money(cents, currency) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(cents / 100);
}

function filteredEntries() {
  const { from, through, country, source } = Object.fromEntries(new FormData(filters));
  const invalid = from && through && from > through;
  document.querySelector("#filter-warning").hidden = !invalid;
  if (invalid) return [];

  const sourceQuery = source.trim().toLowerCase();
  return entries.filter(entry =>
    (!from || entry.date >= from) && (!through || entry.date <= through) &&
    (!country || entry.country === country) && entry.source.toLowerCase().includes(sourceQuery)
  ).sort((a, b) => b.date.localeCompare(a.date));
}

function groupedTotals(visibleEntries, byMonth = false) {
  const totals = new Map();
  for (const entry of visibleEntries) {
    const month = byMonth ? entry.date.slice(0, 7) : "";
    const key = `${month}:${entry.country}:${entry.currency}`;
    const group = totals.get(key) ?? { month, country: entry.country, currency: entry.currency, gross: 0, fees: 0, withheld: 0 };
    group.gross += entry.gross;
    group.fees += entry.fees ?? 0;
    group.withheld += entry.withheld;
    totals.set(key, group);
  }
  return [...totals.keys()].sort().reverse().map(key => totals.get(key));
}

function renderSummary(visibleEntries) {
  const cards = [];
  for (const { country, currency, gross, fees, withheld } of groupedTotals(visibleEntries)) {
    const card = element("div", "");
    card.className = "summary-card";
    card.append(element("h3", `${countries[country]} · ${currency}`));
    const breakdown = document.createElement("dl");
    for (const [label, cents] of [["Gross income", gross], ["Fees deducted", fees], ["Tax withheld", withheld], ["Net income", gross - fees - withheld]]) {
      breakdown.append(element("dt", label), element("dd", money(cents, currency)));
    }
    card.append(breakdown);
    cards.push(card);
  }
  document.querySelector("#summary").replaceChildren(...cards);
}

function renderMonthly(visibleEntries) {
  document.querySelector("#monthly").hidden = !visibleEntries.length;
  const rows = groupedTotals(visibleEntries, true).map(({ month, country, currency, gross, fees, withheld }) => {
    const row = document.createElement("tr");
    for (const value of [
      month, countries[country], currency, money(gross, currency), money(fees, currency),
      money(withheld, currency), money(gross - fees - withheld, currency)
    ]) {
      row.append(element("td", value));
    }
    return row;
  });
  document.querySelector("#monthly-totals").replaceChildren(...rows);
}

function render() {
  const visibleEntries = filteredEntries();
  renderSummary(visibleEntries);
  renderMonthly(visibleEntries);
  document.querySelector("#records").hidden = !visibleEntries.length;
  const empty = document.querySelector("#empty");
  empty.hidden = Boolean(visibleEntries.length);
  empty.textContent = entries.length ? "No entries match the current filters." : "No income entries yet.";
  exportButton.disabled = !visibleEntries.length;

  const rows = visibleEntries.map(entry => {
    const row = document.createElement("tr");
    for (const value of [
      entry.date, entry.source, countries[entry.country], money(entry.gross, entry.currency),
      money(entry.fees ?? 0, entry.currency), money(entry.withheld, entry.currency),
      money(entry.gross - (entry.fees ?? 0) - entry.withheld, entry.currency)
    ]) {
      row.append(element("td", value));
    }
    const actions = document.createElement("td");
    for (const label of ["Edit", "Delete"]) {
      const button = element("button", label);
      button.type = "button";
      button.className = "secondary";
      button.dataset.action = label;
      button.dataset.id = entry.id;
      button.setAttribute("aria-label", `${label} entry for ${entry.source} on ${entry.date}`);
      actions.append(button);
    }
    row.append(actions);
    return row;
  });
  document.querySelector("#entries").replaceChildren(...rows);
}

const cancel = element("button", "Cancel edit");
cancel.type = "button";
cancel.className = "secondary";
cancel.hidden = true;
form.append(cancel);

function resetForm() {
  form.reset();
  form.elements.withheld.setCustomValidity("");
  form.elements.source.setCustomValidity("");
  editingId = null;
  submitButton.textContent = "Add entry";
  submitHeading.textContent = "Add income";
  cancel.hidden = true;
}

form.elements.country.addEventListener("change", () => {
  form.elements.currency.value = currencies[form.elements.country.value];
});

form.addEventListener("input", () => {
  form.elements.withheld.setCustomValidity("");
  form.elements.source.setCustomValidity("");
});

form.addEventListener("submit", event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const source = data.source.trim();
  if (!source) {
    form.elements.source.setCustomValidity("Enter the name of the income source.");
    form.elements.source.reportValidity();
    return;
  }
  const gross = Math.round(Number(data.gross) * 100);
  const fees = Math.round(Number(data.fees) * 100);
  const withheld = Math.round(Number(data.withheld) * 100);
  if (fees + withheld > gross) {
    form.elements.withheld.setCustomValidity("Fees and tax withheld together cannot exceed gross income.");
    form.elements.withheld.reportValidity();
    return;
  }

  const entry = {
    id: editingId ?? crypto.randomUUID(),
    source, date: data.date, country: data.country, currency: data.currency, gross, fees, withheld
  };
  if (!isEntry(entry)) {
    status.textContent = "Enter a date with a four-digit year and valid amounts.";
    return;
  }
  const updated = editingId ? entries.map(saved => saved.id === editingId ? entry : saved) : [...entries, entry];
  saveEntries(updated);
  status.textContent = editingId ? "Entry updated." : "Entry added.";
  resetForm();
  form.elements.source.focus();
});

document.querySelector("#entries").addEventListener("click", event => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  const entry = entries.find(saved => saved.id === button.dataset.id);
  if (!entry) return;

  if (button.dataset.action === "Edit") {
    form.elements.withheld.setCustomValidity("");
    form.elements.source.setCustomValidity("");
    for (const name of ["source", "date", "country", "currency"]) form.elements[name].value = entry[name];
    form.elements.gross.value = (entry.gross / 100).toFixed(2);
    form.elements.fees.value = ((entry.fees ?? 0) / 100).toFixed(2);
    form.elements.withheld.value = (entry.withheld / 100).toFixed(2);
    editingId = entry.id;
    submitButton.textContent = "Save changes";
    submitHeading.textContent = "Edit income";
    cancel.hidden = false;
    status.textContent = "";
    form.elements.source.focus();
    return;
  }
  if (window.confirm(`Delete the income entry for ${entry.source} on ${entry.date}?`)) {
    if (editingId === entry.id) resetForm();
    saveEntries(entries.filter(saved => saved.id !== entry.id));
    status.textContent = "Entry deleted.";
    form.elements.source.focus();
  }
});

cancel.addEventListener("click", () => {
  resetForm();
  status.textContent = "";
  form.elements.source.focus();
});
filters.addEventListener("input", render);
filters.addEventListener("reset", () => setTimeout(render, 0));

function csvField(value) {
  const text = String(value);
  const safe = /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

exportButton.addEventListener("click", () => {
  const rows = [["Date received", "Source", "Country", "Currency", "Gross income", "Fees deducted", "Tax withheld", "Net income"]];
  for (const entry of filteredEntries()) {
    rows.push([
      entry.date, entry.source, countries[entry.country], entry.currency,
      (entry.gross / 100).toFixed(2), ((entry.fees ?? 0) / 100).toFixed(2),
      (entry.withheld / 100).toFixed(2), ((entry.gross - (entry.fees ?? 0) - entry.withheld) / 100).toFixed(2)
    ]);
  }
  const csv = rows.map(row => row.map(csvField).join(",")).join("\r\n") + "\r\n";
  const downloadUrl = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = "controlcenter-income.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
});

render();
