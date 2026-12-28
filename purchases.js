(() => {
  const API = "/api/purchases";

  const STORE_LABELS = {
    amazon: "Amazon",
    ebay: "eBay",
    skroutz: "Skroutz.gr",
    other: "Other",
  };

  const STATUS_LABELS = {
    ordered: "Ordered",
    shipped: "Shipped",
    in_transit: "In transit",
    out_for_delivery: "Out for delivery",
    delivered: "Delivered",
    returned: "Returned",
    cancelled: "Cancelled",
  };

  const ACTIVE_STATUSES = new Set(["ordered", "shipped", "in_transit", "out_for_delivery"]);

  const summaryPill = document.getElementById("purchases-summary-pill");
  const statActive = document.getElementById("stat-active");
  const statDelivered = document.getElementById("stat-delivered");
  const statSpend = document.getElementById("stat-spend");
  const statTotal = document.getElementById("stat-total");

  const STORE_LOGOS = {
    amazon: { src: "/logos/amazon.svg", alt: "Amazon" },
    ebay: { src: "/logos/ebay.svg", alt: "eBay" },
    skroutz: { src: "/logos/skroutz.svg", alt: "Skroutz.gr" },
    kotsovolos: { src: "/logos/kotsovolos.svg", alt: "Kotsovolos" },
  };

  const statusBanner = document.getElementById("purchases-status");
  const listHeadEl = document.getElementById("purchases-list-head");
  const listEl = document.getElementById("purchases-list");
  const emptyEl = document.getElementById("purchases-empty");
  const emptyTextEl = document.getElementById("purchases-empty-text");
  const queryEl = document.getElementById("purchases-query");
  const storeButtons = Array.from(document.querySelectorAll(".store-filter"));
  const statusFilterEl = document.getElementById("status-filter");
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

  function formatDate(iso) {
    if (!iso) return "";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { dateStyle: "medium" });
  }

  function storeDisplay(p) {
    if (p.store === "other" && p.store_other) return p.store_other;
    return STORE_LABELS[p.store] || "Other";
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

  function updateStats() {
    const active = purchases.filter(p => ACTIVE_STATUSES.has(p.status)).length;
    const delivered = purchases.filter(p => p.status === "delivered").length;
    const totals = { EUR: 0, GBP: 0, USD: 0 };
    for (const p of purchases) {
      if (p.status === "cancelled" || p.status === "returned") continue;
      if (totals[p.currency] !== undefined) totals[p.currency] += p.cost_cents || 0;
    }

    statActive.textContent = String(active);
    statDelivered.textContent = String(delivered);
    statTotal.textContent = String(purchases.length);

    const spendParts = Object.entries(totals)
      .filter(([, cents]) => cents > 0)
      .map(([cur, cents]) => formatMoney(cents, cur));
    statSpend.textContent = spendParts.length ? spendParts.join(" · ") : formatMoney(0, "EUR");

    if (purchases.length === 0) {
      summaryPill.textContent = "No orders yet";
      summaryPill.removeAttribute("data-state");
    } else if (active > 0) {
      summaryPill.textContent = `${active} active ${active === 1 ? "order" : "orders"}`;
      summaryPill.dataset.state = "limited";
    } else {
      summaryPill.textContent = `${purchases.length} ${purchases.length === 1 ? "order" : "orders"} · all delivered`;
      summaryPill.removeAttribute("data-state");
    }
  }

  function storeLogoFor(p) {
    if (STORE_LOGOS[p.store]) return STORE_LOGOS[p.store];
    if (p.store === "other" && /kotsovolos|κωτσόβολος/i.test(p.store_other || "")) {
      return STORE_LOGOS.kotsovolos;
    }
    return null;
  }

  function isKotsovolos(p) {
    return p.store === "other" && /kotsovolos|κωτσόβολος/i.test(p.store_other || "");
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
      const aDone = ACTIVE_STATUSES.has(a.status) ? 0 : 1;
      const bDone = ACTIVE_STATUSES.has(b.status) ? 0 : 1;
      if (aDone !== bDone) return aDone - bDone;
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
      setStatus(error.message || "Could not update status.", "error");
    } finally {
      selectEl.disabled = false;
    }
  }

  function render() {
    updateStats();
    const list = filteredPurchases();
    listEl.replaceChildren();

    if (list.length === 0) {
      if (listHeadEl) listHeadEl.hidden = true;
      listEl.hidden = true;
      emptyEl.hidden = false;
      emptyTextEl.textContent = purchases.length === 0
        ? "No orders tracked yet. Select “Add order” to add your first purchase from Amazon, eBay, Skroutz.gr, or any other store."
        : "No orders match your current filter.";
      return;
    }
    if (listHeadEl) listHeadEl.hidden = false;
    listEl.hidden = false;
    emptyEl.hidden = true;

    const frag = document.createDocumentFragment();
    for (const p of list) {
      const node = rowTpl.content.cloneNode(true);
      const logoImg = node.querySelector(".store-logo-img");
      const logoFallback = node.querySelector(".store-logo-fallback");
      const itemEl = node.querySelector(".purchase-item");
      const metaLine = node.querySelector(".purchase-meta-line");
      const trackingInline = node.querySelector(".tracking-inline");
      const trackingCode = node.querySelector(".tracking-code");
      const copyBtn = node.querySelector(".copy-tracking");
      const trackLink = node.querySelector(".track-link");
      const notesEl = node.querySelector(".purchase-notes");
      const statusBadge = node.querySelector(".status-badge");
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

      const metaParts = [];
      if (p.order_date) metaParts.push(`Ordered ${formatDate(p.order_date)}`);
      if (p.expected_date) {
        const label = p.status === "delivered" ? "Delivered" : "Est.";
        metaParts.push(`${label} ${formatDate(p.expected_date)}`);
      }
      if (p.order_number) metaParts.push(`#${p.order_number}`);
      metaLine.textContent = metaParts.join(" · ");

      if (p.tracking_number || p.tracking_url) {
        trackingInline.hidden = false;
        if (p.tracking_number) {
          trackingCode.textContent = p.tracking_number;
          copyBtn.addEventListener("click", () => copyText(p.tracking_number, copyBtn));
        } else {
          trackingCode.hidden = true;
          copyBtn.hidden = true;
        }
        trackLink.href = p.tracking_url || `https://parcelsapp.com/en/tracking/${encodeURIComponent(p.tracking_number)}`;
      }

      if (p.notes) {
        notesEl.hidden = false;
        notesEl.textContent = p.notes;
      }

      statusBadge.textContent = STATUS_LABELS[p.status] || p.status;
      statusBadge.dataset.status = p.status;
      quickSelect.value = p.status;
      quickSelect.addEventListener("change", () => quickUpdateStatus(p, quickSelect.value, quickSelect));

      costEl.textContent = formatMoney(p.cost_cents, p.currency);

      if (p.order_url) {
        orderLink.hidden = false;
        orderLink.href = p.order_url;
      }

      editBtn.addEventListener("click", () => openDialog(p));
      frag.appendChild(node);
    }
    listEl.appendChild(frag);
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
      currencyInput.value = storeInput.value === "skroutz" ? "EUR" : "EUR";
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
})();
