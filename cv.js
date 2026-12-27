(() => {
  const STORAGE_KEY = 'cv-lang';
  const SUPPORTED_LANGS = new Set(['en', 'el']);

  const UI_COPY = {
    en: {
      pageTitle: 'CVs',
      pageIntro: 'Choose the version that matches your job application.',
      langLabel: 'Language',
      indexAria: 'CV index',
      listAria: 'CV versions',
      exportLabel: 'Export PDF',
      loadingStatus: 'Loading CVs…',
      loadErrorStatus: 'Could not load CV text. You can still export any PDF below.',
      unavailableText: 'Document text is unavailable. Use Export PDF above.',
      previewUnavailable: 'HTML preview unavailable. Use Export PDF above.',
      roles: {
        'finance-2026': { title: 'Finance', meta: 'June 2026', indexMeta: 'June 2026' },
        'general-short': { title: 'General · Short CV', meta: 'General applications', indexMeta: 'General' },
        'hospitality-el-2025': { title: 'Airbnb & Hospitality', meta: '2025', indexMeta: '2025' },
        'real-estate-2021': { title: 'Real Estate', meta: '2021', indexMeta: '2021' },
        'security-2020': { title: 'Security', meta: '2020', indexMeta: '2020' },
        'sales-2018': { title: 'Sales', meta: '2018', indexMeta: '2018' },
        'insurance-el-2024': { title: 'Insurance', meta: '2024', indexMeta: '2024' },
        'it-sales': { title: 'IT Sales', meta: 'Technology sales', indexMeta: 'Tech' },
        'office-administration-2018': { title: 'Office Administration', meta: '2018', indexMeta: '2018' },
      },
    },
    el: {
      pageTitle: 'Βιογραφικά',
      pageIntro: 'Επιλέξτε την έκδοση που ταιριάζει στην αίτησή σας.',
      langLabel: 'Γλώσσα',
      indexAria: 'Ευρετήριο βιογραφικών',
      listAria: 'Εκδόσεις βιογραφικών',
      exportLabel: 'Εξαγωγή PDF',
      loadingStatus: 'Φόρτωση βιογραφικών…',
      loadErrorStatus: 'Δεν ήταν δυνατή η φόρτωση του κειμένου. Μπορείτε να εξαγάγετε οποιοδήποτε PDF παρακάτω.',
      unavailableText: 'Το κείμενο δεν είναι διαθέσιμο. Χρησιμοποιήστε την Εξαγωγή PDF παραπάνω.',
      previewUnavailable: 'Η προεπισκόπηση HTML δεν είναι διαθέσιμη. Χρησιμοποιήστε την Εξαγωγή PDF παραπάνω.',
      roles: {
        'finance-2026': { title: 'Χρηματοοικονομικά', meta: 'Ιούνιος 2026', indexMeta: 'Ιούνιος 2026' },
        'general-short': { title: 'Γενικό · Σύντομο Βιογραφικό', meta: 'Γενικές αιτήσεις', indexMeta: 'Γενικό' },
        'hospitality-el-2025': { title: 'Airbnb & Φιλοξενία', meta: '2025', indexMeta: '2025' },
        'real-estate-2021': { title: 'Ακίνητα', meta: '2021', indexMeta: '2021' },
        'security-2020': { title: 'Ασφάλεια', meta: '2020', indexMeta: '2020' },
        'sales-2018': { title: 'Πωλήσεις', meta: '2018', indexMeta: '2018' },
        'insurance-el-2024': { title: 'Ασφάλειες', meta: '2024', indexMeta: '2024' },
        'it-sales': { title: 'Πωλήσεις Πληροφορικής', meta: 'Τεχνολογικές πωλήσεις', indexMeta: 'Τεχνολογία' },
        'office-administration-2018': { title: 'Διοίκηση Γραφείου', meta: '2018', indexMeta: '2018' },
      },
    },
  };

  const mainEl = document.querySelector('main');
  const pageTitleEl = document.getElementById('cv-page-title');
  const pageIntroEl = document.getElementById('cv-page-intro');
  const langLabelEl = document.getElementById('cv-lang-label');
  const langSelectEl = document.getElementById('cv-lang-select');
  const indexEl = document.querySelector('.cv-index');
  const listEl = document.querySelector('.cv-list');
  const statusEl = document.getElementById('cv-status');
  const cards = Array.from(document.querySelectorAll('.cv-card[data-cv-id]'));

  let currentLang = getInitialLang();
  let documentsData = null;
  let hasLoadError = false;

  function getInitialLang() {
    const queryLang = new URLSearchParams(window.location.search).get('lang');
    if (queryLang && SUPPORTED_LANGS.has(queryLang)) {
      return queryLang;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && SUPPORTED_LANGS.has(saved)) {
        return saved;
      }
    } catch (_err) {
      // Ignore storage errors
    }
    return 'en';
  }

  function persistLang(lang) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (_err) {
      // Ignore storage errors
    }
    const url = new URL(window.location.href);
    url.searchParams.set('lang', lang);
    window.history.replaceState(null, '', url.toString());
  }

  function getExportHref(id, lang) {
    return `/cv-files/${id}-${lang}.pdf`;
  }

  function setFallback(bodyEl, message) {
    const p = document.createElement('p');
    p.className = 'cv-fallback';
    p.textContent = message;
    bodyEl.replaceChildren(p);
  }

  function renderBlocks(bodyEl, blocks, unavailableMessage) {
    if (!Array.isArray(blocks) || blocks.length === 0) {
      setFallback(bodyEl, unavailableMessage);
      return;
    }

    const fragment = document.createDocumentFragment();
    let currentList = null;

    for (const block of blocks) {
      if (!block || typeof block.text !== 'string') continue;
      const text = block.text.trim();
      if (!text) continue;

      if (block.type === 'bullet') {
        if (!currentList) {
          currentList = document.createElement('ul');
          fragment.appendChild(currentList);
        }
        const li = document.createElement('li');
        li.textContent = text;
        currentList.appendChild(li);
        continue;
      }

      currentList = null;

      if (block.type === 'heading') {
        const h3 = document.createElement('h3');
        h3.textContent = text;
        fragment.appendChild(h3);
      } else {
        const p = document.createElement('p');
        p.textContent = text;
        fragment.appendChild(p);
      }
    }

    if (!fragment.hasChildNodes()) {
      setFallback(bodyEl, unavailableMessage);
      return;
    }

    bodyEl.replaceChildren(fragment);
  }

  function applyLanguage(lang) {
    currentLang = SUPPORTED_LANGS.has(lang) ? lang : 'en';
    const copy = UI_COPY[currentLang];

    if (mainEl) mainEl.lang = currentLang;
    if (langSelectEl) langSelectEl.value = currentLang;
    if (pageTitleEl) pageTitleEl.textContent = copy.pageTitle;
    if (pageIntroEl) pageIntroEl.textContent = copy.pageIntro;
    if (langLabelEl) langLabelEl.textContent = copy.langLabel;
    if (indexEl) indexEl.setAttribute('aria-label', copy.indexAria);
    if (listEl) listEl.setAttribute('aria-label', copy.listAria);

    if (statusEl) {
      if (hasLoadError) {
        statusEl.dataset.state = 'error';
        statusEl.textContent = copy.loadErrorStatus;
        statusEl.hidden = false;
      } else if (!documentsData) {
        statusEl.textContent = copy.loadingStatus;
      }
    }

    for (const card of cards) {
      const id = card.getAttribute('data-cv-id');
      const role = copy.roles[id];
      if (role) {
        const headingEl = card.querySelector('.cv-card-head h2');
        const metaEl = card.querySelector('.cv-meta');
        const exportEl = card.querySelector('.cv-export');
        const indexLink = indexEl?.querySelector(`a[href="#cv-${id}"]`);

        if (headingEl) headingEl.textContent = role.title;
        if (metaEl) metaEl.textContent = role.meta;
        if (exportEl) {
          exportEl.textContent = copy.exportLabel;
          exportEl.setAttribute('href', getExportHref(id, currentLang));
          exportEl.setAttribute('aria-label', `${copy.exportLabel}: ${role.title}, ${role.meta}`);
        }
        if (indexLink) {
          const span = document.createElement('span');
          span.className = 'cv-index-meta';
          span.textContent = role.indexMeta;
          indexLink.replaceChildren(document.createTextNode(`${role.title} `), span);
        }
      }

      const bodyEl = card.querySelector('.cv-body');
      if (!bodyEl) continue;
      bodyEl.lang = currentLang;

      if (hasLoadError) {
        setFallback(bodyEl, copy.previewUnavailable);
      } else if (documentsData) {
        const langDocs = documentsData[currentLang];
        const blocks = langDocs && typeof langDocs === 'object' ? langDocs[id] : null;
        renderBlocks(bodyEl, blocks, copy.unavailableText);
      }
    }
  }

  async function loadDocuments() {
    try {
      const response = await fetch('/cv-documents.json', { credentials: 'same-origin' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (!payload || typeof payload !== 'object') {
        throw new Error('Invalid JSON payload');
      }

      documentsData = payload;
      hasLoadError = false;
      if (statusEl) {
        statusEl.hidden = true;
      }
      applyLanguage(currentLang);

      // Rendering the CVs changes the position of fragment targets below the first CV.
      const hash = window.location.hash;
      const target = document.getElementById(hash.slice(1));
      if (target?.classList.contains('cv-card')) {
        target.scrollIntoView({ block: 'start' });
      }
    } catch (_err) {
      hasLoadError = true;
      applyLanguage(currentLang);
    }
  }

  if (langSelectEl) {
    langSelectEl.addEventListener('change', (event) => {
      const nextLang = event.target.value;
      if (!SUPPORTED_LANGS.has(nextLang)) return;
      persistLang(nextLang);
      applyLanguage(nextLang);
    });
  }

  applyLanguage(currentLang);
  loadDocuments();
})();
