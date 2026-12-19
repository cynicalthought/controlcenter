'use strict';

const $ = selector => document.querySelector(selector);
const storageKey = 'control-center.overview.v1';
const aiCacheKey = 'control-center.ai-timers.v1';
const aiUsageCacheKey = 'control-center.ai-usage.v1';
const defaults = { name: '', format: '12' };

const aiCatalog = [
  { id: 'claude', logo: 'logos/claude.svg', name: 'Claude', plan: 'Session and weekly usage', defaultWindow: 5, quickHours: 5, usageUrl: 'https://claude.ai/settings/usage' },
  { id: 'codex', logo: 'logos/codex.svg', logoKind: 'lockup', name: 'Codex', plan: 'Session and weekly usage', defaultWindow: 5, quickHours: 5, usageUrl: 'https://chatgpt.com/settings/usage' },
  { id: 'antigravity', logo: 'logos/antigravity.svg', name: 'Antigravity', plan: 'Gemini and Claude/GPT', defaultWindow: 5, quickHours: 5, usageUrl: 'https://antigravity.google/' },
  { id: 'cursor', logo: 'logos/cursor.svg', name: 'Cursor', plan: 'Model and overall usage', defaultWindow: 720, quickHours: 24, usageUrl: 'https://cursor.com/dashboard?tab=usage' }
];

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (!data || typeof data !== 'object') return defaults;
    return {
      name: typeof data.name === 'string' ? data.name : '',
      format: data.format === '24' ? '24' : '12'
    };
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

function loadAiUsageCache() {
  const map = new Map();
  try {
    const cached = JSON.parse(localStorage.getItem(aiUsageCacheKey));
    if (Array.isArray(cached)) {
      for (const row of cached) {
        if (row && aiCatalog.some(item => item.id === row.provider) && Array.isArray(row.windows)) {
          map.set(row.provider, row);
        }
      }
    }
  } catch {}
  return map;
}

function saveAiUsageCache() {
  try {
    localStorage.setItem(aiUsageCacheKey, JSON.stringify(Array.from(aiUsageState.values())));
  } catch {}
}

const state = load();
const aiState = loadAiCache();
const aiUsageState = loadAiUsageCache();
let timerSaveFailed = false;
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
  const time = formatClock(target).replace(' ', '\u00a0');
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

function displayWindowLabel(label) {
  return String(label || '')
    .replace(/^Gemini Models · /, 'Gemini · ')
    .replace(/^Claude and GPT models · /, 'Claude/GPT · ');
}

function formatPercent(value) {
  if (value >= 99.5 && value < 100) return value.toFixed(1) + '%';
  if (value < 10) return (Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, '') + '%';
  return Math.round(value) + '%';
}

// A reading taken before a window's reset no longer applies once that reset passes.
function currentWindow(window, checkedAt, now) {
  const reset = typeof window.resets_at === 'number' && window.resets_at <= now && checkedAt < window.resets_at;
  return reset ? { ...window, used_percent: 0 } : window;
}

function liveUsageView(snapshot, now) {
  const checkedAt = snapshot?.checked_at || 0;
  const windows = (Array.isArray(snapshot?.windows) ? snapshot.windows : [])
    .map(window => currentWindow(window, checkedAt, now));
  const peak = windows.reduce((max, window) => Math.max(max, Number(window.used_percent) || 0), 0);
  const blocking = windows.filter(window => Number(window.used_percent) >= 99.5);
  const watching = windows.filter(window => Number(window.used_percent) >= 80);
  const status = blocking.length ? 'limited' : watching.length ? 'watch' : windows.length ? 'ready' : 'waiting';
  const future = list => list
    .filter(window => typeof window.resets_at === 'number' && window.resets_at > now)
    .sort((a, b) => a.resets_at - b.resets_at)[0] || null;
  const constrain = future(blocking.length ? blocking : watching.length ? watching : windows);
  return { status, peak, windows, constrain, checked_at: checkedAt };
}

function renderWindowList(card, windows, now) {
  const list = card.querySelector('.ai-windows');
  list.replaceChildren();
  for (const window of windows) {
    const item = document.createElement('li');
    const used = Number(window.used_percent) || 0;
    item.dataset.level = used >= 99.5 ? 'limited' : used >= 80 ? 'watch' : 'ready';
    const name = document.createElement('span');
    name.textContent = displayWindowLabel(window.label);
    const value = document.createElement('strong');
    value.textContent = formatPercent(used);
    const reset = document.createElement('small');
    reset.textContent = typeof window.resets_at === 'number'
      ? (window.resets_at > now ? formatResetStamp(window.resets_at) : 'Reset passed')
      : 'Idle';
    item.append(name, value, reset);
    list.append(item);
  }
}

function renderAiPanel() {
  const grid = $('#ai-grid');
  if (!grid) return;
  const now = Date.now();
  let readyCount = 0;
  let limitedCount = 0;
  let watchCount = 0;
  let waitingCount = 0;
  let nextReset = null;
  let oldestRead = null;

  if (!grid.children.length) {
    for (const item of aiCatalog) {
      const card = $('#ai-card-tpl').content.firstElementChild.cloneNode(true);
      card.dataset.provider = item.id;
      const mark = card.querySelector('.ai-mark');
      mark.dataset.provider = item.id;
      if (item.logoKind) mark.dataset.kind = item.logoKind;
      const logo = document.createElement('img');
      logo.src = item.logo;
      logo.alt = '';
      logo.width = item.logoKind === 'lockup' ? 92 : 34;
      logo.height = 34;
      mark.append(logo);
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
    const live = aiUsageState.get(item.id);
    const row = aiState.get(item.id);
    const card = grid.querySelector(`.ai-card[data-provider="${item.id}"]`);
    const pill = card.querySelector('.ai-pill');
    const countdown = card.querySelector('.ai-countdown');
    const fill = card.querySelector('.ai-meter-fill');
    const meta = card.querySelector('.ai-meta');
    const quick = card.querySelector('.ai-quick');
    const edit = card.querySelector('.ai-edit');
    const windows = card.querySelector('.ai-windows');

    if (live) {
      const info = liveUsageView(live, now);
      card.dataset.status = info.status;
      card.dataset.source = 'live';
      quick.hidden = true;
      edit.hidden = true;
      fill.style.width = `${Math.max(0, Math.min(100, info.peak)).toFixed(1)}%`;
      renderWindowList(card, info.windows, now);
      if (info.checked_at && (!oldestRead || info.checked_at < oldestRead)) oldestRead = info.checked_at;

      if (info.status === 'ready') {
        readyCount++;
        pill.textContent = 'Ready';
        countdown.textContent = 'Available now';
        meta.textContent = info.constrain
          ? `Peak ${formatPercent(info.peak)} · resets ${formatResetStamp(info.constrain.resets_at)}`
          : `Peak ${formatPercent(info.peak)}`;
      } else if (info.status === 'limited') {
        limitedCount++;
        if (info.constrain && (!nextReset || info.constrain.resets_at < nextReset.reset_at)) {
          nextReset = { name: item.name, reset_at: info.constrain.resets_at };
        }
        pill.textContent = 'Limited';
        countdown.textContent = info.constrain ? formatCountdown(info.constrain.resets_at - now) : 'Limit reached';
        meta.textContent = info.constrain
          ? `${displayWindowLabel(info.constrain.label)} resets ${formatResetStamp(info.constrain.resets_at)}`
          : 'A usage window is exhausted';
      } else {
        watchCount++;
        if (info.constrain && (!nextReset || info.constrain.resets_at < nextReset.reset_at)) {
          nextReset = { name: item.name, reset_at: info.constrain.resets_at };
        }
        pill.textContent = 'Watch';
        countdown.textContent = info.constrain ? formatCountdown(info.constrain.resets_at - now) : 'Nearing cap';
        meta.textContent = `${info.constrain ? displayWindowLabel(info.constrain.label) + ' · ' : ''}Peak ${formatPercent(info.peak)}`;
      }
      continue;
    }

    windows.replaceChildren();
    card.dataset.source = 'manual';
    quick.hidden = false;
    edit.hidden = false;
    waitingCount++;
    const info = effectiveTimer(row, now);
    card.dataset.status = row.updated_at ? info.status : 'waiting';

    if (!row.updated_at) {
      pill.textContent = 'Waiting';
      countdown.textContent = 'No live read yet';
      fill.style.width = '0%';
      meta.textContent = 'Waiting for this Mac to sync usage data';
      quick.hidden = true;
      continue;
    }

    if (info.status === 'ready') {
      readyCount++;
      pill.textContent = 'Ready';
      countdown.textContent = 'Available now';
      fill.style.width = '100%';
      meta.textContent = info.elapsedReset
        ? `Reset passed (${formatResetStamp(row.reset_at)})${row.note ? ' · ' + row.note : ''}`
        : (row.note || 'Manual timer only');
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
      watchCount++;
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
  if (waitingCount === aiCatalog.length) {
    summary.dataset.state = 'limited';
    summary.textContent = 'Waiting for live usage data';
  } else if (limitedCount === 0 && watchCount === 0) {
    summary.dataset.state = 'ready';
    summary.textContent = `All ${aiCatalog.length} subscriptions ready`;
  } else {
    summary.dataset.state = 'limited';
    const parts = [];
    if (readyCount) parts.push(`${readyCount} ready`);
    if (watchCount) parts.push(`${watchCount} watch`);
    if (limitedCount) parts.push(`${limitedCount} limited`);
    const nextText = nextReset ? ` · ${nextReset.name} in ${formatCountdown(nextReset.reset_at - now)}` : '';
    summary.textContent = parts.join(' · ') + nextText;
  }

  const note = $('#ai-sync-note');
  if (oldestRead && !timerSaveFailed) {
    const age = now - oldestRead;
    note.hidden = false;
    note.dataset.tone = age > 10 * 60_000 ? 'error' : 'info';
    note.textContent = age > 10 * 60_000
      ? `Usage snapshot is stale · last read ${formatResetStamp(oldestRead)}`
      : `Live usage last read ${formatResetStamp(oldestRead)}`;
  }
}

async function fetchAiTimers() {
  try {
    const response = await fetch('/api/ai-timers', { headers: { Accept: 'application/json' } });
    if (!response.ok) return;
    const payload = await response.json();
    if (Array.isArray(payload.timers)) {
      for (const row of payload.timers) {
        if (row && aiState.has(row.provider)) aiState.set(row.provider, row);
      }
      saveAiCache();
    }
    if (Array.isArray(payload.usage)) {
      aiUsageState.clear();
      for (const row of payload.usage) {
        if (row && aiCatalog.some(item => item.id === row.provider) && Array.isArray(row.windows)) {
          aiUsageState.set(row.provider, row);
        }
      }
      saveAiUsageCache();
    }
    if (timerSaveFailed) {
      timerSaveFailed = false;
      $('#ai-sync-note').hidden = true;
    }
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
    timerSaveFailed = false;
    $('#ai-sync-note').hidden = true;
    renderAiPanel();
  } catch {
    timerSaveFailed = true;
    $('#ai-sync-note').dataset.tone = 'error';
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
    $('#dialog-title').textContent = 'Settings';
    $('#save').textContent = 'Save changes';
    $('#remove').hidden = true;
    $('#name').value = state.name;
    $('#format').value = state.format;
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

    state.name = $('#name').value.trim();
    state.format = $('#format').value;
    updateClock();
    renderAiPanel();
    save();
    dialog.close();
    $('#preferences').focus({ preventScroll: true });
  };
  dialog.showModal();
  const focusTarget = timer ? $('#timer-duration') : form.querySelector('input:enabled');
  focusTarget?.focus();
}

form.oninput = ({ target }) => {
  target.setCustomValidity(target.required && !target.value.trim() ? 'Enter a value.' : '');
};
$('#cancel').onclick = () => dialog.close();
$('#preferences').onclick = () => editor('settings');
updateClock();
setInterval(updateClock, 15000);
renderAiPanel();
fetchAiTimers();
setInterval(renderAiPanel, 1000);
setInterval(fetchAiTimers, 30000);
