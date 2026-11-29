/**
 * Brackets Web Hub — Definition ([...]) and Person (@...) Autocomplete
 * Loaded before app.js as classic global helpers.
 */

let defAutocompleteEl = null;
let activeAutocompleteTarget = null;
let activeAutocompleteMode = 'definition'; // 'definition' | 'person'
let currentFilteredDefs = [];
let selectedDefIndex = 0;
let bracketStartIndex = -1;
let _autocompleteGlobalListenersAttached = false;

function getOrCreateDefAutocompletePopover() {
  if (defAutocompleteEl) return defAutocompleteEl;
  defAutocompleteEl = document.createElement('div');
  defAutocompleteEl.id = 'defAutocompletePopover';
  defAutocompleteEl.className = 'def-autocomplete-popover';
  document.body.appendChild(defAutocompleteEl);
  return defAutocompleteEl;
}

function hideDefinitionAutocomplete() {
  if (defAutocompleteEl) {
    defAutocompleteEl.style.display = 'none';
    defAutocompleteEl.innerHTML = '';
  }
  activeAutocompleteTarget = null;
  currentFilteredDefs = [];
  selectedDefIndex = 0;
  bracketStartIndex = -1;
}

function positionAutocompletePopover(target) {
  if (!defAutocompleteEl || !target) return;
  const rect = target.getBoundingClientRect();
  const popoverWidth = Math.min(Math.max(rect.width, 280), 380);

  let left = rect.left;
  if (left + popoverWidth > window.innerWidth - 8) {
    left = window.innerWidth - popoverWidth - 8;
  }
  if (left < 8) left = 8;

  const popoverHeight = Math.min(currentFilteredDefs.length * 48 + 32, 220);
  const spaceBelow = window.innerHeight - rect.bottom;
  const spaceAbove = rect.top;

  let top = rect.bottom + 4;
  if (spaceBelow < popoverHeight && spaceAbove > spaceBelow) {
    top = Math.max(8, rect.top - popoverHeight - 4);
  }

  defAutocompleteEl.style.position = 'fixed';
  defAutocompleteEl.style.top = `${top}px`;
  defAutocompleteEl.style.left = `${left}px`;
  defAutocompleteEl.style.width = `${popoverWidth}px`;
  defAutocompleteEl.style.display = 'block';
}

function renderAutocompleteItems() {
  if (!defAutocompleteEl || !currentFilteredDefs.length) {
    hideDefinitionAutocomplete();
    return;
  }

  let html = '';
  if (activeAutocompleteMode === 'person') {
    html = `<div class="def-autocomplete-header">
      <span>👤 Personas guardadas</span>
      <span style="font-size:0.7rem; opacity:0.7;">↵ / Tab</span>
    </div>`;

    currentFilteredDefs.forEach((person, idx) => {
      const isSelected = idx === selectedDefIndex;
      const handle = person.handle || '';
      const cleanRaw = handle.replace(/^@/, '');
      const displayName = person.name && person.name !== cleanRaw ? person.name : '';
      html += `
        <div class="def-autocomplete-item ${isSelected ? 'active' : ''}" data-index="${idx}">
          <div class="def-autocomplete-code">
            <span class="def-item-icon">👤</span>
            <span class="def-item-id">${escapeHtml(handle)}</span>
            ${displayName ? `<span class="def-item-title">${escapeHtml(displayName)}</span>` : ''}
          </div>
        </div>
      `;
    });
  } else {
    html = `<div class="def-autocomplete-header">
      <span>🎫 Definiciones de la semana</span>
      <span style="font-size:0.7rem; opacity:0.7;">↵ / Tab</span>
    </div>`;

    currentFilteredDefs.forEach((def, idx) => {
      const isSelected = idx === selectedDefIndex;
      const defId = def.id || '';
      const defTitle = def.title && def.title !== defId ? def.title : '';
      const defUrl = def.url || '';
      html += `
        <div class="def-autocomplete-item ${isSelected ? 'active' : ''}" data-index="${idx}">
          <div class="def-autocomplete-code">
            <span class="def-item-icon">🎫</span>
            <span class="def-item-id">${escapeHtml(defId)}</span>
            ${defTitle ? `<span class="def-item-title">${escapeHtml(defTitle)}</span>` : ''}
          </div>
          ${defUrl ? `<div class="def-autocomplete-url">${escapeHtml(defUrl)}</div>` : ''}
        </div>
      `;
    });
  }

  defAutocompleteEl.innerHTML = html;

  const itemEls = defAutocompleteEl.querySelectorAll('.def-autocomplete-item');
  itemEls.forEach((item) => {
    const idx = parseInt(item.getAttribute('data-index'), 10);
    item.addEventListener('mousedown', (e) => {
      e.preventDefault();
      selectAutocompleteItem(idx);
    });
    item.addEventListener('touchstart', (e) => {
      e.preventDefault();
      selectAutocompleteItem(idx);
    }, { passive: false });
  });

  const activeEl = itemEls[selectedDefIndex];
  if (activeEl) {
    activeEl.scrollIntoView({ block: 'nearest' });
  }
}

function selectAutocompleteItem(index) {
  if (!activeAutocompleteTarget || index < 0 || index >= currentFilteredDefs.length) {
    hideDefinitionAutocomplete();
    return;
  }
  const item = currentFilteredDefs[index];
  const target = activeAutocompleteTarget;

  let insertText = '';
  if (activeAutocompleteMode === 'person') {
    let handle = item.handle || '';
    if (handle && !handle.startsWith('@')) {
      handle = `@${handle}`;
    }
    insertText = `${handle} `;
  } else {
    let defCode = item.id || '';
    if (!defCode.startsWith('[')) {
      defCode = `[${defCode}]`;
    }
    insertText = `${defCode} `;
  }

  const text = target.value;
  const cursorPos = target.selectionStart;
  const before = text.slice(0, bracketStartIndex);
  const after = text.slice(cursorPos);

  target.value = before + insertText + after;
  const newPos = before.length + insertText.length;
  target.selectionStart = newPos;
  target.selectionEnd = newPos;
  target.focus();
  target.dispatchEvent(new Event('input', { bubbles: true }));

  hideDefinitionAutocomplete();
}

function checkAndTriggerAutocomplete(inputEl) {
  const cursorPos = inputEl.selectionStart;
  const textBefore = inputEl.value.slice(0, cursorPos);

  // 1. Detectar '[' para Definiciones
  const defMatch = textBefore.match(/\[([^\]\s]*)$/);
  // 2. Detectar '@' para Personas guardadas
  const mentionMatch = textBefore.match(/(?:^|[\s(\[])(@([A-Za-zÁÉÍÓÚáéíóúñÑ0-9_-]*))$/);

  let mode = null;
  let filtered = [];
  let startIndex = -1;

  if (defMatch) {
    const definitions = (state.hubData && Array.isArray(state.hubData.definitions)) ? state.hubData.definitions : [];
    const query = normalizeSearchStr(defMatch[1]);
    filtered = definitions.filter((d) => {
      return (
        normalizeSearchStr(d.id).includes(query) ||
        normalizeSearchStr(d.title).includes(query) ||
        normalizeSearchStr(d.url).includes(query)
      );
    }).reverse();
    mode = 'definition';
    startIndex = cursorPos - defMatch[0].length;
  } else if (mentionMatch) {
    const people = (state.hubData && Array.isArray(state.hubData.people)) ? state.hubData.people : [];
    const query = normalizeSearchStr(mentionMatch[2]);
    filtered = people.filter((p) => {
      return (
        normalizeSearchStr(p.handle).includes(query) ||
        normalizeSearchStr(p.name).includes(query)
      );
    });
    mode = 'person';
    startIndex = cursorPos - mentionMatch[1].length;
  }

  if (!mode || !filtered.length) {
    hideDefinitionAutocomplete();
    return;
  }

  getOrCreateDefAutocompletePopover();
  activeAutocompleteTarget = inputEl;
  activeAutocompleteMode = mode;
  currentFilteredDefs = filtered;
  bracketStartIndex = startIndex;
  if (selectedDefIndex >= filtered.length) {
    selectedDefIndex = 0;
  }

  renderAutocompleteItems();
  positionAutocompletePopover(inputEl);
}

function attachDefinitionAutocomplete(inputEl) {
  if (!inputEl || inputEl._defAutocompleteAttached) return;
  inputEl._defAutocompleteAttached = true;

  inputEl.addEventListener('input', () => {
    checkAndTriggerAutocomplete(inputEl);
  });

  inputEl.addEventListener('keydown', (e) => {
    if (defAutocompleteEl && defAutocompleteEl.style.display !== 'none' && activeAutocompleteTarget === inputEl) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopImmediatePropagation();
        selectedDefIndex = (selectedDefIndex + 1) % currentFilteredDefs.length;
        renderAutocompleteItems();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopImmediatePropagation();
        selectedDefIndex = (selectedDefIndex - 1 + currentFilteredDefs.length) % currentFilteredDefs.length;
        renderAutocompleteItems();
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        e.stopImmediatePropagation();
        selectAutocompleteItem(selectedDefIndex);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        hideDefinitionAutocomplete();
        return;
      }
    }
  });

  inputEl.addEventListener('blur', () => {
    setTimeout(() => {
      if (activeAutocompleteTarget === inputEl) {
        hideDefinitionAutocomplete();
      }
    }, 180);
  });
}

function initAutocompleteGlobalListeners() {
  if (_autocompleteGlobalListenersAttached) return;
  _autocompleteGlobalListenersAttached = true;

  // Cerrar autocomplete si se hace clic fuera
  document.addEventListener('click', (e) => {
    if (defAutocompleteEl && defAutocompleteEl.style.display !== 'none') {
      if (!defAutocompleteEl.contains(e.target) && e.target !== activeAutocompleteTarget) {
        hideDefinitionAutocomplete();
      }
    }
  });

  window.addEventListener('resize', () => {
    if (activeAutocompleteTarget) positionAutocompletePopover(activeAutocompleteTarget);
  });

  window.addEventListener('scroll', () => {
    if (activeAutocompleteTarget) positionAutocompletePopover(activeAutocompleteTarget);
  }, true);
}
