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
      bandTabs: {
        contact: 'Contact',
        products: 'Products',
        hcmc: 'HCMC',
        experience: 'Experience',
      },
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
      bandTabs: {
        contact: 'Επαφή',
        products: 'Προϊόντα',
        hcmc: 'ΕΕΚ',
        experience: 'Εμπειρία',
      },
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
    // Highlight email addresses and URLs with subtle styled spans
    const tokenRe = /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|https?:\/\/\S+|linkedin\.com\/\S+)/g;
    let last = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      const span = el('span', 'cv-link-text', match[0]);
      parent.appendChild(span);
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
        const h3 = el('h3', options.headingClass || '');
        h3.textContent = text;
        container.appendChild(h3);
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

  // 1. Two-column executive templates: finance-2026, hospitality-el-2025, insurance-el-2024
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

  // 2. General Short CV: Landscape 4-band color-coded infographic
  function renderGeneralShortCV(blocks, copy) {
    const sheet = el('div', 'cv-sheet cv-theme-general-short');

    // Group blocks by heading sections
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

    const contactSec = sections[0];
    const hcmcSec = sections[1];
    const productsSec = sections[2];
    const expLeft = sections[3];
    const expRight = sections[4];

    function makeBand(themeClass, tabText, buildBody) {
      const band = el('div', `cv-band ${themeClass}`);
      const tab = el('div', 'cv-band-tab');
      tab.appendChild(el('span', '', tabText));
      const content = el('div', 'cv-band-content');
      buildBody(content);
      band.append(tab, content);
      return band;
    }

    // Band 1: Contact (Charcoal / Plum header, Gray / Blush body)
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

    // Band 2: Product Categories (Royal Blue / Crimson header, Sky / Rose body)
    if (productsSec) {
      sheet.appendChild(makeBand('cv-band-products', copy.bandTabs.products, content => {
        content.appendChild(el('div', 'cv-band-head', productsSec.heading));
        const body = el('div', 'cv-band-body');
        appendBlocks(body, productsSec.items);
        content.appendChild(body);
      }));
    }

    // Band 3: HCMC Certification (Warm Gold / Forest Green header, Cream / Sage body)
    if (hcmcSec) {
      sheet.appendChild(makeBand('cv-band-hcmc', copy.bandTabs.hcmc, content => {
        content.appendChild(el('div', 'cv-band-head', hcmcSec.heading));
        const body = el('div', 'cv-band-body');
        appendBlocks(body, hcmcSec.items);
        content.appendChild(body);
      }));
    }

    // Band 4: Experience (Burgundy & Navy split header, Lavender & Ice-Teal 2-column body)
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

  // 3. Centered Cover-Page Formal CVs: real-estate-2021, sales-2018
  function renderCenteredFormalCV(id, blocks) {
    const sheet = el('div', `cv-sheet cv-theme-${id}`);
    // Find where the numbered body starts ("1. ...")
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

  // 4. Security 2020: Right-aligned header, centered underlined title, italic sections, peach reference table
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

  // 5. IT Sales: Signature pale lavender sheet with crimson/maroon header & headings
  function renderItSalesCV(blocks) {
    const sheet = el('div', 'cv-sheet cv-theme-it-sales');
    const header = el('div', 'cv-it-header');
    let startIdx = 0;

    if (blocks.length >= 2) {
      const first = blocks[0].text.trim();
      const second = blocks[1].text.trim();
      // Split address and first name from block 0 if combined
      const words = first.split(/\s+/);
      const maybeFirstName = words.length > 2 ? words.pop() : '';
      const addressText = words.join(' ');
      header.appendChild(el('div', 'cv-it-address', addressText));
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

  // 6. Office Administration 2018: Classic serif title & bold-italic underlined sections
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

  function renderCV(id, bodyEl, blocks, copy) {
    if (!Array.isArray(blocks) || blocks.length === 0) {
      setFallback(bodyEl, copy.unavailableText);
      return;
    }

    let sheet;
    if (id === 'finance-2026' || id === 'hospitality-el-2025' || id === 'insurance-el-2024') {
      sheet = renderTwoColumnCV(id, blocks);
    } else if (id === 'general-short') {
      sheet = renderGeneralShortCV(blocks, copy);
    } else if (id === 'real-estate-2021' || id === 'sales-2018') {
      sheet = renderCenteredFormalCV(id, blocks);
    } else if (id === 'security-2020') {
      sheet = renderSecurityCV(blocks);
    } else if (id === 'it-sales') {
      sheet = renderItSalesCV(blocks);
    } else if (id === 'office-administration-2018') {
      sheet = renderOfficeAdminCV(blocks);
    } else {
      sheet = el('div', 'cv-sheet');
      appendBlocks(sheet, blocks);
    }

    bodyEl.replaceChildren(sheet);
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
        renderCV(id, bodyEl, blocks, copy);
      }
    }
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
