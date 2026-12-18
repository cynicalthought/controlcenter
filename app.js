'use strict';

const $ = selector => document.querySelector(selector);
const storageKey = 'control-center.overview.v1';
const aiCacheKey = 'control-center.ai-timers.v1';
const defaults = {
  name: '', format: '12', sort: 'recent',
  tasks: [
    { title: 'Review project proposal', category: 'Work' },
    { title: 'Organize tax documents', category: 'Finance' },
    { title: 'Book dentist appointment', category: 'Personal' },
    { title: 'Plan meals for the week', category: 'Home' },
    { title: 'Send meeting notes', category: 'Work', done: true },
    { title: 'Morning walk', category: 'Health', done: true }
  ],
  links: [
    { label: 'Gmail', url: 'https://mail.google.com/' },
    { label: 'Calendar', url: 'https://calendar.google.com/' },
    { label: 'Google Drive', url: 'https://drive.google.com/' },
    { label: 'Notion', url: 'https://www.notion.so/' },
    { label: 'YouTube', url: 'https://www.youtube.com/' },
    { label: 'Spotify', url: 'https://open.spotify.com/' }
  ]
};

const aiCatalog = [
  { id: 'claude', mark: 'CL', name: 'Claude', plan: 'Claude Code · 5h rolling', defaultWindow: 5, quickHours: 5, usageUrl: 'https://claude.ai/settings/usage' },
  { id: 'codex', mark: 'CX', name: 'Codex', plan: 'ChatGPT / OpenAI · 5h rolling', defaultWindow: 5, quickHours: 5, usageUrl: 'https://chatgpt.com/settings/usage' },
  { id: 'antigravity', mark: 'AG', name: 'Antigravity', plan: 'Gemini & 3rd-party quota', defaultWindow: 5, quickHours: 5, usageUrl: 'https://antigravity.google/' },
  { id: 'cursor', mark: 'CU', name: 'Cursor', plan: 'Grok Build / IDE usage', defaultWindow: 720, quickHours: 24, usageUrl: 'https://cursor.com/dashboard?tab=usage' }
];

// Use local artwork for known services. Custom shortcuts never request remote icons.
const logos = new Map([
  ['mail.google.com', '<path fill="#4285f4" d="M0 9h7v21H2a2 2 0 0 1-2-2Z"/><path fill="#34a853" d="M29 9h7v19a2 2 0 0 1-2 2h-5Z"/><path fill="#ea4335" d="M7 6l11 8L29 6v9L18 23 7 15Z"/><path fill="#c5221f" d="M0 10V7q1-6 7-1v9Z"/><path fill="#fbbc04" d="M36 10V7q-1-6-7-1v9Z"/>'],
  ['calendar.google.com', '<rect x="2" y="2" width="32" height="32" rx="4" fill="#4185f4"/><path fill="#fbbc04" d="M27 9h7v18h-7z"/><path fill="#34a853" d="M9 27h18v7H9z"/><path fill="#ea4335" d="M27 27h7l-7 7z"/><path fill="#fff" d="M9 9h18v18H9zM27 34l7-7v7Z"/><text x="18" y="23" text-anchor="middle" fill="#3679ee" font-family="Arial" font-weight="bold" font-size="13">31</text>'],
  ['drive.google.com', '<path fill="#0f9d58" d="M0 25 12 4h12L6 35Z"/><path fill="#4285f4" d="M0 25h36l-6 10H6Z"/><path fill="#fbbc04" d="M12 4h12l12 21H24Z"/><path fill="#188038" d="M0 25h12L6 35Z"/><path fill="#ea4335" d="M12 4h12l-6 10Z"/><path fill="#1967d2" d="M24 25h12l-6 10Z"/>'],
  ['www.notion.so', '<path fill="white" stroke="#181818" stroke-width="2" d="M2 4 25 2l8 6v24L10 34l-8-7Z"/><path fill="#181818" d="M2 4l8 6 23-2v2l-22 2v22l-9-7Z"/><text x="12" y="29" font-family="Georgia,serif" font-size="22" font-weight="bold">N</text>'],
  ['www.youtube.com', '<rect y="6" width="36" height="25" rx="7" fill="#f21d23"/><path fill="#fff" d="M14 13v11l10-5.5Z"/>'],
  ['open.spotify.com', '<circle cx="18" cy="18" r="17" fill="#1ed760"/><path fill="none" stroke="#17231c" stroke-width="3" d="M7 13q12-4 22 2M8 18q10-3 19 2M10 23q8-2 15 2"/>']
]);

function website(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url;
  } catch {
    return null;
  }
}

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (!data) return defaults;
    if (data.tasks.every(task => typeof task.title === 'string' && typeof task.category === 'string')
      && data.links.every(link => typeof link.label === 'string' && website(link.url))) {
      return { ...defaults, ...data };
    }
  } catch {
    $('#warning').hidden = false;
  }
  return defaults;
}

function loadAiCache() {
  const map = new Map();
  for (const item of aiCatalog) {
    map.set(item.id, {
      provider: item.id,
      status: 'ready',
      reset_at: null,
      window_hours: item.defaultWindow,
      note: '',
      updated_at: 0
    });
  }
  try {
    const cached = JSON.parse(localStorage.getItem(aiCacheKey));
    if (Array.isArray(cached)) {
      for (const row of cached) {
        if (row && map.has(row.provider)) map.set(row.provider, { ...map.get(row.provider), ...row });
      }
    }
  } catch {}
  return map;
}

function saveAiCache() {
  try {
    localStorage.setItem(aiCacheKey, JSON.stringify(Array.from(aiState.values())));
  } catch {}
}

const state = load();
const aiState = loadAiCache();
let filter = 'All';
let undoTimer;
const dialog = $('dialog');
const form = $('form');

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    $('#warning').hidden = false;
  }
}

function formatClock(date) {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', hourCycle: state.format === '12' ? 'h12' : 'h23'
  });
}

function formatResetStamp(ms) {
  const target = new Date(ms);
  const now = new Date();
  const sameDay = target.toDateString() === now.toDateString();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toDateString() === target.toDateString();
  const time = formatClock(target);
  if (sameDay) return 'Today at ' + time;
  if (tomorrow) return 'Tomorrow at ' + time;
  return target.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' at ' + time;
}

function formatCountdown(remainingMs) {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = n => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${hours}h ${pad(mins)}m`;
  if (hours > 0) return `${hours}h ${pad(mins)}m ${pad(secs)}s`;
  return `${mins}m ${pad(secs)}s`;
}

function parseDurationMs(input) {
  const text = input.trim().toLowerCase();
  if (!text) return null;
  const matches = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(d|day|days|h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)\b/g)];
  if (!matches.length) return null;
  let totalMs = 0;
  for (const [, raw, unit] of matches) {
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return null;
    if (unit.startsWith('d')) totalMs += value * 86_400_000;
    else if (unit.startsWith('h')) totalMs += value * 3_600_000;
    else if (unit.startsWith('m')) totalMs += value * 60_000;
    else if (unit.startsWith('s')) totalMs += value * 1_000;
  }
  return totalMs > 0 ? Math.round(totalMs) : null;
}

function toDatetimeLocalValue(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function effectiveTimer(row, now) {
  const hasFutureReset = typeof row.reset_at === 'number' && row.reset_at > now;
  const elapsedReset = typeof row.reset_at === 'number' && row.reset_at <= now;
  if (hasFutureReset) {
    const status = row.status === 'ready' ? 'limited' : row.status;
    const windowMs = (row.window_hours || 5) * 3_600_000;
    const remaining = row.reset_at - now;
    const progress = Math.max(4, Math.min(100, ((windowMs - remaining) / windowMs) * 100));
    return { status, remaining, progress, elapsedReset: false };
  }
  if (row.status === 'watch' && !elapsedReset) {
    return { status: 'watch', remaining: 0, progress: 78, elapsedReset: false };
  }
  return { status: 'ready', remaining: 0, progress: 100, elapsedReset };
}

function renderAiPanel() {
  const grid = $('#ai-grid');
  if (!grid) return;
  const now = Date.now();
  let readyCount = 0;
  let limitedCount = 0;
  let nextReset = null;

  if (!grid.children.length) {
    for (const item of aiCatalog) {
      const card = $('#ai-card-tpl').content.firstElementChild.cloneNode(true);
      card.dataset.provider = item.id;
      const mark = card.querySelector('.ai-mark');
      mark.dataset.provider = item.id;
      mark.textContent = item.mark;
      card.querySelector('.ai-name').textContent = item.name;
      card.querySelector('.ai-plan').textContent = item.plan;
      const link = card.querySelector('.ai-usage-link');
      link.href = item.usageUrl;
      link.setAttribute('aria-label', `Open ${item.name} usage settings`);
      link.title = `Open ${item.name} usage settings`;
      card.querySelector('.ai-edit').onclick = () => editor('timer', item);
      grid.append(card);
    }
  }

  for (const item of aiCatalog) {
    const row = aiState.get(item.id);
    const info = effectiveTimer(row, now);
    const card = grid.querySelector(`.ai-card[data-provider="${item.id}"]`);
    card.dataset.status = info.status;

    const pill = card.querySelector('.ai-pill');
    const countdown = card.querySelector('.ai-countdown');
    const fill = card.querySelector('.ai-meter-fill');
    const meta = card.querySelector('.ai-meta');
    const quick = card.querySelector('.ai-quick');

    if (info.status === 'ready') {
      readyCount++;
      pill.textContent = 'Ready';
      countdown.textContent = 'Available now';
      fill.style.width = '100%';
      meta.textContent = info.elapsedReset
        ? `Reset passed (${formatResetStamp(row.reset_at)})${row.note ? ' · ' + row.note : ''}`
        : (row.note || 'No active cooldown timer');
      quick.textContent = `+${item.quickHours}h limit`;
      quick.classList.remove('ai-btn-primary');
      quick.onclick = () => saveAiTimer({
        provider: item.id,
        status: 'limited',
        reset_at: Date.now() + item.quickHours * 3_600_000,
        window_hours: item.quickHours,
        note: row.note || `${item.quickHours}h usage window`
      });
    } else if (info.status === 'limited') {
      limitedCount++;
      if (!nextReset || row.reset_at < nextReset.reset_at) nextReset = { name: item.name, reset_at: row.reset_at };
      pill.textContent = 'Limited';
      countdown.textContent = formatCountdown(info.remaining);
      fill.style.width = `${info.progress.toFixed(1)}%`;
      meta.textContent = `Resets ${formatResetStamp(row.reset_at)}${row.note ? ' · ' + row.note : ''}`;
      quick.textContent = 'Mark ready';
      quick.classList.add('ai-btn-primary');
      quick.onclick = () => saveAiTimer({
        provider: item.id,
        status: 'ready',
        reset_at: null,
        window_hours: row.window_hours || item.defaultWindow,
        note: ''
      });
    } else {
      readyCount++;
      pill.textContent = 'Watch';
      countdown.textContent = info.remaining > 0 ? formatCountdown(info.remaining) : 'Nearing cap';
      fill.style.width = `${info.progress.toFixed(1)}%`;
      meta.textContent = info.remaining > 0
        ? `Window resets ${formatResetStamp(row.reset_at)}${row.note ? ' · ' + row.note : ''}`
        : (row.note || 'Approaching usage limit');
      quick.textContent = 'Mark ready';
      quick.classList.remove('ai-btn-primary');
      quick.onclick = () => saveAiTimer({
        provider: item.id,
        status: 'ready',
        reset_at: null,
        window_hours: row.window_hours || item.defaultWindow,
        note: ''
      });
    }
  }

  const summary = $('#ai-summary');
  if (limitedCount === 0) {
    summary.dataset.state = 'ready';
    summary.textContent = `All ${aiCatalog.length} subscriptions ready`;
  } else {
    summary.dataset.state = 'limited';
    const nextText = nextReset ? ` · Next reset: ${nextReset.name} (${formatCountdown(nextReset.reset_at - now)})` : '';
    summary.textContent = `${readyCount} of ${aiCatalog.length} ready${nextText}`;
  }
}

async function fetchAiTimers() {
  try {
    const response = await fetch('/api/ai-timers', { headers: { Accept: 'application/json' } });
    if (!response.ok) return;
    const payload = await response.json();
    if (!Array.isArray(payload.timers)) return;
    for (const row of payload.timers) {
      if (row && aiState.has(row.provider)) aiState.set(row.provider, row);
    }
    saveAiCache();
    $('#ai-sync-note').hidden = true;
    renderAiPanel();
  } catch {
    // Keep cached values when offline or viewing locally.
  }
}

async function saveAiTimer(payload) {
  const prev = aiState.get(payload.provider);
  const optimistic = { ...prev, ...payload, updated_at: Date.now() };
  aiState.set(payload.provider, optimistic);
  saveAiCache();
  renderAiPanel();
  try {
    const response = await fetch('/api/ai-timers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: payload.provider,
        status: payload.status,
        reset_at: payload.reset_at,
        window_hours: payload.window_hours,
        note: payload.note || ''
      })
    });
    if (!response.ok) throw new Error('Sync failed');
    const saved = await response.json();
    aiState.set(saved.provider, saved);
    saveAiCache();
    $('#ai-sync-note').hidden = true;
    renderAiPanel();
  } catch {
    $('#ai-sync-note').textContent = 'Could not sync timer to server — saved locally in this browser.';
    $('#ai-sync-note').hidden = false;
  }
}

function updateClock() {
  const now = new Date();
  const hour = now.getHours();
  const period = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  $('#time').textContent = formatClock(now);
  $('#date').textContent = now.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });
  $('#greeting').classList.toggle('personalized', !!state.name);
  $('#greeting').textContent = 'Good ' + period + (state.name ? ', ' + state.name : '') + '.';
}

function renderTasks() {
  const count = state.tasks.length;
  const done = state.tasks.filter(task => task.done).length;
  $('progress').max = count || 1;
  $('progress').value = done;
  $('#summary').textContent = count ? done + ' of ' + count + (count === 1 ? ' task complete' : ' tasks complete') : 'No tasks yet';
  for (const button of $('#filters').children) {
    button.setAttribute('aria-pressed', button.textContent === filter);
  }
  $('#sort-by').value = state.sort;
  const tasks = state.tasks.filter(task => filter === 'All' || !!task.done === (filter === 'Completed'));
  if (state.sort === 'oldest') tasks.reverse();
  if (state.sort === 'name') tasks.sort((a, b) => a.title.localeCompare(b.title));
  if (state.sort === 'category') tasks.sort((a, b) => a.category.localeCompare(b.category));

  const list = $('#task-list');
  list.replaceChildren();
  $('#no-tasks').hidden = tasks.length > 0;
  $('#no-tasks').innerHTML = !count ? '<strong>No tasks yet</strong>Add a task to get started.'
    : filter === 'Completed' ? '<strong>Nothing completed yet</strong>Check off a task to see it here.'
    : '<strong>All caught up</strong>You’ve finished every task.';

  tasks.forEach((task, index) => {
    const row = $('#task-row').content.firstElementChild.cloneNode(true);
    const checkbox = row.querySelector('input');
    const badge = row.querySelector('.badge');
    const button = row.querySelector('button');
    row.querySelector('.task span').textContent = task.title;
    checkbox.checked = !!task.done;
    badge.textContent = badge.dataset.category = task.category;
    badge.hidden = task.category === 'None';
    button.setAttribute('aria-label', 'Edit or delete ' + task.title);
    button.title = 'Edit or delete task';
    button.onclick = () => editor('task', task);
    checkbox.onchange = () => {
      task.done = checkbox.checked;
      save();
      renderTasks();
      const next = list.children[index] || list.lastElementChild;
      (next?.querySelector('input') || $('#filters [aria-pressed=true]')).focus({ preventScroll: true });
    };
    list.append(row);
  });
}

function renderLinks() {
  const list = $('#link-grid');
  list.replaceChildren();
  $('#no-links').hidden = !!state.links.length;
  for (const link of state.links) {
    const card = $('#link-card').content.firstElementChild.cloneNode(true);
    const button = card.querySelector('button');
    const logo = card.querySelector('.logo');
    const url = website(link.url);
    card.querySelector('a').href = url.href;
    card.querySelector('.link-name').textContent = link.label;
    logo.setAttribute('aria-hidden', 'true');
    const art = logos.get(url.hostname);
    if (art) logo.innerHTML = '<svg viewBox="0 0 36 36">' + art + '</svg>';
    else logo.textContent = Array.from(link.label)[0]?.toUpperCase();
    button.setAttribute('aria-label', 'Edit or delete ' + link.label);
    button.title = 'Edit or delete link';
    button.onclick = () => editor('link', link);
    list.append(card);
  }
}

function removeItem(type, item) {
  const items = state[type + 's'];
  const index = items.indexOf(item);
  const render = type === 'task' ? renderTasks : renderLinks;
  items.splice(index, 1);
  dialog.close();
  save();
  render();
  $('#new-' + type).focus({ preventScroll: true });
  const toast = $('#toast');
  toast.hidden = false;
  $('#toast span').textContent = type === 'task' ? 'Task deleted' : 'Link deleted';
  $('#toast button').onclick = () => {
    items.splice(index, 0, item);
    toast.hidden = true;
    save();
    render();
    $('#new-' + type).focus({ preventScroll: true });
  };
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => { toast.hidden = true; }, 9000);
}

function editor(type, item) {
  const settings = type === 'settings';
  const timer = type === 'timer';
  form.reset();
  for (const field of form.querySelectorAll('fieldset')) {
    field.hidden = field.disabled = field.id !== type + '-fields';
  }
  for (const input of form.querySelectorAll('input')) input.setCustomValidity('');

  if (timer) {
    const row = aiState.get(item.id);
    const info = effectiveTimer(row, Date.now());
    $('#dialog-title').textContent = `${item.name} reset timer`;
    $('#save').textContent = 'Save timer';
    $('#remove').hidden = true;
    $('#timer-status').value = info.status === 'ready' ? 'limited' : info.status;
    const validWindows = ['5', '24', '72', '168', '720'];
    const winStr = String(row.window_hours || item.defaultWindow);
    $('#timer-window').value = validWindows.includes(winStr) ? winStr : '5';
    $('#timer-duration').value = '';
    $('#timer-exact').value = info.remaining > 0 ? toDatetimeLocalValue(row.reset_at) : '';
    $('#timer-note').value = row.note || '';
    for (const preset of form.querySelectorAll('.ai-preset')) {
      preset.onclick = () => {
        const key = preset.dataset.preset;
        if (key === 'clear') {
          $('#timer-status').value = 'ready';
          $('#timer-duration').value = '';
          $('#timer-exact').value = '';
          $('#timer-note').value = '';
        } else {
          $('#timer-status').value = 'limited';
          $('#timer-duration').value = key;
          $('#timer-exact').value = '';
          if (key === '5h') $('#timer-window').value = '5';
          if (key === '24h') $('#timer-window').value = '24';
          if (key === '7d') $('#timer-window').value = '168';
        }
      };
    }
  } else {
    $('#dialog-title').textContent = settings ? 'Settings' : (item ? 'Edit ' : 'Add ') + type;
    $('#save').textContent = settings || item ? 'Save changes' : 'Add ' + type;
    $('#remove').hidden = !item;
    $('#remove').onclick = () => removeItem(type, item);
    if (settings) {
      $('#name').value = state.name;
      $('#format').value = state.format;
    } else if (item) {
      for (const field of form.querySelectorAll('fieldset:enabled input, fieldset:enabled select')) {
        field.value = item[field.id];
      }
    }
  }

  form.onsubmit = event => {
    event.preventDefault();
    if (timer) {
      const status = $('#timer-status').value;
      const window_hours = Number($('#timer-window').value) || item.defaultWindow;
      const durationRaw = $('#timer-duration').value.trim();
      const exactRaw = $('#timer-exact').value.trim();
      const note = $('#timer-note').value.trim();
      let reset_at = null;
      if (status !== 'ready') {
        if (durationRaw) {
          const delta = parseDurationMs(durationRaw);
          if (!delta) {
            $('#timer-duration').setCustomValidity('Enter a duration like "4h 45m", "63h", or "30m".');
            $('#timer-duration').reportValidity();
            return;
          }
          reset_at = Date.now() + delta;
        } else if (exactRaw) {
          const parsed = new Date(exactRaw).getTime();
          if (!Number.isFinite(parsed)) {
            $('#timer-exact').setCustomValidity('Choose a valid date and time.');
            $('#timer-exact').reportValidity();
            return;
          }
          reset_at = parsed;
        } else if (status === 'limited') {
          reset_at = Date.now() + window_hours * 3_600_000;
        }
      }
      saveAiTimer({ provider: item.id, status, reset_at, window_hours, note });
      dialog.close();
      return;
    }

    if (settings) {
      state.name = $('#name').value.trim();
      state.format = $('#format').value;
      updateClock();
      renderAiPanel();
    } else if (type === 'task') {
      const task = { title: $('#title').value.trim(), category: $('#category').value };
      if (item) Object.assign(item, task);
      else {
        state.tasks.unshift(task);
        filter = 'All';
      }
      renderTasks();
    } else {
      const raw = $('#url').value.trim();
      const url = website(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : 'https://' + raw);
      if (!url) {
        $('#url').setCustomValidity('Enter an HTTP or HTTPS website address.');
        $('#url').reportValidity();
        return;
      }
      const link = { label: $('#label').value.trim(), url: url.href };
      if (item) Object.assign(item, link);
      else state.links.push(link);
      renderLinks();
    }
    save();
    dialog.close();
    if (item && !timer) $('#new-' + type).focus({ preventScroll: true });
  };
  dialog.showModal();
  const focusTarget = timer ? $('#timer-duration') : form.querySelector('input:enabled');
  focusTarget?.focus();
}

form.oninput = ({ target }) => {
  target.setCustomValidity(target.required && !target.value.trim() ? 'Enter a value.' : '');
};
$('#filters').onclick = ({ target }) => {
  if (target.tagName === 'BUTTON') {
    filter = target.textContent;
    renderTasks();
  }
};
$('#sort-by').onchange = event => {
  state.sort = event.target.value;
  save();
  renderTasks();
};
$('#cancel').onclick = () => dialog.close();
$('#new-task').onclick = () => editor('task');
$('#new-link').onclick = () => editor('link');
$('#preferences').onclick = () => editor('settings');
updateClock();
setInterval(updateClock, 15000);
renderTasks();
renderLinks();
renderAiPanel();
fetchAiTimers();
setInterval(renderAiPanel, 1000);
