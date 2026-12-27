(() => {
  const statusEl = document.getElementById('cv-status');
  const cards = Array.from(document.querySelectorAll('.cv-card[data-cv-id]'));

  function setFallback(bodyEl, message) {
    const p = document.createElement('p');
    p.className = 'cv-fallback';
    p.textContent = message;
    bodyEl.replaceChildren(p);
  }

  function renderBlocks(bodyEl, blocks) {
    if (!Array.isArray(blocks) || blocks.length === 0) {
      setFallback(bodyEl, 'Document text is unavailable. Use Export PDF above.');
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
      setFallback(bodyEl, 'Document text is unavailable. Use Export PDF above.');
      return;
    }

    bodyEl.replaceChildren(fragment);
  }

  async function loadDocuments() {
    try {
      const response = await fetch('/cv-documents.json', { credentials: 'same-origin' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const documents = await response.json();
      if (!documents || typeof documents !== 'object') {
        throw new Error('Invalid JSON payload');
      }

      for (const card of cards) {
        const id = card.getAttribute('data-cv-id');
        const bodyEl = card.querySelector('.cv-body');
        if (!bodyEl) continue;
        renderBlocks(bodyEl, documents[id]);
      }

      if (statusEl) {
        statusEl.hidden = true;
      }
    } catch (_err) {
      if (statusEl) {
        statusEl.dataset.state = 'error';
        statusEl.textContent = 'Could not load CV text. You can still export any PDF below.';
      }
      for (const card of cards) {
        const bodyEl = card.querySelector('.cv-body');
        if (bodyEl) {
          setFallback(bodyEl, 'HTML preview unavailable. Use Export PDF above.');
        }
      }
    }
  }

  loadDocuments();
})();
