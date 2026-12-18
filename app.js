'use strict';

const $ = selector => document.querySelector(selector);
const storageKey = 'control-center.overview.v1';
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

const state = load();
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

function updateClock() {
  const now = new Date();
  const hour = now.getHours();
  const period = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  $('#time').textContent = now.toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', hourCycle: state.format === '12' ? 'h12' : 'h23'
  });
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
  form.reset();
  for (const field of form.querySelectorAll('fieldset')) {
    field.hidden = field.disabled = field.id !== type + '-fields';
  }
  for (const input of form.querySelectorAll('input')) input.setCustomValidity('');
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

  form.onsubmit = event => {
    event.preventDefault();
    if (settings) {
      state.name = $('#name').value.trim();
      state.format = $('#format').value;
      updateClock();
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
    if (item) $('#new-' + type).focus({ preventScroll: true });
  };
  dialog.showModal();
  form.querySelector('input:enabled').focus();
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
