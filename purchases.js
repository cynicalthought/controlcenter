(() => {
  const API = "/api/purchases";

  const STORE_LABELS = {
    amazon: "Amazon",
    ebay: "eBay",
    skroutz: "Skroutz.gr",
    other: "Other",
  };

  const STORE_LOGOS = {
    amazon: { src: "/logos/amazon.svg", alt: "Amazon" },
    ebay: { src: "/logos/ebay.svg", alt: "eBay" },
    skroutz: { src: "/logos/skroutz.svg", alt: "Skroutz.gr" },
    kotsovolos: { src: "/logos/kotsovolos.svg", alt: "Kotsovolos" },
  };

  const ACTIVE_STATUSES = new Set(["ordered", "shipped", "in_transit", "out_for_delivery"]);
  const CLOSED_STATUSES = new Set(["cancelled", "returned"]);

  const summaryPill = document.getElementById("purchases-summary-pill");
  const statActive = document.getElementById("stat-active");
  const statDelivered = document.getElementById("stat-delivered");
  const statSpendEur = document.getElementById("stat-spend-eur");
  const statSpendGbp = document.getElementById("stat-spend-gbp");

  const statusBanner = document.getElementById("purchases-status");
  const groupsEl = document.getElementById("purchases-groups");
  const emptyEl = document.getElementById("purchases-empty");
  const emptyTextEl = document.getElementById("purchases-empty-text");
  const queryEl = document.getElementById("purchases-query");
  const storeButtons = Array.from(document.querySelectorAll(".store-filter"));
  const statusFilterEl = document.getElementById("status-filter");
  const groupTpl = document.getElementById("purchase-group-tpl");
  const rowTpl = document.getElementById("purchase-row-tpl");

  const dialog = document.getElementById("purchase-dialog");
  const form = document.getElementById("purchase-form");
  const dialogTitle = document.getElementById("purchase-dialog-title");
  const dialogError = document.getElementById("purchase-dialog-error");
  const addBtn = document.getElementById("add-purchase");
  const cancelBtn = document.getElementById("purchase-cancel");
  const deleteBtn = document.getElementById("purchase-delete");
  const saveBtn = document.getElementById("purchase-save");

  const itemInput = document.getElementById("p-item");
  const storeInput = document.getElementById("p-store");
  const storeOtherWrap = document.getElementById("p-store-other-wrap");
  const storeOtherInput = document.getElementById("p-store-other");
  const statusInput = document.getElementById("p-status");
  const costInput = document.getElementById("p-cost");
  const currencyInput = document.getElementById("p-currency");
  const orderDateInput = document.getElementById("p-order-date");
  const expectedDateInput = document.getElementById("p-expected-date");
  const orderNumberInput = document.getElementById("p-order-number");
  const trackingNumberInput = document.getElementById("p-tracking-number");
  const trackingUrlInput = document.getElementById("p-tracking-url");
  const orderUrlInput = document.getElementById("p-order-url");
  const notesInput = document.getElementById("p-notes");

  let purchases = [];
  let activeStore = "all";
  let editingId = null;
  let confirmDelete = false;

  const formatters = {
    EUR: new Intl.NumberFormat(undefined, { style: "currency", currency: "EUR" }),
    GBP: new Intl.NumberFormat(undefined, { style: "currency", currency: "GBP" }),
    USD: new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }),
  };

  function formatMoney(cents, currency) {
    const fmt = formatters[currency] || formatters.EUR;
    return fmt.format((cents || 0) / 100);
  }

  function formatShortDate(iso) {
    if (!iso) return "";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  function formatCompactDate(iso) {
    if (!iso) return "";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }

  function storeDisplay(p) {
    if (p.store === "other" && p.store_other) return p.store_other;
    return STORE_LABELS[p.store] || "Other";
  }

  function isKotsovolos(p) {
    return p.store === "other" && /kotsovolos|κωτσόβολος/i.test(p.store_other || "");
  }

  function storeLogoFor(p) {
    if (STORE_LOGOS[p.store]) return STORE_LOGOS[p.store];
    if (isKotsovolos(p)) return STORE_LOGOS.kotsovolos;
    return null;
  }

  function setStatus(message, tone = "") {
    if (!message) {
      statusBanner.hidden = true;
      statusBanner.textContent = "";
      statusBanner.removeAttribute("data-tone");
      return;
    }
    statusBanner.hidden = false;
    statusBanner.textContent = message;
    if (tone) statusBanner.dataset.tone = tone;
    else statusBanner.removeAttribute("data-tone");
  }

  async function copyText(text, button) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    const label = button.querySelector("span");
    const use = button.querySelector("use");
    if (label) label.textContent = "Copied";
    if (use) use.setAttribute("href", "#check");
    button.dataset.copied = "true";
    clearTimeout(button._copyTimer);
    button._copyTimer = setTimeout(() => {
      if (label) label.textContent = "Copy";
      if (use) use.setAttribute("href", "#copy");
      delete button.dataset.copied;
    }, 1800);
  }

  function summarizeTotals(list) {
    const totals = { EUR: 0, GBP: 0, USD: 0 };
    for (const p of list) {
      if (CLOSED_STATUSES.has(p.status)) continue;
      if (totals[p.currency] !== undefined) totals[p.currency] += p.cost_cents || 0;
    }
    return totals;
  }

  function formatTotalsLine(totals) {
    return Object.entries(totals)
      .filter(([, cents]) => cents > 0)
      .map(([cur, cents]) => formatMoney(cents, cur))
      .join(" · ");
  }

  function updateStats() {
    const active = purchases.filter(p => ACTIVE_STATUSES.has(p.status)).length;
    const delivered = purchases.filter(p => p.status === "delivered").length;
    const totals = summarizeTotals(purchases);

    statActive.textContent = String(active);
    statDelivered.textContent = String(delivered);
    statSpendEur.textContent = formatMoney(totals.EUR, "EUR");
    statSpendGbp.textContent = formatMoney(totals.GBP, "GBP");

    if (purchases.length === 0) {
      summaryPill.textContent = "No orders yet";
      summaryPill.removeAttribute("data-state");
    } else if (active > 0) {
      summaryPill.textContent = `${active} active · ${purchases.length} total`;
      summaryPill.dataset.state = "limited";
    } else {
      summaryPill.textContent = `${purchases.length} ${purchases.length === 1 ? "order" : "orders"} · all delivered`;
      summaryPill.removeAttribute("data-state");
    }
  }

  function filteredPurchases() {
    const q = queryEl.value.trim().toLowerCase();
    const sf = statusFilterEl.value;
    return purchases.filter(p => {
      if (activeStore === "kotsovolos") {
        if (!isKotsovolos(p)) return false;
      } else if (activeStore === "other") {
        if (p.store !== "other" || isKotsovolos(p)) return false;
      } else if (activeStore !== "all" && p.store !== activeStore) {
        return false;
      }
      if (sf === "active" && !ACTIVE_STATUSES.has(p.status)) return false;
      if (sf !== "all" && sf !== "active" && p.status !== sf) return false;
      if (!q) return true;
      return [p.item, storeDisplay(p), p.order_number, p.tracking_number, p.notes]
        .some(field => (field || "").toLowerCase().includes(q));
    });
  }

  function sortPurchases(list) {
    return list.sort((a, b) => {
      if (a.order_date !== b.order_date) return (b.order_date || "").localeCompare(a.order_date || "");
      return (b.updated_at - a.updated_at) || (b.id - a.id);
    });
  }

  async function quickUpdateStatus(purchase, nextStatus, selectEl) {
    selectEl.disabled = true;
    try {
      const payload = {
        item: purchase.item,
        store: purchase.store,
        store_other: purchase.store_other || "",
        status: nextStatus,
        cost_cents: purchase.cost_cents,
        currency: purchase.currency,
        order_date: purchase.order_date || "",
        expected_date: purchase.expected_date || "",
        order_number: purchase.order_number || "",
        tracking_number: purchase.tracking_number || "",
        tracking_url: purchase.tracking_url || "",
        order_url: purchase.order_url || "",
        notes: purchase.notes || "",
      };
      const response = await fetch(`${API}/${purchase.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not update status.");
      purchases = sortPurchases(purchases.map(item => (item.id === purchase.id ? data.purchase : item)));
      setStatus("");
      render();
    } catch (error) {
      selectEl.value = purchase.status;
      selectEl.dataset.status = purchase.status;
      setStatus(error.message || "Could not update status.", "error");
    } finally {
      selectEl.disabled = false;
    }
  }

  function buildRow(p) {
    const node = rowTpl.content.cloneNode(true);
    const logoImg = node.querySelector(".store-logo-img");
    const logoFallback = node.querySelector(".store-logo-fallback");
    const itemEl = node.querySelector(".purchase-item");
    const orderNumChip = node.querySelector(".order-num-chip");
    const trackingInline = node.querySelector(".tracking-inline");
    const trackingCode = node.querySelector(".tracking-code");
    const copyBtn = node.querySelector(".copy-tracking");
    const trackLink = node.querySelector(".track-link");
    const notesEl = node.querySelector(".purchase-notes");
    const datePrimary = node.querySelector(".date-primary");
    const dateSecondary = node.querySelector(".date-secondary");
    const quickSelect = node.querySelector(".quick-status");
    const costEl = node.querySelector(".purchase-cost");
    const orderLink = node.querySelector(".order-link");
    const editBtn = node.querySelector(".edit-purchase");

    const logo = storeLogoFor(p);
    if (logo) {
      logoImg.hidden = false;
      logoImg.src = logo.src;
      logoImg.alt = logo.alt;
    } else {
      logoFallback.hidden = false;
      logoFallback.textContent = storeDisplay(p);
    }

    itemEl.textContent = p.item;

    if (p.order_number) {
      orderNumChip.hidden = false;
      orderNumChip.textContent = `#${p.order_number}`;
    }

    if (p.tracking_number || p.tracking_url) {
      trackingInline.hidden = false;
      if (p.tracking_number) {
        trackingCode.hidden = false;
        trackingCode.textContent = p.tracking_number;
        copyBtn.hidden = false;
        copyBtn.addEventListener("click", () => copyText(p.tracking_number, copyBtn));
      }
      trackLink.href = p.tracking_url || `https://parcelsapp.com/en/tracking/${encodeURIComponent(p.tracking_number)}`;
    }

    if (p.notes) {
      notesEl.hidden = false;
      notesEl.textContent = p.notes;
    }

    datePrimary.textContent = p.order_date ? formatShortDate(p.order_date) : "—";
    if (p.expected_date) {
      dateSecondary.hidden = false;
      const prefix = p.status === "delivered" ? "Del." : "Est.";
      dateSecondary.textContent = `${prefix} ${formatCompactDate(p.expected_date)}`;
    }

    quickSelect.value = p.status;
    quickSelect.dataset.status = p.status;
    quickSelect.addEventListener("change", () => quickUpdateStatus(p, quickSelect.value, quickSelect));

    costEl.textContent = formatMoney(p.cost_cents, p.currency);

    if (p.order_url) {
      orderLink.hidden = false;
      orderLink.href = p.order_url;
    }

    editBtn.addEventListener("click", () => openDialog(p));
    return node;
  }

  function render() {
    updateStats();
    const list = filteredPurchases();
    groupsEl.replaceChildren();

    if (list.length === 0) {
      groupsEl.hidden = true;
      emptyEl.hidden = false;
      emptyTextEl.textContent = purchases.length === 0
        ? "No orders tracked yet. Select “Add order” to add your first purchase from Amazon, eBay, Skroutz.gr, or any other store."
        : "No orders match your current filter.";
      return;
    }
    groupsEl.hidden = false;
    emptyEl.hidden = true;

    const groups = [
      { key: "active", title: "Active & in transit", items: list.filter(p => ACTIVE_STATUSES.has(p.status)) },
      { key: "delivered", title: "Delivered", items: list.filter(p => p.status === "delivered") },
      { key: "closed", title: "Cancelled & returned", items: list.filter(p => CLOSED_STATUSES.has(p.status)) },
    ];

    const frag = document.createDocumentFragment();
    for (const g of groups) {
      if (g.items.length === 0) continue;
      const gNode = groupTpl.content.cloneNode(true);
      const wrap = gNode.querySelector(".purchase-group");
      wrap.dataset.group = g.key;
      gNode.querySelector(".group-name").textContent = g.title;
      gNode.querySelector(".group-count").textContent = String(g.items.length);
      const sub = formatTotalsLine(summarizeTotals(g.items));
      gNode.querySelector(".group-subtotal").textContent = g.key === "closed" ? "Excluded from spend" : sub;

      const listContainer = gNode.querySelector(".purchases-list");
      for (const p of g.items) {
        listContainer.appendChild(buildRow(p));
      }
      frag.appendChild(gNode);
    }
    groupsEl.appendChild(frag);
  }

  function syncStoreOtherVisibility() {
    const isOther = storeInput.value === "other";
    storeOtherWrap.hidden = !isOther;
    storeOtherInput.required = isOther;
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function openDialog(purchase = null) {
    editingId = purchase ? purchase.id : null;
    confirmDelete = false;
    dialogError.hidden = true;
    dialogError.textContent = "";

    if (purchase) {
      dialogTitle.textContent = "Edit order";
      saveBtn.textContent = "Save changes";
      deleteBtn.hidden = false;
      deleteBtn.textContent = "Delete";
      itemInput.value = purchase.item;
      storeInput.value = purchase.store;
      storeOtherInput.value = purchase.store_other || "";
      statusInput.value = purchase.status;
      costInput.value = purchase.cost_cents ? (purchase.cost_cents / 100).toFixed(2) : "";
      currencyInput.value = purchase.currency || "EUR";
      orderDateInput.value = purchase.order_date || "";
      expectedDateInput.value = purchase.expected_date || "";
      orderNumberInput.value = purchase.order_number || "";
      trackingNumberInput.value = purchase.tracking_number || "";
      trackingUrlInput.value = purchase.tracking_url || "";
      orderUrlInput.value = purchase.order_url || "";
      notesInput.value = purchase.notes || "";
    } else {
      dialogTitle.textContent = "Add order";
      saveBtn.textContent = "Save order";
      deleteBtn.hidden = true;
      form.reset();
      if (activeStore === "kotsovolos") {
        storeInput.value = "other";
        storeOtherInput.value = "Kotsovolos";
      } else {
        storeInput.value = activeStore !== "all" ? activeStore : "amazon";
      }
      statusInput.value = "ordered";
      currencyInput.value = "EUR";
      orderDateInput.value = todayIso();
    }

    syncStoreOtherVisibility();
    dialog.showModal();
    itemInput.focus();
  }

  async function loadPurchases() {
    try {
      const response = await fetch(API, { cache: "no-store" });
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!response.ok) throw new Error("Could not load purchases.");
      const data = await response.json();
      purchases = sortPurchases(Array.isArray(data.purchases) ? data.purchases : []);
      setStatus("");
      render();
    } catch (error) {
      summaryPill.textContent = "Unavailable";
      setStatus(error.message || "Could not load purchases.", "error");
    }
  }

  const SYNC_LABELS = { skroutz: "Skroutz.gr", ebay: "eBay", amazon_uk: "Amazon.co.uk", amazon_de: "Amazon.de" };
  const SYNC_LATE_MS = 12 * 60 * 60 * 1000;

  async function loadSync() {
    const line = document.getElementById("purchases-sync");
    try {
      const response = await fetch("/api/purchase-sync", { cache: "no-store" });
      if (!response.ok) return;
      const { sources } = await response.json();
      if (!sources.length) return;
      const when = ms => new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      const names = list => list.map(row => SYNC_LABELS[row.source]).join(", ");
      const failed = sources.filter(row => !row.ok);
      const late = sources.filter(row => row.ok && Date.now() - row.checked_at > SYNC_LATE_MS);
      const parts = [`Stores last checked ${when(Math.max(...sources.map(row => row.checked_at)))}.`];
      if (failed.length) parts.push(`Could not read ${names(failed)}. You may need to sign in there again.`);
      if (late.length) parts.push(`${names(late)} not checked for over 12 hours.`);
      line.textContent = parts.join(" ");
      if (failed.length || late.length) line.dataset.tone = "error";
      else line.removeAttribute("data-tone");
      line.hidden = false;
    } catch {
      // The order list does not depend on this line.
    }
  }

  // Show orders added by the automatic check when returning to this page.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || dialog.open) return;
    loadPurchases();
    loadSync();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    dialogError.hidden = true;
    saveBtn.disabled = true;

    const parsedCost = costInput.value.trim() === "" ? 0 : Math.round(Number(costInput.value) * 100);
    if (!Number.isSafeInteger(parsedCost) || parsedCost < 0) {
      dialogError.textContent = "Enter a valid non-negative cost.";
      dialogError.hidden = false;
      saveBtn.disabled = false;
      return;
    }

    const payload = {
      item: itemInput.value.trim(),
      store: storeInput.value,
      store_other: storeInput.value === "other" ? storeOtherInput.value.trim() : "",
      status: statusInput.value,
      cost_cents: parsedCost,
      currency: currencyInput.value,
      order_date: orderDateInput.value.trim(),
      expected_date: expectedDateInput.value.trim(),
      order_number: orderNumberInput.value.trim(),
      tracking_number: trackingNumberInput.value.trim(),
      tracking_url: trackingUrlInput.value.trim(),
      order_url: orderUrlInput.value.trim(),
      notes: notesInput.value.trim(),
    };

    try {
      const url = editingId ? `${API}/${editingId}` : API;
      const method = editingId ? "PUT" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save order.");

      if (editingId) {
        purchases = purchases.map(item => (item.id === editingId ? data.purchase : item));
      } else {
        purchases = [data.purchase, ...purchases];
      }
      purchases = sortPurchases(purchases);
      render();
      dialog.close();
    } catch (error) {
      dialogError.textContent = error.message || "Could not save order.";
      dialogError.hidden = false;
    } finally {
      saveBtn.disabled = false;
    }
  });

  deleteBtn.addEventListener("click", async () => {
    if (!editingId) return;
    if (!confirmDelete) {
      confirmDelete = true;
      deleteBtn.textContent = "Confirm delete";
      return;
    }
    dialogError.hidden = true;
    deleteBtn.disabled = true;
    try {
      const response = await fetch(`${API}/${editingId}`, { method: "DELETE" });
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not delete order.");
      purchases = purchases.filter(item => item.id !== editingId);
      render();
      dialog.close();
    } catch (error) {
      dialogError.textContent = error.message || "Could not delete order.";
      dialogError.hidden = false;
      confirmDelete = false;
      deleteBtn.textContent = "Delete";
    } finally {
      deleteBtn.disabled = false;
    }
  });

  storeInput.addEventListener("change", syncStoreOtherVisibility);
  addBtn.addEventListener("click", () => openDialog(null));
  cancelBtn.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });

  queryEl.addEventListener("input", render);
  statusFilterEl.addEventListener("change", render);
  for (const btn of storeButtons) {
    btn.addEventListener("click", () => {
      activeStore = btn.dataset.store;
      for (const b of storeButtons) b.setAttribute("aria-pressed", String(b === btn));
      render();
    });
  }

  loadPurchases();
  loadSync();
})();
