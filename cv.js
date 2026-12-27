(() => {
  const STORAGE_KEY = 'cv-lang';
  const SUPPORTED_LANGS = new Set(['en', 'el']);
  const VIRTUAL_SHEET_WIDTH = 794;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    phone: '<path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.1.36 2.3.56 3.6.56a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.6 21 3 13.4 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.56 3.6a1 1 0 0 1-.24 1z" fill="currentColor" stroke="none"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2" fill="currentColor" stroke="none"/><path d="m3 6 9 7 9-7" fill="none" stroke="#fff" stroke-width="2"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5.5v-6.5h-5V22H4a1 1 0 0 1-1-1z" fill="currentColor" stroke="none"/>',
    linkedin: '<rect x="2" y="2" width="20" height="20" rx="3.5" fill="currentColor" stroke="none"/><circle cx="7.5" cy="7.5" r="1.4" fill="#fff" stroke="none"/><path d="M6.3 10.5h2.4V18H6.3zm4.5 0h2.3v1.1h.03c.32-.6 1.1-1.3 2.3-1.3 2.45 0 2.9 1.6 2.9 3.7V18H16v-3.5c0-.85-.02-1.95-1.2-1.95-1.2 0-1.38.94-1.38 1.9V18h-2.4z" fill="#fff" stroke="none"/>',
    airbnb: '<path d="M12 2.6c-1.45 0-2.6 1.05-3.45 2.7L4.4 13.4c-.95 1.85-.45 4.2 1.25 5.35 1.5 1.02 3.4.82 4.8-.35.56-.47 1.07-1.08 1.55-1.8.48.72.99 1.33 1.55 1.8 1.4 1.17 3.3 1.37 4.8.35 1.7-1.15 2.2-3.5 1.25-5.35l-4.15-8.1C14.6 3.65 13.45 2.6 12 2.6Zm0 2.2c.5 0 1.05.5 1.65 1.65l4.1 8c.5 1 .25 2.2-.55 2.75-.7.48-1.6.35-2.3-.25-.55-.46-1.08-1.15-1.6-2.05.45-.92.7-1.85.7-2.65 0-1.3-.85-2.3-2-2.3s-2 1-2 2.3c0 .8.25 1.73.7 2.65-.52.9-1.05 1.59-1.6 2.05-.7.6-1.6.73-2.3.25-.8-.55-1.05-1.75-.55-2.75l4.1-8C10.95 5.3 11.5 4.8 12 4.8Z" fill="currentColor" stroke="none"/>',
    globe: '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M2.5 12h19M4.5 7.5h15M4.5 16.5h15" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    skype: '<circle cx="12" cy="12" r="9.5" fill="#5b6166" stroke="none"/><text x="12" y="16.2" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="13" fill="#fff">S</text>',
    twitter: '<path d="M21 6.4c-.66.3-1.37.5-2.12.58a3.7 3.7 0 0 0 1.62-2.04 7.4 7.4 0 0 1-2.35.9 3.7 3.7 0 0 0-6.3 3.37A10.5 10.5 0 0 1 4.2 5.3a3.7 3.7 0 0 0 1.15 4.94 3.66 3.66 0 0 1-1.68-.46v.05a3.7 3.7 0 0 0 2.97 3.63 3.7 3.7 0 0 1-1.67.06 3.7 3.7 0 0 0 3.46 2.57A7.42 7.42 0 0 1 3 17.6a10.46 10.46 0 0 0 5.67 1.66c6.8 0 10.52-5.64 10.52-10.52v-.48A7.5 7.5 0 0 0 21 6.4Z" fill="#5b6166" stroke="none"/>',
    facebook: '<path d="M14.5 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.25-1.5 1.55-1.5h1.65V3.6A22 22 0 0 0 15.3 3.5c-2.4 0-4 1.45-4 4.1v2.3H8.6V13h2.7v8z" fill="#5b6166" stroke="none"/>',
    person: '<circle cx="12" cy="7.5" r="4.2" fill="#292e32" stroke="none"/><path d="M4.2 20.5c0-4.2 3.5-6.8 7.8-6.8s7.8 2.6 7.8 6.8z" fill="#292e32" stroke="none"/>',
    checkGreen: '<rect x="2" y="2" width="20" height="20" rx="4" fill="#2e7d32" stroke="none"/><path d="m6.5 12.2 3.7 3.8 7.3-7.6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  };

  const SKILL_LEVELS = {
    'finance-2026': [92, 90, 94, 92, 90, 86, 90],
    'hospitality-el-2025': [86, 86, 94, 92, 74, 84, 86],
    'insurance-el-2024': [94, 86, 90, 80, 94, 86, 90],
  };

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
      expContinues: 'EXPERIENCE CONTINUES...',
      bandTabs: { contact: 'Contact', products: 'Products', hcmc: 'HCMC', experience: 'Experience' },
      itTraits: ['Creative', 'Disciplined', 'Informed', 'Organized', 'Punctual'],
      secRefLabels: ['Name:', 'Occupation:', 'Years Known:', 'Contact Number:', 'Address:'],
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
      expContinues: 'ΕΜΠΕΙΡΙΑ ΣΥΝΕΧΕΙΑ…',
      bandTabs: { contact: 'Επαφή', products: 'Προϊόντα', hcmc: 'ΕΕΚ', experience: 'Εμπειρία' },
      itTraits: ['Δημιουργικός', 'Πειθαρχημένος', 'Ενημερωμένος', 'Οργανωμένος', 'Συνεπής'],
      secRefLabels: ['Όνομα:', 'Επάγγελμα:', 'Έτη γνωριμίας:', 'Τηλέφωνο:', 'Διεύθυνση:'],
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

  function makeIcon(name, className = 'cv-ico') {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', className);
    svg.innerHTML = ICONS[name] || '';
    return svg;
  }

  function makeLink(rawText) {
    // Strip trailing punctuation like ), ., , or ; that isn't part of the URL
    const clean = rawText.replace(/[),.;]+$/, '');
    const trailing = rawText.slice(clean.length);
    const a = document.createElement('a');
    a.className = 'cv-link-text';
    a.textContent = clean;
    if (clean.includes('@') && !/^https?:\/\//i.test(clean)) {
      a.href = `mailto:${clean}`;
    } else {
      a.href = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    return { a, trailing };
  }

  function appendRichText(parent, text) {
    const tokenRe = /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|https?:\/\/[^\s|]+|(?:www\.|linkedin\.com\/)[^\s|]+)/g;
    let last = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      const { a, trailing } = makeLink(match[0]);
      parent.appendChild(a);
      if (trailing) parent.appendChild(document.createTextNode(trailing));
      last = match.index + match[0].length;
    }
    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  // Merge PDF line-wrap continuation paragraphs back into their preceding bullet
  function mergeWrappedBullets(blocks) {
    const out = [];
    for (const b of blocks) {
      const txt = (b.text || '').trim();
      if (!txt) continue;
      const isBullet = b.type === 'bullet' || txt.startsWith('• ');
      const prev = out[out.length - 1];
      const looksLikeRoleTitle = /\|\s*\d+\+/.test(txt) || /^\d{4}\s*[-–]/.test(txt) || /Ltd\.|Chestertons|Central Athens|London,|Athens,|United Kingdom|Greece$/i.test(txt) || (txt === txt.toUpperCase() && txt.length > 4);
      if (!isBullet && b.type === 'paragraph' && prev && prev._isBullet && !looksLikeRoleTitle && /^[a-zα-ω(]/.test(txt)) {
        prev.text += ' ' + txt;
      } else {
        out.push({ ...b, text: txt, _isBullet: isBullet });
      }
    }
    return out;
  }

  function appendMainBlocks(container, blocks, options = {}) {
    const merged = options.mergeBullets ? mergeWrappedBullets(blocks) : blocks;
    let currentList = null;
    for (const block of merged) {
      if (!block || typeof block.text !== 'string') continue;
      let text = block.text.trim();
      if (!text) continue;

      if (text.startsWith('➢ ')) {
        currentList = null;
        container.appendChild(el('p', 'cv-arrow-subhead', text.replace(/^➢\s+/, '')));
        continue;
      }

      const isInlineBullet = block.type === 'bullet' || text.startsWith('• ');
      if (isInlineBullet) {
        text = text.replace(/^•\s+/, '');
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
      } else if (options.styleFinanceRoles && /\|\s*\d+\+/.test(text)) {
        container.appendChild(el('p', 'cv-role-title', text));
      } else if (options.styleFinanceRoles && (/\b20\d{2}\b.*[-–]/.test(text) || /^(?:London|Athens|Λονδίνο|Αθήνα),/i.test(text))) {
        container.appendChild(el('p', 'cv-role-meta', text));
      } else if (options.styleUppercaseRoles && text === text.toUpperCase() && text.length > 5 && !/\d{4}/.test(text)) {
        container.appendChild(el('p', 'cv-role-upper', text));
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
          const dm = /^(\d{1,2}\/\d{1,2}\/\d{4}\s*[–-]\s*.+)$/.exec(text);
          if (dm && text.length < 40) {
            p.className = 'cv-it-date-range';
            p.textContent = text;
            container.appendChild(p);
            continue;
          }
        }
        appendRichText(p, text);
        container.appendChild(p);
      }
    }
  }

  function renderSidebarWithRichCues(id, aside, sidebarBlocks) {
    let section = '';
    let inTechSkills = false;
    let skillIdx = 0;
    let contactIdx = 0;
    let socialIdx = 0;
    const levels = SKILL_LEVELS[id] || [];
    let currentList = null;

    const contactIconsFinance = ['phone', 'mail', 'linkedin', 'home'];
    const contactIconsHosp = ['phone', 'mail', 'home', 'airbnb', 'globe'];
    const socialIcons = ['skype', 'facebook'];

    for (let i = 0; i < sidebarBlocks.length; i++) {
      const b = sidebarBlocks[i];
      const text = (b.text || '').trim();
      if (!text) continue;

      if (b.type === 'heading') {
        currentList = null;
        inTechSkills = false;
        const norm = text.replace(/\s+/g, '').toUpperCase();
        if (/CONTACT|ΕΠΑΦΗ|ΕΠΙΚΟΙΝΩΝΙΑ/.test(norm)) section = 'contact';
        else if (/CERTIFICATION|ΠΙΣΤΟΠΟΙΗΣΗ/.test(norm)) section = 'cert';
        else if (/SKILLS|ΔΕΞΙΟΤΗΤΕΣ/.test(norm)) section = 'skills';
        else if (/INTERESTS|ΕΝΔΙΑΦΕΡΟΝΤΑ/.test(norm)) section = 'interests';
        else if (/LANGUAGES|ΓΛΩΣΣΕΣ/.test(norm)) section = 'languages';
        else if (/QUALIFICATION|ΠΡΟΣΟΝΤΑ/.test(norm)) section = 'qualifications';
        else section = 'other';

        aside.appendChild(el('h3', '', text));
        continue;
      }

      if (/^Kaggle\s*\|\s*Certified/i.test(text)) {
        currentList = null;
        const badge = el('div', 'cv-kaggle-badge');
        badge.appendChild(el('span', 'cv-kaggle-word', 'Kaggle'));
        badge.appendChild(el('span', 'cv-kaggle-sep', '|'));
        badge.appendChild(el('span', 'cv-kaggle-cert', 'Certified'));
        badge.appendChild(makeIcon('checkGreen', 'cv-ico cv-ico-check'));
        aside.appendChild(badge);
        continue;
      }

      if (/TECHNICAL KNOWLEDGE|ΤΕΧΝΙΚΕΣ ΓΝΩΣΕΙΣ/i.test(text)) {
        currentList = null;
        inTechSkills = true;
        aside.appendChild(el('p', 'cv-arrow-subhead', text.replace(/^[•➢]\s+/, '')));
        continue;
      }

      if (inTechSkills && b.type === 'paragraph') {
        const pct = levels[skillIdx] ?? 85;
        skillIdx++;
        const row = el('div', 'cv-skill-bar-row');
        row.appendChild(el('span', 'cv-skill-bar-label', text));
        const track = el('div', 'cv-skill-bar-track');
        const fill = el('div', 'cv-skill-bar-fill');
        fill.style.width = `${pct}%`;
        track.appendChild(fill);
        row.appendChild(track);
        aside.appendChild(row);
        continue;
      }

      if (section === 'contact' && b.type === 'paragraph') {
        const iconList = id === 'finance-2026' ? contactIconsFinance : contactIconsHosp;
        const iconName = iconList[contactIdx] || 'globe';
        contactIdx++;
        const row = el('div', 'cv-icon-row');
        row.appendChild(makeIcon(iconName, 'cv-ico'));
        const span = el('span');
        appendRichText(span, text);
        row.appendChild(span);
        aside.appendChild(row);
        continue;
      }

      if (section === 'cert' && id === 'finance-2026' && b.type === 'paragraph' && /^\([αεae1]\d?\)|^[αεa]\d?[:)]/i.test(text)) {
        const row = el('div', 'cv-cert-row');
        row.appendChild(el('span', '', text));
        row.appendChild(makeIcon('checkGreen', 'cv-ico cv-ico-check'));
        aside.appendChild(row);
        continue;
      }

      if (section === 'interests' && b.type === 'paragraph' && !text.startsWith('• ')) {
        currentList = null;
        if (socialIdx === 0) {
          const row = el('div', 'cv-icon-row cv-social-row');
          row.appendChild(makeIcon('skype', 'cv-ico'));
          row.appendChild(el('span', '', text));
          aside.appendChild(row);
          const tw = el('div', 'cv-icon-row cv-social-row');
          tw.appendChild(makeIcon('twitter', 'cv-ico'));
          aside.appendChild(tw);
        } else {
          const row = el('div', 'cv-icon-row cv-social-row');
          row.appendChild(makeIcon(socialIcons[Math.min(socialIdx, socialIcons.length - 1)], 'cv-ico'));
          row.appendChild(el('span', '', text));
          aside.appendChild(row);
        }
        socialIdx++;
        continue;
      }

      if (b.type === 'bullet' && /^(PROFESSIONAL|ΕΠΑΓΓΕΛΜΑΤΙΑΣ|CERTIFICATIONS|CERTIFICATES|ΠΙΣΤΟΠΟΙΗΣΕΙΣ)$/i.test(text.replace(/^[•➢]\s+/, ''))) {
        currentList = null;
        aside.appendChild(el('p', 'cv-arrow-subhead', text.replace(/^[•➢]\s+/, '')));
        continue;
      }

      const isBullet = b.type === 'bullet' || text.startsWith('• ');
      if (isBullet) {
        if (!currentList) {
          currentList = el('ul');
          aside.appendChild(currentList);
        }
        const li = el('li');
        appendRichText(li, text.replace(/^•\s+/, ''));
        currentList.appendChild(li);
      } else {
        currentList = null;
        const p = el('p');
        appendRichText(p, text);
        aside.appendChild(p);
      }
    }
  }

  function renderInsuranceReferences(container, refHeading, refBlocks) {
    container.appendChild(el('div', 'cv-ref-banner', refHeading.text));
    const texts = refBlocks.map(b => b.text.trim()).filter(Boolean);
    const grid = el('div', 'cv-ref-grid');
    const cardsData = [
      texts.slice(0, 1).concat(texts.slice(2, 3)),
      texts.slice(1, 2).concat(texts.slice(3, 5)),
      texts.slice(5, 6).concat(texts.slice(8, 9)),
      texts.slice(6, 8).concat(texts.slice(9)),
    ];
    for (const lines of cardsData) {
      if (!lines.length) continue;
      const card = el('div', 'cv-ref-card');
      card.appendChild(makeIcon('person', 'cv-ref-person'));
      for (let i = 0; i < lines.length; i++) {
        const p = el('p', i === 0 ? 'cv-ref-name' : 'cv-ref-line');
        appendRichText(p, lines[i]);
        card.appendChild(p);
      }
      grid.appendChild(card);
    }
    container.appendChild(grid);
  }

  // 1, 3, 7. True-to-life 2-page A4 executive templates
  function renderTwoColumnCV(id, blocks, copy, previewOnly) {
    const stack = el('div', `cv-doc-stack cv-theme-${id}`);
    const skipIdx = blocks.findIndex(b => b.region === 'skip');
    const p1Blocks = skipIdx > 0 ? blocks.slice(0, skipIdx) : blocks;
    const p2Blocks = skipIdx > 0 ? blocks.slice(skipIdx + 1) : [];

    const nameBlock = p1Blocks.find(b => b.role === 'name') || p1Blocks[0];
    const subBlock = p1Blocks.find(b => b.role === 'subtitle');

    // Page 1
    const page1 = el('div', `cv-page cv-page-a4 cv-sheet cv-theme-${id}`);
    const header1 = el('div', 'cv-doc-header');
    if (id === 'insurance-el-2024') {
      const portraitWrap = el('div', 'cv-portrait-wrap');
      const img = document.createElement('img');
      img.src = '/cv-files/portrait-insurance.jpg';
      img.alt = '';
      img.className = 'cv-portrait';
      img.loading = 'lazy';
      portraitWrap.appendChild(img);
      header1.appendChild(portraitWrap);
    }
    const titleGroup1 = el('div', 'cv-doc-title-group');
    if (nameBlock) titleGroup1.appendChild(el('h3', 'cv-doc-name', nameBlock.text));
    if (subBlock) titleGroup1.appendChild(el('p', 'cv-doc-subtitle', subBlock.text));
    header1.appendChild(titleGroup1);
    page1.appendChild(header1);

    const cols1 = el('div', 'cv-two-col');
    const aside1 = el('aside', 'cv-sidebar');
    const main1 = el('div', 'cv-main');
    renderSidebarWithRichCues(id, aside1, p1Blocks.filter(b => b.region === 'sidebar'));
    appendMainBlocks(main1, p1Blocks.filter(b => b.region === 'main'), {
      mergeBullets: true,
      styleFinanceRoles: id === 'finance-2026',
      styleUppercaseRoles: id !== 'finance-2026',
    });
    cols1.append(aside1, main1);
    page1.appendChild(cols1);
    stack.appendChild(page1);

    // Page 2 (rendered in full popup reader)
    if (!previewOnly && p2Blocks.length) {
      const page2 = el('div', `cv-page cv-page-a4 cv-sheet cv-theme-${id}`);
      const header2 = el('div', 'cv-doc-header cv-doc-header-p2');
      if (nameBlock) header2.appendChild(el('h3', 'cv-doc-name', nameBlock.text));
      page2.appendChild(header2);

      const cols2 = el('div', 'cv-two-col');
      const aside2 = el('aside', 'cv-sidebar');
      const main2 = el('div', 'cv-main');

      renderSidebarWithRichCues(id, aside2, p2Blocks.filter(b => b.region === 'sidebar'));

      const main2Blocks = p2Blocks.filter(b => b.region === 'main');
      if (id === 'finance-2026') {
        const expHead = p1Blocks.find(b => b.region === 'main' && b.type === 'heading' && /EXPERIENCE|ΕΜΠΕΙΡΙΑ/i.test(b.text));
        if (expHead) main2.appendChild(el('h3', '', expHead.text));
        appendMainBlocks(main2, main2Blocks, { mergeBullets: true, styleFinanceRoles: true });
      } else if (id === 'insurance-el-2024') {
        main2.appendChild(el('h3', '', copy.expContinues));
        const refIdx = main2Blocks.findIndex(b => b.type === 'heading' && /REFERENCE|ΠΑΡΑΠΟΜΠΕΣ|ΣΥΣΤΑΣΕΙΣ/i.test(b.text));
        if (refIdx >= 0) {
          appendMainBlocks(main2, main2Blocks.slice(0, refIdx), { mergeBullets: true, styleUppercaseRoles: true });
          renderInsuranceReferences(main2, main2Blocks[refIdx], main2Blocks.slice(refIdx + 1));
        } else {
          appendMainBlocks(main2, main2Blocks, { mergeBullets: true, styleUppercaseRoles: true });
        }
      } else {
        main2.appendChild(el('h3', '', copy.expContinues));
        appendMainBlocks(main2, main2Blocks, { mergeBullets: true, styleUppercaseRoles: true });
      }

      cols2.append(aside2, main2);
      page2.appendChild(cols2);
      stack.appendChild(page2);
    }

    return stack;
  }

  // 2. General Short CV: 1 US Letter Landscape 4-Band Color-Coded Infographic
  function renderGeneralShortCV(blocks, copy) {
    const sheet = el('div', 'cv-page cv-page-landscape cv-sheet cv-theme-general-short');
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
        const body = el('div', 'cv-band-body cv-band-contact-rows');
        for (const item of contactSec.items) {
          const txt = item.text.trim();
          if (/^e-mail$/i.test(txt)) continue;
          const row = el('div', 'cv-band-contact-row');
          if (/linkedin\.com/i.test(txt)) {
            const parts = txt.split(/\s+(?=linkedin\.com)/i);
            const emailCell = el('div', 'cv-band-cell');
            appendRichText(emailCell, parts[0] || txt);
            const liCell = el('div', 'cv-band-cell cv-linkedin-cell');
            const badge = el('span', 'cv-linkedin-logo');
            badge.appendChild(document.createTextNode('Linked'));
            badge.appendChild(el('span', 'cv-linkedin-in', 'in'));
            liCell.appendChild(badge);
            if (parts[1]) appendRichText(liCell, parts[1]);
            row.append(emailCell, liCell);
          } else {
            const cell = el('div', 'cv-band-cell cv-band-cell-wide');
            appendRichText(cell, txt);
            row.appendChild(cell);
          }
          body.appendChild(row);
        }
        content.appendChild(body);
      }));
    }

    if (productsSec) {
      sheet.appendChild(makeBand('cv-band-products', copy.bandTabs.products, content => {
        content.appendChild(el('div', 'cv-band-head', productsSec.heading));
        const body = el('div', 'cv-band-body');
        appendMainBlocks(body, productsSec.items);
        content.appendChild(body);
      }));
    }

    if (hcmcSec) {
      sheet.appendChild(makeBand('cv-band-hcmc', copy.bandTabs.hcmc, content => {
        content.appendChild(el('div', 'cv-band-head', hcmcSec.heading));
        const body = el('div', 'cv-band-body');
        appendMainBlocks(body, hcmcSec.items);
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
          appendMainBlocks(leftBody, expLeft.items);
          leftCol.appendChild(leftBody);
          split.appendChild(leftCol);
        }
        if (expRight) {
          const rightCol = el('div', 'cv-band-col cv-band-col-right');
          rightCol.appendChild(el('div', 'cv-band-head', expRight.heading));
          const rightBody = el('div', 'cv-band-body');
          appendMainBlocks(rightBody, expRight.items);
          rightCol.appendChild(rightBody);
          split.appendChild(rightCol);
        }
        content.appendChild(split);
      }));
    }

    return sheet;
  }

  // 4 & 6. Centered Cover-Page Formal CVs (multi-page US Letter with real Cover Page + page numbers)
  function renderCenteredFormalCV(id, blocks, previewOnly) {
    const stack = el('div', `cv-doc-stack cv-theme-${id}`);
    const bodyStart = blocks.findIndex(b => b.type === 'heading' && /^1\.\s/.test(b.text));
    const coverBlocks = bodyStart > 0 ? blocks.slice(0, bodyStart) : blocks;
    const restBlocks = bodyStart > 0 ? blocks.slice(bodyStart) : [];

    // Page 1: True Formal Cover Page
    const page1 = el('div', `cv-page cv-page-letter cv-page-cover cv-sheet cv-theme-${id}`);
    const cover = el('div', 'cv-formal-cover');
    let yearStamp = '';
    coverBlocks.forEach((b, idx) => {
      const txt = b.text.trim();
      if (idx === 0) {
        cover.appendChild(el('h3', 'cv-formal-name', txt));
      } else if (/^(20\d{2})$/.test(txt)) {
        yearStamp = txt;
      } else if (idx === 1 || idx === 2) {
        cover.appendChild(el('p', 'cv-formal-role', txt));
      } else if (/^(Education|Εκπαίδευση):?$/i.test(txt)) {
        cover.appendChild(el('h4', 'cv-formal-edu-head', txt));
      } else if (/^(Graduated|Αποφοίτησ)/i.test(txt)) {
        const m = /^((?:Graduated|Αποφοίτησ\S*)\s+\d{4})\s+(University of East London|Πανεπιστήμιο Ανατολικού Λονδίνου)\s+(.+)$/i.exec(txt);
        if (m) {
          const row = el('div', 'cv-formal-edu-grid');
          row.appendChild(el('span', '', m[1]));
          row.appendChild(el('span', '', m[2]));
          row.appendChild(el('strong', '', m[3]));
          cover.appendChild(row);
        } else {
          cover.appendChild(el('p', 'cv-formal-note', txt));
        }
      } else {
        const p = el('p', idx <= 4 ? 'cv-formal-contact' : 'cv-formal-note');
        appendRichText(p, txt);
        cover.appendChild(p);
      }
    });
    page1.appendChild(cover);
    const foot1 = el('div', 'cv-page-foot');
    if (yearStamp && id === 'real-estate-2021') foot1.appendChild(el('p', 'cv-formal-year', yearStamp));
    foot1.appendChild(el('span', 'cv-page-num', '1'));
    page1.appendChild(foot1);
    stack.appendChild(page1);

    if (!previewOnly && restBlocks.length) {
      // Split Real Estate into Page 2 (1-3) and Page 3 (4-5)
      const p3Start = id === 'real-estate-2021'
        ? restBlocks.findIndex(b => b.type === 'heading' && /^4\.\s/.test(b.text))
        : -1;
      const pageSlices = p3Start > 0
        ? [restBlocks.slice(0, p3Start), restBlocks.slice(p3Start)]
        : [restBlocks];

      pageSlices.forEach((slice, sIdx) => {
        const page = el('div', `cv-page cv-page-letter cv-sheet cv-theme-${id}`);
        if (id === 'sales-2018' && sIdx === 0 && yearStamp) {
          page.appendChild(el('p', 'cv-formal-year-top', yearStamp));
        }
        const body = el('div', 'cv-formal-body');
        for (const b of slice) {
          const txt = (b.text || '').trim();
          if (!txt) continue;
          if (b.type === 'heading') {
            body.appendChild(el('h3', '', txt));
          } else if (/^(Extensive Knowledge|Good Knowledge|Εκτεταμένη γνώση|Καλή γνώση):/i.test(txt)) {
            const colon = txt.indexOf(':');
            const p = el('p');
            p.appendChild(el('span', 'cv-underline-lead', txt.slice(0, colon + 1)));
            appendRichText(p, txt.slice(colon + 1));
            body.appendChild(p);
          } else {
            const p = el('p');
            appendRichText(p, txt);
            body.appendChild(p);
          }
        }
        page.appendChild(body);
        const foot = el('div', 'cv-page-foot');
        foot.appendChild(el('span', 'cv-page-num', String(sIdx + 2)));
        page.appendChild(foot);
        stack.appendChild(page);
      });
    }

    return stack;
  }

  // 5. Security 2020: 1 A4 page with right-aligned header, underlined title, italic sections, 3-col peach table
  function renderSecurityCV(blocks, copy) {
    const sheet = el('div', 'cv-page cv-page-a4 cv-sheet cv-theme-security-2020');
    if (blocks.length > 0) {
      const header = el('div', 'cv-sec-header');
      const raw = blocks[0].text.trim();
      const parts = raw.split(/\s+(?=\d{1,3}\s+[A-ZΑ-Ω]|\+?\d{9,}|[A-Za-z0-9._%+-]+@)/);
      for (const line of parts) {
        const p = el('p');
        appendRichText(p, line);
        header.appendChild(p);
      }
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
    for (const b of mainBlocks) {
      const txt = (b.text || '').trim();
      if (!txt) continue;
      if (b.type === 'heading') {
        mainWrap.appendChild(el('h3', 'cv-sec-heading', txt));
      } else {
        const numbered = txt.split(/\s+(?=[1-4]\)\s)/);
        if (numbered.length > 1) {
          for (const item of numbered) mainWrap.appendChild(el('p', 'cv-sec-detail', item));
        } else {
          const venues = txt.split(/(?<=\))\s+(?=[A-ZΑ-Ω])/);
          for (const v of venues) mainWrap.appendChild(el('p', 'cv-sec-detail', v));
        }
      }
    }
    sheet.appendChild(mainWrap);

    if (refBlocks.length) {
      const refWrap = el('div', 'cv-sec-refs');
      refWrap.appendChild(el('h3', 'cv-sec-heading', refBlocks[0].text));
      const joined = refBlocks.slice(1).map(b => b.text.trim()).join(' ');

      const table = el('table', 'cv-peach-table');
      const tbody = el('tbody');
      const labels = copy.secRefLabels;
      const mName = /(?:Name|Όνομα):\s*([^\s:]+\s+[^\s:]+)\s+([^\s:]+\s+[^\s:]+)/i.exec(joined);
      const mOcc = /(?:Occupation|Επάγγελμα):\s*(.+?)\s+(Restaurant Manager|Διευθυντής Εστιατορίου)/i.exec(joined);
      const mYrs = /(?:Years Known|Έτη γνωριμίας):\s*(\d+\+)\s+(\d+\+)/i.exec(joined);
      const mTel = /(?:Contact Number|Τηλέφωνο):\s*(\d+)\s+(\d+)/i.exec(joined);
      const mAddr = /(?:Address|Διεύθυνση):\s*(.+?[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\s+(.+)$/i.exec(joined);

      if (mName && mOcc && mYrs && mTel && mAddr) {
        const rows = [
          [labels[0], mName[1], mName[2], true],
          [labels[1], mOcc[1], mOcc[2], false],
          [labels[2], mYrs[1], mYrs[2], false],
          [labels[3], mTel[1], mTel[2], false],
          [labels[4], mAddr[1], mAddr[2], false],
        ];
        for (const [label, col1, col2, isBold] of rows) {
          const tr = el('tr');
          tr.appendChild(el('th', '', label));
          tr.appendChild(el('td', isBold ? 'cv-peach-bold' : '', col1));
          tr.appendChild(el('td', isBold ? 'cv-peach-bold' : '', col2));
          tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        refWrap.appendChild(table);
      } else {
        const box = el('div', 'cv-peach-fallback');
        for (const b of refBlocks.slice(1)) {
          const row = el('div', 'cv-peach-row');
          appendRichText(row, b.text);
          box.appendChild(row);
        }
        refWrap.appendChild(box);
      }
      sheet.appendChild(refWrap);
    }
    return sheet;
  }

  // 8. IT Sales: True 3-page A4 replica — Page 1 Lavender (#e8eafc), Pages 2 & 3 Crisp White (#ffffff) with crimson traits rail
  function renderItSalesCV(blocks, copy, previewOnly) {
    const stack = el('div', 'cv-doc-stack cv-theme-it-sales-stack');

    // Find split points matching original 3 pages:
    // Page 1 ends at "Employment History" heading; Page 2 ends before "Other Interests/Hobbies"; Page 3 is Interests + References
    const empIdx = blocks.findIndex(b => b.type === 'heading' && /Employment History|Ιστορικό Απασχόλησης/i.test(b.text));
    const hobbiesIdx = blocks.findIndex(b => b.type === 'heading' && /Other Interests|Hobbies|Άλλα Ενδιαφέροντα/i.test(b.text));

    const p1End = empIdx >= 0 ? empIdx + 1 : blocks.length;
    const p1Blocks = blocks.slice(0, p1End);
    const p2Blocks = empIdx >= 0 ? blocks.slice(p1End, hobbiesIdx >= 0 ? hobbiesIdx : blocks.length) : [];
    const p3Blocks = hobbiesIdx >= 0 ? blocks.slice(hobbiesIdx) : [];

    // Page 1 (Lavender)
    const page1 = el('div', 'cv-page cv-page-a4 cv-sheet cv-theme-it-sales cv-it-page-lavender');
    const header = el('div', 'cv-it-header');
    let startIdx = 0;
    if (p1Blocks.length >= 2) {
      const first = p1Blocks[0].text.trim();
      const second = p1Blocks[1].text.trim();
      const words = first.split(/\s+/);
      const maybeFirstName = words.length > 2 ? words.pop() : '';
      header.appendChild(el('div', 'cv-it-address', words.join(' ')));
      const nameBox = el('div', 'cv-it-name');
      if (maybeFirstName) nameBox.appendChild(el('span', '', maybeFirstName));
      nameBox.appendChild(el('span', '', second));
      header.appendChild(nameBox);
      startIdx = 2;
    }
    page1.appendChild(header);

    const body1 = el('div', 'cv-it-body');
    if (p1Blocks[startIdx] && p1Blocks[startIdx].type === 'paragraph') {
      const meta = el('div', 'cv-it-meta');
      const raw = p1Blocks[startIdx].text.trim();
      const segs = raw.split(/\s+(?=(?:Date of Birth|Nationality|Home Number|Mobile|Email|Full Driving|Ημερομηνία|Εθνικότητα|Σταθερό|Κινητό|Άδεια):?)/i);
      const grid = el('div', 'cv-it-meta-grid');
      let noteText = '';
      for (const seg of segs) {
        if (/Full Driving|Άδεια οδήγησης/i.test(seg)) {
          noteText = seg;
        } else {
          const colon = seg.indexOf(':');
          const cell = el('div', 'cv-it-meta-cell');
          if (colon > 0) {
            cell.appendChild(el('strong', '', seg.slice(0, colon + 1) + ' '));
            appendRichText(cell, seg.slice(colon + 1).trim());
          } else {
            appendRichText(cell, seg);
          }
          grid.appendChild(cell);
        }
      }
      meta.appendChild(grid);
      if (noteText) meta.appendChild(el('p', 'cv-it-license-note', noteText));
      body1.appendChild(meta);
      startIdx++;
    }
    appendMainBlocks(body1, p1Blocks.slice(startIdx), { boldYearPrefix: true });
    page1.appendChild(body1);
    stack.appendChild(page1);

    function makeTraitsRail() {
      const rail = el('aside', 'cv-it-traits');
      for (const trait of copy.itTraits) rail.appendChild(el('span', 'cv-it-trait', trait));
      return rail;
    }

    // Page 2 (White sheet with Employment History + Software/Hardware + right crimson traits rail)
    if (!previewOnly && p2Blocks.length) {
      const page2 = el('div', 'cv-page cv-page-a4 cv-sheet cv-theme-it-sales cv-it-page-white');
      const famIdx = p2Blocks.findIndex(b => b.type === 'heading' && /familiar with|εξοικειωμένος/i.test(b.text));
      const empPart = famIdx >= 0 ? p2Blocks.slice(0, famIdx) : p2Blocks;
      const skillPart = famIdx >= 0 ? p2Blocks.slice(famIdx) : [];

      appendMainBlocks(page2, empPart, { boldYearPrefix: true });

      if (skillPart.length) {
        const lowerGrid = el('div', 'cv-it-lower-grid');
        const lowerMain = el('div', 'cv-it-lower-main');
        let currentList = null;
        for (const b of skillPart) {
          const txt = (b.text || '').trim();
          if (!txt) continue;
          if (b.type === 'heading') {
            currentList = null;
            const isSub = /^(Software|Hardware|Λογισμικό|Υλικό)$/i.test(txt);
            lowerMain.appendChild(el('h3', isSub ? 'cv-it-subhead' : '', txt));
          } else {
            if (!currentList) {
              currentList = el('ul', 'cv-it-checkbox-list');
              lowerMain.appendChild(currentList);
            }
            const li = el('li');
            appendRichText(li, txt.replace(/^[•❏]\s+/, ''));
            currentList.appendChild(li);
          }
        }
        lowerGrid.append(lowerMain, makeTraitsRail());
        page2.appendChild(lowerGrid);
      }
      stack.appendChild(page2);
    }

    // Page 3 (White sheet with Other Interests/Hobbies + indented References + right crimson traits rail)
    if (!previewOnly && p3Blocks.length) {
      const page3 = el('div', 'cv-page cv-page-a4 cv-sheet cv-theme-it-sales cv-it-page-white');
      const grid3 = el('div', 'cv-it-lower-grid');
      const main3 = el('div', 'cv-it-lower-main');
      let currentList = null;
      let inHobbies = false;
      for (const b of p3Blocks) {
        const txt = (b.text || '').trim();
        if (!txt) continue;
        if (b.type === 'heading') {
          currentList = null;
          inHobbies = /Interests|Hobbies|Ενδιαφέροντα/i.test(txt);
          main3.appendChild(el('h3', '', txt));
        } else if (inHobbies) {
          if (!currentList) {
            currentList = el('ul', 'cv-it-checkbox-list');
            main3.appendChild(currentList);
          }
          const li = el('li');
          appendRichText(li, txt.replace(/^[•❏]\s+/, ''));
          currentList.appendChild(li);
        } else {
          currentList = null;
          const p = el('p', 'cv-it-ref-line');
          appendRichText(p, txt);
          main3.appendChild(p);
        }
      }
      grid3.append(main3, makeTraitsRail());
      page3.appendChild(grid3);
      stack.appendChild(page3);
    }

    return stack;
  }

  // 9. Office Administration 2018: 1 US Letter page with Bell MT serif title & bold-italic underlined sections
  function renderOfficeAdminCV(blocks) {
    const sheet = el('div', 'cv-page cv-page-letter cv-sheet cv-theme-office-administration-2018');
    if (blocks.length > 0) {
      sheet.appendChild(el('h3', 'cv-office-title', blocks[0].text));
    }
    const body = el('div', 'cv-office-body');
    let currentList = null;
    for (const b of blocks.slice(1)) {
      const txt = (b.text || '').trim();
      if (!txt) continue;
      if (b.type === 'heading') {
        currentList = null;
        body.appendChild(el('h3', '', txt));
      } else {
        if (!currentList) {
          currentList = el('ul');
          body.appendChild(currentList);
        }
        const li = el('li');
        const m = /^(\d+\s+(?:Years?|Έτη|Έτος))\s+(.+)$/i.exec(txt);
        if (m) {
          li.appendChild(el('strong', 'cv-office-lead', m[1] + ' '));
          appendRichText(li, m[2]);
        } else {
          appendRichText(li, txt);
        }
        currentList.appendChild(li);
      }
    }
    sheet.appendChild(body);
    return sheet;
  }

  function buildDocument(id, blocks, copy, previewOnly = false) {
    if (id === 'finance-2026' || id === 'hospitality-el-2025' || id === 'insurance-el-2024') {
      return renderTwoColumnCV(id, blocks, copy, previewOnly);
    }
    if (id === 'general-short') return renderGeneralShortCV(blocks, copy);
    if (id === 'real-estate-2021' || id === 'sales-2018') return renderCenteredFormalCV(id, blocks, previewOnly);
    if (id === 'security-2020') return renderSecurityCV(blocks, copy);
    if (id === 'it-sales') return renderItSalesCV(blocks, copy, previewOnly);
    if (id === 'office-administration-2018') return renderOfficeAdminCV(blocks);
    const sheet = el('div', 'cv-page cv-sheet');
    appendMainBlocks(sheet, blocks);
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
    if (!readerDialog.open) readerDialog.showModal();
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
      readerStage.replaceChildren(buildDocument(activeReaderId, blocks, copy, false));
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
          bodyEl.replaceChildren(buildDocument(id, blocks, copy, true));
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

      // Dedicated print-to-PDF harness mode (renders exact popup replica directly for Chrome PDF export)
      const printRoot = document.getElementById('cv-print-root');
      if (printRoot) {
        const params = new URLSearchParams(window.location.search);
        const id = params.get('id');
        const lang = SUPPORTED_LANGS.has(params.get('lang')) ? params.get('lang') : 'en';
        const copy = UI_COPY[lang];
        const blocks = documentsData[lang]?.[id];
        document.documentElement.lang = lang;
        printRoot.lang = lang;
        if (Array.isArray(blocks) && blocks.length) {
          printRoot.replaceChildren(buildDocument(id, blocks, copy, false));
        }
        document.body.dataset.cvPrintReady = 'true';
        return;
      }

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
