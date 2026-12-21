(() => {
  const API = "/api/passwords";
  const MASK = "••••••••••••••••";

  const summaryEl = document.getElementById("vault-summary");
  const statusEl = document.getElementById("vault-status");
  const gridEl = document.getElementById("vault-grid");
  const emptyEl = document.getElementById("vault-empty");
  const emptyTextEl = document.getElementById("vault-empty-text");
  const queryEl = document.getElementById("vault-query");
  const filterButtons = Array.from(document.querySelectorAll(".vault-filter"));
  const cardTpl = document.getElementById("vault-card-tpl");

  const dialog = document.getElementById("vault-dialog");
  const form = document.getElementById("vault-form");
  const dialogTitle = document.getElementById("vault-dialog-title");
  const dialogError = document.getElementById("vault-dialog-error");
  const addBtn = document.getElementById("add-entry");
  const cancelBtn = document.getElementById("vault-cancel");
  const deleteBtn = document.getElementById("vault-delete");
  const saveBtn = document.getElementById("vault-save");

  const labelInput = document.getElementById("entry-label");
  const kindInput = document.getElementById("entry-kind");
  const serviceInput = document.getElementById("entry-service");
  const usernameInput = document.getElementById("entry-username");
  const secretInput = document.getElementById("entry-secret");
  const secretToggle = document.getElementById("entry-secret-toggle");
  const notesInput = document.getElementById("entry-notes");

  let entries = [];
  let activeFilter = "all";
  let editingId = null;
  let confirmDelete = false;

  const dateFmt = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  function setStatus(message, tone = "") {
    if (!message) {
      statusEl.hidden = true;
      statusEl.textContent = "";
      statusEl.removeAttribute("data-tone");
      return;
    }
    statusEl.hidden = false;
    statusEl.textContent = message;
    if (tone) statusEl.dataset.tone = tone;
    else statusEl.removeAttribute("data-tone");
  }

  function updateSummary() {
    const total = entries.length;
    const keys = entries.filter(e => e.kind === "api_key").length;
    const passwords = total - keys;
    if (total === 0) {
      summaryEl.textContent = "No entries yet";
      return;
    }
    const parts = [];
    if (keys) parts.push(`${keys} API ${keys === 1 ? "key" : "keys"}`);
    if (passwords) parts.push(`${passwords} ${passwords === 1 ? "password" : "passwords"}`);
    summaryEl.textContent = parts.join(" · ");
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
    const prev = label ? label.textContent : "";
    if (label) label.textContent = "Copied";
    if (use) use.setAttribute("href", "#check");
    button.dataset.copied = "true";
    clearTimeout(button._copyTimer);
    button._copyTimer = setTimeout(() => {
      if (label) label.textContent = prev || "Copy";
      if (use) use.setAttribute("href", "#copy");
      delete button.dataset.copied;
    }, 1800);
  }

  function filteredEntries() {
    const q = queryEl.value.trim().toLowerCase();
    return entries.filter(entry => {
      if (activeFilter !== "all" && entry.kind !== activeFilter) return false;
      if (!q) return true;
      return [entry.label, entry.service, entry.username, entry.notes]
        .some(field => (field || "").toLowerCase().includes(q));
    });
  }

  function render() {
    updateSummary();
    const list = filteredEntries();
    gridEl.replaceChildren();

    if (list.length === 0) {
      emptyEl.hidden = false;
      emptyTextEl.textContent = entries.length === 0
        ? "No passwords or API keys saved yet. Select “Add entry” to store your first secret."
        : "No entries match your current filter.";
      return;
    }
    emptyEl.hidden = true;

    const frag = document.createDocumentFragment();
    for (const entry of list) {
      const node = cardTpl.content.cloneNode(true);
      const labelEl = node.querySelector(".vault-label");
      const serviceEl = node.querySelector(".vault-service");
      const kindEl = node.querySelector(".vault-kind");
      const userRow = node.querySelector(".vault-user-row");
      const userEl = node.querySelector(".vault-username");
      const copyUserBtn = node.querySelector(".vault-copy-user");
      const secretLabelEl = node.querySelector(".vault-secret-label");
      const secretEl = node.querySelector(".vault-secret");
      const toggleBtn = node.querySelector(".vault-toggle");
      const copySecretBtn = node.querySelector(".vault-copy-secret");
      const notesEl = node.querySelector(".vault-notes");
      const updatedEl = node.querySelector(".vault-updated");
      const editBtn = node.querySelector(".vault-edit-btn");

      labelEl.textContent = entry.label;
      if (entry.service) {
        serviceEl.hidden = false;
        serviceEl.textContent = entry.service;
      }

      const isKey = entry.kind === "api_key";
      kindEl.textContent = isKey ? "API Key" : "Password";
      kindEl.dataset.kind = entry.kind;
      secretLabelEl.textContent = isKey ? "API Key" : "Password";

      if (entry.username) {
        userRow.hidden = false;
        userEl.textContent = entry.username;
        copyUserBtn.addEventListener("click", () => copyText(entry.username, copyUserBtn));
      }

      secretEl.textContent = MASK;
      secretEl.dataset.revealed = "false";
      toggleBtn.addEventListener("click", () => {
        const revealed = secretEl.dataset.revealed === "true";
        if (revealed) {
          secretEl.textContent = MASK;
          secretEl.dataset.revealed = "false";
          toggleBtn.querySelector("span").textContent = "Show";
          toggleBtn.querySelector("use").setAttribute("href", "#eye");
          toggleBtn.setAttribute("aria-label", "Show secret");
        } else {
          secretEl.textContent = entry.secret;
          secretEl.dataset.revealed = "true";
          toggleBtn.querySelector("span").textContent = "Hide";
          toggleBtn.querySelector("use").setAttribute("href", "#eye-off");
          toggleBtn.setAttribute("aria-label", "Hide secret");
        }
      });

      copySecretBtn.addEventListener("click", () => copyText(entry.secret, copySecretBtn));

      if (entry.notes) {
        notesEl.hidden = false;
        notesEl.textContent = entry.notes;
      }

      const dt = new Date(entry.updated_at);
      updatedEl.dateTime = dt.toISOString();
      updatedEl.textContent = `Updated ${dateFmt.format(dt)}`;

      editBtn.addEventListener("click", () => openDialog(entry));
      frag.appendChild(node);
    }
    gridEl.appendChild(frag);
  }

  function resetDialogSecretVisibility() {
    secretInput.type = "password";
    secretToggle.textContent = "Show";
    secretToggle.setAttribute("aria-label", "Show secret");
  }

  function openDialog(entry = null) {
    editingId = entry ? entry.id : null;
    confirmDelete = false;
    dialogError.hidden = true;
    dialogError.textContent = "";
    resetDialogSecretVisibility();

    if (entry) {
      dialogTitle.textContent = "Edit entry";
      saveBtn.textContent = "Save changes";
      deleteBtn.hidden = false;
      deleteBtn.textContent = "Delete";
      labelInput.value = entry.label;
      kindInput.value = entry.kind;
      serviceInput.value = entry.service || "";
      usernameInput.value = entry.username || "";
      secretInput.value = entry.secret;
      notesInput.value = entry.notes || "";
    } else {
      dialogTitle.textContent = "Add entry";
      saveBtn.textContent = "Save entry";
      deleteBtn.hidden = true;
      form.reset();
      kindInput.value = activeFilter === "password" ? "password" : "api_key";
    }

    dialog.showModal();
    labelInput.focus();
  }

  async function loadEntries() {
    try {
      const response = await fetch(API, { cache: "no-store" });
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!response.ok) throw new Error("Could not load saved entries.");
      const data = await response.json();
      entries = Array.isArray(data.entries) ? data.entries : [];
      setStatus("");
      render();
    } catch (error) {
      summaryEl.textContent = "Unavailable";
      setStatus(error.message || "Could not load saved entries.", "error");
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    dialogError.hidden = true;
    saveBtn.disabled = true;

    const payload = {
      label: labelInput.value.trim(),
      kind: kindInput.value,
      service: serviceInput.value.trim(),
      username: usernameInput.value.trim(),
      secret: secretInput.value,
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
      if (!response.ok) throw new Error(data.error || "Could not save entry.");

      if (editingId) {
        entries = entries.map(item => (item.id === editingId ? data.entry : item));
      } else {
        entries = [data.entry, ...entries];
      }
      entries.sort((a, b) => b.updated_at - a.updated_at || b.id - a.id);
      render();
      dialog.close();
    } catch (error) {
      dialogError.textContent = error.message || "Could not save entry.";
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
      if (!response.ok) throw new Error(data.error || "Could not delete entry.");
      entries = entries.filter(item => item.id !== editingId);
      render();
      dialog.close();
    } catch (error) {
      dialogError.textContent = error.message || "Could not delete entry.";
      dialogError.hidden = false;
      confirmDelete = false;
      deleteBtn.textContent = "Delete";
    } finally {
      deleteBtn.disabled = false;
    }
  });

  secretToggle.addEventListener("click", () => {
    const show = secretInput.type === "password";
    secretInput.type = show ? "text" : "password";
    secretToggle.textContent = show ? "Hide" : "Show";
    secretToggle.setAttribute("aria-label", show ? "Hide secret" : "Show secret");
  });

  addBtn.addEventListener("click", () => openDialog(null));
  cancelBtn.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });

  queryEl.addEventListener("input", render);
  for (const btn of filterButtons) {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter;
      for (const b of filterButtons) b.setAttribute("aria-pressed", String(b === btn));
      render();
    });
  }

  loadEntries();
})();
