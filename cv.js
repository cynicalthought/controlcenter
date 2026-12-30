(() => {
  // "original" shows every CV in the language it was written in.
  const STORAGE_KEY = 'cv-language';
  const SUPPORTED_LANGS = new Set(['original', 'en', 'el']);
  const PX_PER_PT = 96 / 72;

  const UI_COPY = {
    en: {
      pageTitle: 'CVs',
      pageIntro: 'Choose the version that matches your job application. Select any card to read it full size.',
      countLabel: n => `${n} CVs`,
      langLabel: 'Language',
      listAria: 'CV versions',
      openLabel: 'Read full CV',
      exportLabel: 'Export PDF',
      loadingStatus: 'Loading CVs…',
      loadErrorStatus: 'Could not load CV text. You can still export any PDF below.',
      unavailableText: 'Document text is unavailable. Use Export PDF below.',
      previewUnavailable: 'HTML preview unavailable. Use Export PDF below.',
      roles: {
        'finance-2026': { title: 'Finance', meta: 'June 2026' },
        'general-short': { title: 'General · Short CV', meta: 'General' },
        'hospitality-el-2025': { title: 'Airbnb & Hospitality', meta: '2025' },
        'real-estate-2021': { title: 'Real Estate', meta: '2021' },
        'security-2020': { title: 'Security', meta: '2020' },
        'sales-2018': { title: 'Sales', meta: '2018' },
        'insurance-el-2024': { title: 'Insurance', meta: '2024' },
        'it-sales': { title: 'IT Sales', meta: 'Tech' },
        'office-administration-2018': { title: 'Office Administration', meta: '2018' },
      },
    },
    el: {
      pageTitle: 'Βιογραφικά',
      pageIntro: 'Επιλέξτε την έκδοση που ταιριάζει στην αίτησή σας. Πατήστε σε οποιαδήποτε κάρτα για πλήρη προβολή.',
      countLabel: n => `${n} Βιογραφικά`,
      langLabel: 'Γλώσσα',
      listAria: 'Εκδόσεις βιογραφικών',
      openLabel: 'Πλήρης προβολή',
      exportLabel: 'Εξαγωγή PDF',
      loadingStatus: 'Φόρτωση βιογραφικών…',
      loadErrorStatus: 'Δεν ήταν δυνατή η φόρτωση του κειμένου. Μπορείτε να εξαγάγετε οποιοδήποτε PDF παρακάτω.',
      unavailableText: 'Το κείμενο δεν είναι διαθέσιμο. Χρησιμοποιήστε την Εξαγωγή PDF παρακάτω.',
      previewUnavailable: 'Η προεπισκόπηση HTML δεν είναι διαθέσιμη. Χρησιμοποιήστε την Εξαγωγή PDF παρακάτω.',
      roles: {
        'finance-2026': { title: 'Χρηματοοικονομικά', meta: 'Ιούνιος 2026' },
        'general-short': { title: 'Γενικό · Σύντομο', meta: 'Γενικό' },
        'hospitality-el-2025': { title: 'Airbnb & Φιλοξενία', meta: '2025' },
        'real-estate-2021': { title: 'Ακίνητα', meta: '2021' },
        'security-2020': { title: 'Ασφάλεια', meta: '2020' },
        'sales-2018': { title: 'Πωλήσεις', meta: '2018' },
        'insurance-el-2024': { title: 'Ασφάλειες', meta: '2024' },
        'it-sales': { title: 'Πωλήσεις IT', meta: 'Τεχνολογία' },
        'office-administration-2018': { title: 'Διοίκηση Γραφείου', meta: '2018' },
      },
    },
  };

  const mainEl = document.querySelector('main');
  const pageTitleEl = document.getElementById('cv-page-title');
  const pageIntroEl = document.getElementById('cv-page-intro');
  const countPillEl = document.getElementById('cv-count-pill');
  const langLabelEl = document.getElementById('cv-lang-label');
  const langSelectEl = document.getElementById('cv-lang-select');
  const listEl = document.querySelector('.cv-list');
  const statusEl = document.getElementById('cv-status');
  const cards = Array.from(document.querySelectorAll('.cv-card[data-cv-id]'));
  const cardIds = cards.map(c => c.getAttribute('data-cv-id'));

  const readerDialog = document.getElementById('cv-reader-dialog');
  const readerTitle = document.getElementById('cv-reader-title');
  const readerMeta = document.getElementById('cv-reader-meta');
  const readerExport = document.getElementById('cv-reader-export');
  const readerStage = document.getElementById('cv-reader-stage');
  const readerPrev = document.getElementById('cv-reader-prev');
  const readerNext = document.getElementById('cv-reader-next');
  const readerClose = document.getElementById('cv-reader-close');

  let currentLang = getInitialLang();
  let documentsData = null;
  let hasLoadError = false;
  let activeReaderId = null;

  function getInitialLang() {
    const queryLang = new URLSearchParams(window.location.search).get('lang');
    if (queryLang && SUPPORTED_LANGS.has(queryLang)) return queryLang;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && SUPPORTED_LANGS.has(saved)) return saved;
    } catch (_err) {
      // Ignore storage errors
    }
    return 'original';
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

  function documentLang(id) {
    if (currentLang !== 'original') return currentLang;
    return cards.find(card => card.dataset.cvId === id)?.dataset.cvLang || 'en';
  }

  function getExportHref(id) {
    return `/cv-files/${id}-${documentLang(id)}.pdf`;
  }

  function setFallback(bodyEl, message) {
    const p = document.createElement('p');
    p.className = 'cv-fallback';
    p.textContent = message;
    bodyEl.replaceChildren(p);
  }

  // The pages are finished HTML from the private layout files, checked when the site is prepared.
  function buildDocument(html) {
    const stack = document.createElement('div');
    stack.className = 'cv-doc-stack';
    stack.innerHTML = html;
    for (const link of stack.querySelectorAll('a[href^="http"]')) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    return stack;
  }

  function pageWidth(root) {
    const page = root.querySelector('.cvp');
    return page ? parseFloat(page.style.width) * PX_PER_PT : 0;
  }

  function updatePreviewScales() {
    for (const card of cards) {
      const bodyEl = card.querySelector('.cv-preview-frame .cv-body');
      if (!bodyEl) continue;
      const width = bodyEl.clientWidth;
      const page = pageWidth(bodyEl);
      if (width > 0 && page > 0) bodyEl.style.setProperty('--cv-scale', String(width / page));
    }
    // Pages open at their real size and shrink only when the window is narrower.
    if (readerDialog?.open) {
      const style = getComputedStyle(readerStage);
      const room = readerStage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const page = pageWidth(readerStage);
      if (room > 0 && page > 0) readerStage.style.setProperty('--cv-zoom', String(Math.min(1, room / page)));
    }
  }

  function openReader(id) {
    if (!readerDialog || !documentsData) return;
    activeReaderId = id;
    renderReader();
    if (!readerDialog.open) readerDialog.showModal();
    updatePreviewScales();
    readerStage.scrollTop = 0;
  }

  function renderReader() {
    if (!activeReaderId || !documentsData) return;
    const copy = UI_COPY[currentLang === 'el' ? 'el' : 'en'];
    const role = copy.roles[activeReaderId];
    const lang = documentLang(activeReaderId);
    const html = documentsData[lang]?.[activeReaderId];

    if (role) {
      readerTitle.textContent = role.title;
      readerMeta.textContent = role.meta;
      readerExport.textContent = copy.exportLabel;
      readerExport.setAttribute('href', getExportHref(activeReaderId));
      readerExport.setAttribute('aria-label', `${copy.exportLabel}: ${role.title}, ${role.meta}`);
    }
    readerStage.lang = lang;
    if (html) {
      readerStage.replaceChildren(buildDocument(html));
    } else {
      setFallback(readerStage, copy.unavailableText);
    }
  }

  function stepReader(delta) {
    if (!activeReaderId) return;
    const idx = cardIds.indexOf(activeReaderId);
    if (idx < 0) return;
    openReader(cardIds[(idx + delta + cardIds.length) % cardIds.length]);
  }

  function applyLanguage(lang) {
    currentLang = SUPPORTED_LANGS.has(lang) ? lang : 'original';
    const copy = UI_COPY[currentLang === 'el' ? 'el' : 'en'];

    if (mainEl) mainEl.lang = currentLang === 'el' ? 'el' : 'en';
    if (langSelectEl) langSelectEl.value = currentLang;
    if (pageTitleEl) pageTitleEl.textContent = copy.pageTitle;
    if (pageIntroEl) pageIntroEl.textContent = copy.pageIntro;
    if (countPillEl) countPillEl.textContent = copy.countLabel(cards.length);
    if (langLabelEl) langLabelEl.textContent = copy.langLabel;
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
        const openEl = card.querySelector('.cv-open');
        const exportEl = card.querySelector('.cv-export');
        const frameEl = card.querySelector('.cv-preview-frame');

        if (headingEl) headingEl.textContent = role.title;
        if (metaEl) metaEl.textContent = role.meta;
        if (openEl) openEl.textContent = copy.openLabel;
        if (frameEl) frameEl.setAttribute('aria-label', `${copy.openLabel}: ${role.title}`);
        if (exportEl) {
          exportEl.textContent = copy.exportLabel;
          exportEl.setAttribute('href', getExportHref(id));
          exportEl.setAttribute('aria-label', `${copy.exportLabel}: ${role.title}, ${role.meta}`);
        }
      }

      const bodyEl = card.querySelector('.cv-body');
      if (!bodyEl) continue;
      bodyEl.lang = documentLang(id);

      if (hasLoadError) {
        setFallback(bodyEl, copy.previewUnavailable);
      } else if (documentsData) {
        const html = documentsData[documentLang(id)]?.[id];
        if (html) {
          const preview = buildDocument(html);
          preview.inert = true;
          while (preview.children.length > 1) preview.lastElementChild.remove();
          bodyEl.replaceChildren(preview);
        } else {
          setFallback(bodyEl, copy.unavailableText);
        }
      }
    }

    updatePreviewScales();
    if (readerDialog?.open && activeReaderId) renderReader();
  }

  for (const card of cards) {
    const id = card.getAttribute('data-cv-id');
    const frame = card.querySelector('.cv-preview-frame');
    const openBtn = card.querySelector('.cv-open');
    if (openBtn) openBtn.addEventListener('click', () => openReader(id));
    if (frame) {
      frame.addEventListener('click', () => openReader(id));
      frame.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openReader(id);
        }
      });
    }
  }

  if (readerPrev) readerPrev.addEventListener('click', () => stepReader(-1));
  if (readerNext) readerNext.addEventListener('click', () => stepReader(1));
  if (readerClose) readerClose.addEventListener('click', () => readerDialog.close());
  if (readerDialog) {
    readerDialog.addEventListener('click', event => {
      if (event.target === readerDialog) readerDialog.close();
    });
    readerDialog.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') stepReader(-1);
      else if (event.key === 'ArrowRight') stepReader(1);
    });
  }

  if (typeof ResizeObserver !== 'undefined' && listEl) {
    const ro = new ResizeObserver(updatePreviewScales);
    ro.observe(listEl);
    if (readerDialog) ro.observe(readerDialog);
  } else {
    window.addEventListener('resize', updatePreviewScales);
  }

  async function loadDocuments() {
    try {
      const response = await fetch('/cv-documents.json', { credentials: 'same-origin' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (!payload || typeof payload !== 'object') throw new Error('Invalid JSON payload');

      documentsData = payload;
      hasLoadError = false;

      if (statusEl) statusEl.hidden = true;
      applyLanguage(currentLang);

      const hashId = window.location.hash.replace(/^#cv-/, '');
      if (cardIds.includes(hashId)) openReader(hashId);
    } catch (_err) {
      hasLoadError = true;
      applyLanguage(currentLang);
    }
  }

  if (langSelectEl) {
    langSelectEl.addEventListener('change', event => {
      const nextLang = event.target.value;
      if (!SUPPORTED_LANGS.has(nextLang)) return;
      persistLang(nextLang);
      applyLanguage(nextLang);
    });
  }

  applyLanguage(currentLang);
  loadDocuments();
})();
