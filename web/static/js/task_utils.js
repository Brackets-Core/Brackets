/**
 * Brackets Web Hub — Pure Task, Definition & HTML Helpers
 * Loaded before app.js as classic global helpers.
 */

// Helper de escape HTML
function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function isTicketFormat(text) {
  if (!text) return false;
  const clean = text.replace(/[\[\]🎫]/g, '').trim();
  return /^[A-Za-z]+-\d+$/.test(clean);
}

function normalizeSearchStr(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function extractJiraTicketFromUrl(urlOrText) {
  if (!urlOrText || typeof urlOrText !== 'string') return null;
  const str = urlOrText.trim();
  // 1. URL Jira estándar: /browse/KEY-123, selectedIssue=KEY-123, issues/KEY-123, key=KEY-123
  const m1 = str.match(/(?:browse\/|issues?\/|selectedIssue=|key=)([\w]+-\d+)/i);
  if (m1) return m1[1].toUpperCase();
  // 2. Ticket aislado o con corchetes/emoji: [🎫KEY-123], KEY-123
  const clean = str.replace(/[\[\]🎫]/g, '').trim();
  const m2 = clean.match(/^([A-Za-z][A-Za-z0-9_]*-\d+)$/);
  if (m2) return m2[1].toUpperCase();
  // 3. Clave en medio de una ruta o parámetro si contiene slash o mención Jira
  const m3 = str.match(/(?:^|[/=&#? ])([A-Za-z][A-Za-z0-9_]*-\d+)(?:[/&#? ]|$)/);
  if (m3 && (str.includes('/') || str.toLowerCase().includes('jira') || str.toLowerCase().includes('atlassian'))) {
    return m3[1].toUpperCase();
  }
  return null;
}

function parseDefinitionDisplay(def) {
  let raw = (def.id || '').trim();
  if (raw.startsWith('[') && raw.endsWith(']')) {
    raw = raw.slice(1, -1).trim();
  }

  let icon = '🔗';
  let badgeType = 'link';
  let code = raw;

  if (raw.includes('🎫')) {
    icon = '🎫';
    badgeType = 'jira';
    code = raw.replace(/🎫/g, '').trim();
  } else if (raw.includes('📊')) {
    icon = '📊';
    badgeType = 'dashboard';
    code = raw.replace(/📊/g, '').trim();
  } else if (raw.includes('🤖') || raw.includes('🧠') || raw.includes('🥑')) {
    icon = '🤖';
    badgeType = 'ai';
    code = raw.replace(/[🤖🧠🥑]/gu, '').trim();
  } else if (/^[A-Za-z0-9]+-\d+$/i.test(code)) {
    icon = '🎫';
    badgeType = 'jira';
  } else {
    const mEmoji = raw.match(/^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*(.*)$/u);
    if (mEmoji && mEmoji[2]) {
      icon = mEmoji[1];
      code = mEmoji[2].trim();
    }
  }

  let title = (def.title || '').trim();
  if (title.startsWith('[') && title.endsWith(']')) {
    title = title.slice(1, -1).trim();
  }
  title = title.replace(/[🎫📊🤖🧠🥑]/gu, '').trim();
  if (icon && icon !== '🔗' && title.startsWith(icon)) {
    title = title.slice(icon.length).trim();
  }

  const showTitle = Boolean(title && title.toLowerCase() !== code.toLowerCase());

  return { icon, badgeType, code, showTitle, title };
}

const EDIT_ICON_SVG = `<svg class="icon-edit-square" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4Z"/></svg>`;

function combineDescriptionAndSubtasks(descText, subtaskLines) {
  const cleanDesc = (descText || '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  const subs = Array.isArray(subtaskLines) ? subtaskLines.filter((l) => l.trim().length > 0) : [];
  const combined = [...cleanDesc, ...subs];
  return combined.length > 0 ? combined.join('\n') : null;
}

function parseTaskDescriptionLines(description) {
  if (!description) return [];
  const rawLines = String(description).split('\n');
  const items = [];
  rawLines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;
    const mSub = trimmed.match(/^\[([ xX])\]\s*(.*)$/);
    if (mSub) {
      items.push({
        isSubtask: true,
        done: mSub[1].toLowerCase() === 'x',
        text: mSub[2],
        lineIndex: idx
      });
    } else {
      items.push({
        isSubtask: false,
        text: trimmed,
        lineIndex: idx
      });
    }
  });
  return items;
}

function buildSubtaskCountBadgeHtml(description) {
  if (!description) return '';
  const items = parseTaskDescriptionLines(description);
  const subtasks = items.filter((i) => i.isSubtask);
  if (subtasks.length === 0) return '';
  const doneCount = subtasks.filter((s) => s.done).length;
  const stateCls = doneCount === subtasks.length ? 'completed' : 'in-progress';
  return `<span class="task-count-badge task-subtask-badge ${stateCls}" title="Subtareas completadas (${doneCount}/${subtasks.length})">[${doneCount}/${subtasks.length}]</span>`;
}

function isProjectSelectable(project, selectedProjectId = null) {
  if (!project || !project.id || project.id === 'POR_ASIGNAR') return false;
  if (selectedProjectId && project.id === selectedProjectId) return true;
  const st = (project.status || 'active').toLowerCase();
  return st === 'active';
}

function createSubtasksEditor(containerEl, initialSubtasks = []) {
  if (!containerEl) return { getLines: () => [] };
  containerEl.innerHTML = `
    <div class="subtasks-editor-header">
      <span class="subtasks-editor-label">Subtareas</span>
      <button type="button" class="btn-add-subtask-plus" title="Añadir subtarea">+</button>
    </div>
    <div class="subtasks-editor-rows"></div>
  `;
  const rowsEl = containerEl.querySelector('.subtasks-editor-rows');
  const btnAdd = containerEl.querySelector('.btn-add-subtask-plus');

  const addRow = (text = '', done = false, focusInput = false) => {
    const row = document.createElement('div');
    row.className = 'subtask-editor-row';
    row.innerHTML = `
      <input type="checkbox" class="subtask-editor-chk" ${done ? 'checked' : ''} title="Marcar completada">
      <input type="text" class="edit-input subtask-editor-input" value="${escapeHtml(text)}" placeholder="Paso o subtarea..." autocomplete="off">
      <button type="button" class="btn-remove-subtask" title="Quitar subtarea">✕</button>
    `;
    const input = row.querySelector('.subtask-editor-input');
    if (typeof attachDefinitionAutocomplete === 'function') {
      attachDefinitionAutocomplete(input);
    }
    row.querySelector('.btn-remove-subtask').addEventListener('click', (e) => {
      e.stopPropagation();
      row.remove();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        addRow('', false, true);
      }
    });
    rowsEl.appendChild(row);
    if (focusInput) input.focus();
  };

  (initialSubtasks || []).forEach((s) => addRow(s.text || '', Boolean(s.done), false));
  btnAdd.addEventListener('click', (e) => {
    e.stopPropagation();
    addRow('', false, true);
  });

  return {
    getLines: () => {
      const lines = [];
      rowsEl.querySelectorAll('.subtask-editor-row').forEach((row) => {
        const txt = (row.querySelector('.subtask-editor-input')?.value || '').trim();
        if (!txt) return;
        const done = Boolean(row.querySelector('.subtask-editor-chk')?.checked);
        lines.push(`[${done ? 'x' : ' '}] ${txt.replace(/^\[[ xX]\]\s*/, '')}`);
      });
      return lines;
    }
  };
}

function createInlineDefCreator(containerEl, titleInput) {
  if (!containerEl) return { ensurePendingDefinition: async () => {} };
  containerEl.innerHTML = `
    <div class="subtasks-editor-header">
      <span class="subtasks-editor-label">Definición / enlace</span>
      <button type="button" class="btn-add-subtask-plus btn-toggle-inline-def" title="Crear y vincular definición">+</button>
    </div>
    <div class="inline-def-box hidden">
      <div class="inline-def-inputs">
        <input type="text" class="edit-input inline-def-code" placeholder="Código o Ticket (ej: [🎫EXP-123] o 📂DOCS)" autocomplete="off">
        <input type="text" class="edit-input inline-def-url" placeholder="URL (https://...)" autocomplete="off">
      </div>
      <div class="inline-def-actions">
        <button type="button" class="btn-edit-save btn-save-inline-def">Añadir al título ✓</button>
      </div>
    </div>
  `;

  const toggleBtn = containerEl.querySelector('.btn-toggle-inline-def');
  const box = containerEl.querySelector('.inline-def-box');
  const codeInput = containerEl.querySelector('.inline-def-code');
  const urlInput = containerEl.querySelector('.inline-def-url');
  const saveBtn = containerEl.querySelector('.btn-save-inline-def');

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = box.classList.toggle('hidden');
    toggleBtn.textContent = isHidden ? '+' : '−';
    if (!isHidden) codeInput.focus();
  });

  if (urlInput && codeInput) {
    urlInput.addEventListener('input', () => {
      const ticket = extractJiraTicketFromUrl(urlInput.value.trim());
      if (ticket) {
        const curCode = codeInput.value.trim();
        if (!curCode || curCode.startsWith('[🎫') || !curCode.includes('[')) {
          codeInput.value = `[🎫${ticket}]`;
        }
      }
    });
  }

  const createAndLinkDef = async (silentIfEmpty = false) => {
    let code = (codeInput.value || '').trim();
    const url = (urlInput.value || '').trim();
    if (!code && !url) {
      if (!silentIfEmpty) codeInput.focus();
      return null;
    }
    if (!code && url) {
      const ticketFromUrl = extractJiraTicketFromUrl(url);
      if (ticketFromUrl) code = `[🎫${ticketFromUrl}]`;
    }
    if (!code) {
      if (!silentIfEmpty) showToast('Indica el código o ticket de la definición', 'error');
      return null;
    }
    if (!code.startsWith('[') || !code.endsWith(']')) {
      const ticketInCode = extractJiraTicketFromUrl(code);
      if (ticketInCode) {
        code = `[🎫${ticketInCode}]`;
      } else {
        const cleanTicket = code.replace(/[\[\]🎫]/g, '').trim();
        code = /^[A-Za-z][A-Za-z0-9_]*-\d+$/i.test(cleanTicket)
          ? `[🎫${cleanTicket.toUpperCase()}]`
          : `[${code.replace(/^\[|\]$/g, '').trim()}]`;
      }
    }

    setButtonBusy(saveBtn, true);
    try {
      const res = await fetch('/api/definitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vault: state.currentVault,
          id: code,
          code,
          url,
          year: state.activeYear,
          week: state.activeWeekNumber
        })
      });
      if (!res.ok) throw new Error('No se pudo crear la definición');
      const data = await res.json();
      const createdId = (data.definition && data.definition.id) || code;
      if (state.hubData && Array.isArray(state.hubData.definitions)) {
        if (!state.hubData.definitions.some((d) => d.id === createdId)) {
          state.hubData.definitions.push({ id: createdId, url: (data.definition && data.definition.url) || url, title: createdId });
        }
      }
      if (titleInput && !titleInput.value.includes(createdId)) {
        const cur = titleInput.value.trim();
        titleInput.value = cur ? `${cur} ${createdId}` : createdId;
      }
      codeInput.value = '';
      urlInput.value = '';
      box.classList.add('hidden');
      toggleBtn.textContent = '+';
      if (!silentIfEmpty) showToast(`Definición ${createdId} creada y vinculada`, 'success');
      return createdId;
    } catch (err) {
      console.error('Error creando definición inline:', err);
      showToast('Error al crear la definición', 'error');
      return null;
    } finally {
      setButtonBusy(saveBtn, false);
    }
  };

  saveBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    createAndLinkDef(false);
  });

  [codeInput, urlInput].forEach((inp) => {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        createAndLinkDef(false);
      }
    });
  });

  return {
    ensurePendingDefinition: () => createAndLinkDef(true)
  };
}

/**
 * Muestra u oculta un spinner discreto dentro de un botón de envío / acción rápida
 * mientras una operación asíncrona está en curso, y opcionalmente bloquea un input asociado.
 */
function setButtonBusy(btn, busy, options = {}) {
  const opts = typeof options === 'string' ? { label: options } : (options || {});
  const inputEl = opts.inputEl || null;

  if (inputEl) {
    inputEl.disabled = Boolean(busy);
    if (inputEl.classList) inputEl.classList.toggle('is-busy-input', Boolean(busy));
  }
  if (!btn) return;

  const esc = typeof escapeHtml === 'function'
    ? escapeHtml
    : (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  if (busy) {
    if (btn.dataset && btn.dataset.origHtml === undefined) {
      btn.dataset.origHtml = btn.innerHTML;
    }
    btn.disabled = true;
    if (btn.classList) btn.classList.add('is-busy');
    if (typeof btn.setAttribute === 'function') btn.setAttribute('aria-busy', 'true');
    const spinner = '<span class="brackets-inline-spinner" aria-hidden="true"></span>';
    if (opts.label === '') {
      btn.innerHTML = spinner;
    } else if (typeof opts.label === 'string') {
      btn.innerHTML = `${spinner}<span>${esc(opts.label)}</span>`;
    } else {
      const txt = (btn.textContent || '').trim();
      btn.innerHTML = txt.length <= 2 ? spinner : `${spinner}<span>${esc(txt)}</span>`;
    }
  } else {
    btn.disabled = false;
    if (btn.classList) btn.classList.remove('is-busy');
    if (typeof btn.removeAttribute === 'function') btn.removeAttribute('aria-busy');
    if (btn.dataset && btn.dataset.origHtml !== undefined) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  }
}
