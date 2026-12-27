(() => {
  const STORAGE_KEY = 'cv-lang';
  const SUPPORTED_LANGS = new Set(['en', 'el']);
  const VIRTUAL_SHEET_WIDTH = 760;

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
      bandTabs: {
        contact: 'Contact',
        products: 'Products',
        hcmc: 'HCMC',
        experience: 'Experience',
      },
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
      bandTabs: {
        contact: 'Επαφή',
        products: 'Προϊόντα',
        hcmc: 'ΕΕΚ',
        experience: 'Εμπειρία',
      },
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

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function appendRichText(parent, text) {
    const tokenRe = /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|https?:\/\/\S+|linkedin\.com\/\S+)/g;
    let last = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      parent.appendChild(el('span', 'cv-link-text', match[0]));
      last = match.index + match[0].length;
    }
    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  function appendBlocks(container, blocks, options = {}) {
    let currentList = null;
    for (const block of blocks) {
      if (!block || typeof block.text !== 'string') continue;
      let text = block.text.trim();
      if (!text) continue;

      const isInlineBullet = block.type === 'bullet' || text.startsWith('• ') || text.startsWith('➢ ');
      if (isInlineBullet) {
        text = text.replace(/^[•➢]\s+/, '');
        if (!currentList) {
          currentList = el('ul', options.listClass || '');
          container.appendChild(currentList);
        }
        const li = el('li');
        appendRichText(li, text);
        currentList.appendChild(li);
        continue;
      }

      currentList = null;

      if (block.type === 'heading') {
        container.appendChild(el('h3', options.headingClass || '', text));
      } else {
        const p = el('p', options.paraClass || '');
        if (options.boldYearPrefix) {
          const m = /^(\d{4}[a-z]?\s*[–-]\s*)(.*)$/.exec(text);
          if (m) {
            p.appendChild(el('strong', 'cv-year-prefix', m[1]));
            appendRichText(p, m[2]);
            container.appendChild(p);
            continue;
          }
        }
        appendRichText(p, text);
        container.appendChild(p);
      }
    }
  }

  function renderTwoColumnCV(id, blocks) {
    const sheet = el('div', `cv-sheet cv-theme-${id}`);
    const headerBlocks = blocks.filter(b => b.region === 'header');
    const sidebarBlocks = blocks.filter(b => b.region === 'sidebar');
    const mainBlocks = blocks.filter(b => b.region === 'main');

    const nameBlock = headerBlocks.find(b => b.role === 'name') || blocks[0];
    const subBlock = headerBlocks.find(b => b.role === 'subtitle');

    const header = el('div', 'cv-doc-header');
    if (id === 'insurance-el-2024') {
      const portraitWrap = el('div', 'cv-portrait-wrap');
      const img = document.createElement('img');
      img.src = '/cv-files/portrait-insurance.jpg';
      img.alt = '';
      img.className = 'cv-portrait';
      img.loading = 'lazy';
      portraitWrap.appendChild(img);
      header.appendChild(portraitWrap);
    }
    const titleGroup = el('div', 'cv-doc-title-group');
    if (nameBlock) titleGroup.appendChild(el('h3', 'cv-doc-name', nameBlock.text));
    if (subBlock) titleGroup.appendChild(el('p', 'cv-doc-subtitle', subBlock.text));
    header.appendChild(titleGroup);
    sheet.appendChild(header);

    const cols = el('div', 'cv-two-col');
    const aside = el('aside', 'cv-sidebar');
    const main = el('div', 'cv-main');
    appendBlocks(aside, sidebarBlocks);
    appendBlocks(main, mainBlocks);
    cols.append(aside, main);
    sheet.appendChild(cols);
    return sheet;
  }

  function renderGeneralShortCV(blocks, copy) {
    const sheet = el('div', 'cv-sheet cv-theme-general-short');
    const sections = [];
    let current = null;
    for (const b of blocks) {
      if (b.type === 'heading') {
        current = { heading: b.text, items: [] };
        sections.push(current);
      } else if (current) {
        current.items.push(b);
      }
    }

    const [contactSec, hcmcSec, productsSec, expLeft, expRight] = sections;

    function makeBand(themeClass, tabText, buildBody) {
      const band = el('div', `cv-band ${themeClass}`);
      const tab = el('div', 'cv-band-tab');
      tab.appendChild(el('span', '', tabText));
      const content = el('div', 'cv-band-content');
      buildBody(content);
      band.append(tab, content);
      return band;
    }

    if (contactSec) {
      sheet.appendChild(makeBand('cv-band-contact', copy.bandTabs.contact, content => {
        content.appendChild(el('div', 'cv-band-head', contactSec.heading));
        const body = el('div', 'cv-band-body cv-band-contact-grid');
        for (const item of contactSec.items) {
          const line = el('p', 'cv-band-line');
          appendRichText(line, item.text);
          body.appendChild(line);
        }
        content.appendChild(body);
      }));
    }

    if (productsSec) {
      sheet.appendChild(makeBand('cv-band-products', copy.bandTabs.products, content => {
        content.appendChild(el('div', 'cv-band-head', productsSec.heading));
        const body = el('div', 'cv-band-body');
        appendBlocks(body, productsSec.items);
        content.appendChild(body);
      }));
    }

    if (hcmcSec) {
      sheet.appendChild(makeBand('cv-band-hcmc', copy.bandTabs.hcmc, content => {
        content.appendChild(el('div', 'cv-band-head', hcmcSec.heading));
        const body = el('div', 'cv-band-body');
        appendBlocks(body, hcmcSec.items);
        content.appendChild(body);
      }));
    }

    if (expLeft || expRight) {
      sheet.appendChild(makeBand('cv-band-experience', copy.bandTabs.experience, content => {
        const split = el('div', 'cv-band-split');
        if (expLeft) {
          const leftCol = el('div', 'cv-band-col cv-band-col-left');
          leftCol.appendChild(el('div', 'cv-band-head', expLeft.heading));
          const leftBody = el('div', 'cv-band-body');
          appendBlocks(leftBody, expLeft.items);
          leftCol.appendChild(leftBody);
          split.appendChild(leftCol);
        }
        if (expRight) {
          const rightCol = el('div', 'cv-band-col cv-band-col-right');
          rightCol.appendChild(el('div', 'cv-band-head', expRight.heading));
          const rightBody = el('div', 'cv-band-body');
          appendBlocks(rightBody, expRight.items);
          rightCol.appendChild(rightBody);
          split.appendChild(rightCol);
        }
        content.appendChild(split);
      }));
    }

    return sheet;
  }

  function renderCenteredFormalCV(id, blocks) {
    const sheet = el('div', `cv-sheet cv-theme-${id}`);
    const bodyStart = blocks.findIndex(b => b.type === 'heading' && /^1\.\s/.test(b.text));
    const coverBlocks = bodyStart > 0 ? blocks.slice(0, bodyStart) : blocks;
    const restBlocks = bodyStart > 0 ? blocks.slice(bodyStart) : [];

    const cover = el('div', 'cv-formal-cover');
    coverBlocks.forEach((b, idx) => {
      const txt = b.text.trim();
      if (idx === 0) {
        cover.appendChild(el('h3', 'cv-formal-name', txt));
      } else if (/^(20\d{2})$/.test(txt)) {
        cover.appendChild(el('p', 'cv-formal-year', txt));
      } else if (idx === 1 || idx === 2) {
        cover.appendChild(el('p', 'cv-formal-role', txt));
      } else if (/^(Education|Εκπαίδευση):?$/i.test(txt)) {
        cover.appendChild(el('h4', 'cv-formal-edu-head', txt));
      } else {
        const p = el('p', idx <= 4 ? 'cv-formal-contact' : 'cv-formal-note');
        appendRichText(p, txt);
        cover.appendChild(p);
      }
    });
    sheet.appendChild(cover);

    if (restBlocks.length) {
      const body = el('div', 'cv-formal-body');
      appendBlocks(body, restBlocks);
      sheet.appendChild(body);
    }
    return sheet;
  }

  function renderSecurityCV(blocks) {
    const sheet = el('div', 'cv-sheet cv-theme-security-2020');
    if (blocks.length > 0) {
      const header = el('div', 'cv-sec-header');
      const p = el('p');
      appendRichText(p, blocks[0].text);
      header.appendChild(p);
      sheet.appendChild(header);
    }
    if (blocks.length > 1) {
      sheet.appendChild(el('h3', 'cv-sec-title', blocks[1].text));
    }
    const rest = blocks.slice(2);
    const refIdx = rest.findIndex(b => b.type === 'heading' && /Reference|Συστάσεις|Αναφορ/i.test(b.text));
    const mainBlocks = refIdx >= 0 ? rest.slice(0, refIdx) : rest;
    const refBlocks = refIdx >= 0 ? rest.slice(refIdx) : [];

    const mainWrap = el('div', 'cv-sec-sections');
    appendBlocks(mainWrap, mainBlocks, { headingClass: 'cv-sec-heading', paraClass: 'cv-sec-detail' });
    sheet.appendChild(mainWrap);

    if (refBlocks.length) {
      const refWrap = el('div', 'cv-sec-refs');
      refWrap.appendChild(el('h3', 'cv-sec-heading', refBlocks[0].text));
      const box = el('div', 'cv-peach-table');
      for (const b of refBlocks.slice(1)) {
        const row = el('div', 'cv-peach-row');
        appendRichText(row, b.text);
        box.appendChild(row);
      }
      refWrap.appendChild(box);
      sheet.appendChild(refWrap);
    }
    return sheet;
  }

  function renderItSalesCV(blocks) {
    const sheet = el('div', 'cv-sheet cv-theme-it-sales');
    const header = el('div', 'cv-it-header');
    let startIdx = 0;

    if (blocks.length >= 2) {
      const first = blocks[0].text.trim();
      const second = blocks[1].text.trim();
      const words = first.split(/\s+/);
      const maybeFirstName = words.length > 2 ? words.pop() : '';
      header.appendChild(el('div', 'cv-it-address', words.join(' ')));
      const nameBox = el('div', 'cv-it-name');
      if (maybeFirstName) nameBox.appendChild(el('span', '', maybeFirstName));
      nameBox.appendChild(el('span', '', second));
      header.appendChild(nameBox);
      startIdx = 2;
    }
    sheet.appendChild(header);

    const body = el('div', 'cv-it-body');
    if (blocks[startIdx] && blocks[startIdx].type === 'paragraph') {
      const meta = el('div', 'cv-it-meta');
      appendRichText(meta, blocks[startIdx].text);
      body.appendChild(meta);
      startIdx++;
    }
    appendBlocks(body, blocks.slice(startIdx), { boldYearPrefix: true });
    sheet.appendChild(body);
    return sheet;
  }

  function renderOfficeAdminCV(blocks) {
    const sheet = el('div', 'cv-sheet cv-theme-office-administration-2018');
    if (blocks.length > 0) {
      sheet.appendChild(el('h3', 'cv-office-title', blocks[0].text));
    }
    const body = el('div', 'cv-office-body');
    appendBlocks(body, blocks.slice(1));
    sheet.appendChild(body);
    return sheet;
  }

  function buildSheet(id, blocks, copy) {
    if (id === 'finance-2026' || id === 'hospitality-el-2025' || id === 'insurance-el-2024') {
      return renderTwoColumnCV(id, blocks);
    }
    if (id === 'general-short') return renderGeneralShortCV(blocks, copy);
    if (id === 'real-estate-2021' || id === 'sales-2018') return renderCenteredFormalCV(id, blocks);
    if (id === 'security-2020') return renderSecurityCV(blocks);
    if (id === 'it-sales') return renderItSalesCV(blocks);
    if (id === 'office-administration-2018') return renderOfficeAdminCV(blocks);
    const sheet = el('div', 'cv-sheet');
    appendBlocks(sheet, blocks);
    return sheet;
  }

  function updatePreviewScales() {
    for (const card of cards) {
      const bodyEl = card.querySelector('.cv-preview-frame .cv-body');
      if (!bodyEl) continue;
      const width = bodyEl.clientWidth;
      if (width > 0) {
        bodyEl.style.setProperty('--cv-scale', String(width / VIRTUAL_SHEET_WIDTH));
      }
    }
  }

  function openReader(id) {
    if (!readerDialog || !documentsData) return;
    activeReaderId = id;
    renderReader();
    if (!readerDialog.open) {
      readerDialog.showModal();
    }
    readerStage.scrollTop = 0;
  }

  function renderReader() {
    if (!activeReaderId || !documentsData) return;
    const copy = UI_COPY[currentLang];
    const role = copy.roles[activeReaderId];
    const blocks = documentsData[currentLang]?.[activeReaderId];

    if (role) {
      readerTitle.textContent = role.title;
      readerMeta.textContent = role.meta;
      readerExport.textContent = copy.exportLabel;
      readerExport.setAttribute('href', getExportHref(activeReaderId, currentLang));
      readerExport.setAttribute('aria-label', `${copy.exportLabel}: ${role.title}, ${role.meta}`);
    }
    readerStage.lang = currentLang;
    if (Array.isArray(blocks) && blocks.length) {
      readerStage.replaceChildren(buildSheet(activeReaderId, blocks, copy));
    } else {
      setFallback(readerStage, copy.unavailableText);
    }
  }

  function stepReader(delta) {
    if (!activeReaderId) return;
    const idx = cardIds.indexOf(activeReaderId);
    if (idx < 0) return;
    const nextIdx = (idx + delta + cardIds.length) % cardIds.length;
    openReader(cardIds[nextIdx]);
  }

  function applyLanguage(lang) {
    currentLang = SUPPORTED_LANGS.has(lang) ? lang : 'en';
    const copy = UI_COPY[currentLang];

    if (mainEl) mainEl.lang = currentLang;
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
          exportEl.setAttribute('href', getExportHref(id, currentLang));
          exportEl.setAttribute('aria-label', `${copy.exportLabel}: ${role.title}, ${role.meta}`);
        }
      }

      const bodyEl = card.querySelector('.cv-body');
      if (!bodyEl) continue;
      bodyEl.lang = currentLang;

      if (hasLoadError) {
        setFallback(bodyEl, copy.previewUnavailable);
      } else if (documentsData) {
        const blocks = documentsData[currentLang]?.[id];
        if (Array.isArray(blocks) && blocks.length) {
          bodyEl.replaceChildren(buildSheet(id, blocks, copy));
        } else {
          setFallback(bodyEl, copy.unavailableText);
        }
      }
    }

    updatePreviewScales();
    if (readerDialog?.open && activeReaderId) {
      renderReader();
    }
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
      if (cardIds.includes(hashId)) {
        openReader(hashId);
      }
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
