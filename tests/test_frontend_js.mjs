/**
 * Brackets Web Hub — Unit Tests for Pure Frontend JS Helpers & Markdown Codec
 * ===========================================================================
 * Uses Node.js built-in test runner (node:test + node:assert/strict) with zero
 * external npm dependencies.
 *
 * Run:
 *   node --test tests/test_frontend_js.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const TASK_UTILS_JS_PATH = path.join(ROOT_DIR, 'web', 'static', 'js', 'task_utils.js');
const GITHUB_ADAPTER_JS_PATH = path.join(ROOT_DIR, 'web', 'static', 'github_adapter.js');

const taskUtilsSource = fs.readFileSync(TASK_UTILS_JS_PATH, 'utf8');
const githubAdapterSource = fs.readFileSync(GITHUB_ADAPTER_JS_PATH, 'utf8');

/**
 * Extracts a named function declaration block from JS source code by matching
 * its opening indentation and corresponding closing brace at the same indentation.
 */
function extractFunctionSource(source, fnName) {
  const lines = source.split(/\r?\n/);
  const startRe = new RegExp(`^(\\s*)function\\s+${fnName}\\s*\\(`);
  let startIdx = -1;
  let indent = '';

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(startRe);
    if (match) {
      startIdx = i;
      indent = match[1];
      break;
    }
  }

  assert.notEqual(startIdx, -1, `Function "${fnName}" not found in source`);

  const closeLine = `${indent}}`;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (lines[i] === closeLine) {
      return lines.slice(startIdx, i + 1).join('\n');
    }
  }

  throw new Error(`Could not find closing brace for function "${fnName}"`);
}

function loadTaskUtilsHelpers() {
  const script = `(function () {\n'use strict';\n${taskUtilsSource}\nreturn {\n  escapeHtml,\n  isTicketFormat,\n  normalizeSearchStr,\n  extractJiraTicketFromUrl,\n  parseDefinitionDisplay,\n  EDIT_ICON_SVG,\n  combineDescriptionAndSubtasks,\n  parseTaskDescriptionLines,\n  isProjectSelectable,\n  createSubtasksEditor,\n  createInlineDefCreator\n};\n})()`;
  return vm.runInThisContext(script, { filename: 'web/static/js/task_utils.js' });
}

function loadGitHubAdapter() {
  const storageMap = new Map();
  const mockLocalStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear()
  };

  const sandboxWindow = {
    fetch: async () => {
      throw new Error('Unexpected network call in unit test');
    },
    location: { origin: 'http://localhost:8765' },
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    atob: (b64) => Buffer.from(b64, 'base64').toString('binary'),
    localStorage: mockLocalStorage,
    setTimeout,
    clearTimeout,
    TextEncoder,
    TextDecoder,
    URL,
    Response,
    console
  };

  const context = vm.createContext({
    window: sandboxWindow,
    globalThis: sandboxWindow,
    localStorage: mockLocalStorage,
    TextEncoder,
    TextDecoder,
    URL,
    Response,
    console,
    setTimeout,
    clearTimeout
  });

  vm.runInContext(githubAdapterSource, context, { filename: 'github_adapter.js' });

  const parseRecurringSrc = extractFunctionSource(githubAdapterSource, 'parseRecurringTasksYaml');
  const { parseRecurringTasksYaml } = vm.runInThisContext(
    `(function () {\n'use strict';\n${parseRecurringSrc}\nreturn { parseRecurringTasksYaml };\n})()`,
    { filename: 'github_adapter.js (parseRecurringTasksYaml)' }
  );

  return {
    BracketsGitHub: sandboxWindow.BracketsGitHub,
    BitacoraMarkdownCodec: sandboxWindow.BracketsGitHub.MarkdownCodec,
    parseRecurringTasksYaml
  };
}

const {
  parseDefinitionDisplay,
  parseTaskDescriptionLines,
  combineDescriptionAndSubtasks,
  isProjectSelectable
} = loadTaskUtilsHelpers();

const { BitacoraMarkdownCodec, parseRecurringTasksYaml } = loadGitHubAdapter();

// =============================================================================
// 1. parseDefinitionDisplay
// =============================================================================
test('parseDefinitionDisplay: emoji-prefixed presentation definition without replacement char', () => {
  const parsed = parseDefinitionDisplay({
    id: '[📺Presentación StandUp 24/11/26]',
    title: '[📺Presentación StandUp 24/11/26]'
  });

  assert.equal(parsed.icon, '📺');
  assert.equal(parsed.badgeType, 'link');
  assert.equal(parsed.code, 'Presentación StandUp 24/11/26');
  assert.equal(parsed.showTitle, false);
  assert.equal(parsed.icon.includes('\uFFFD'), false);
  assert.equal(parsed.code.includes('\uFFFD'), false);
  assert.equal(parsed.title.includes('\uFFFD'), false);
});

test('parseDefinitionDisplay: emoji-prefixed definition with empty title keeps showTitle false', () => {
  const parsed = parseDefinitionDisplay({
    id: '[📺Presentación StandUp 24/11/26]',
    title: ''
  });

  assert.equal(parsed.icon, '📺');
  assert.equal(parsed.code, 'Presentación StandUp 24/11/26');
  assert.equal(parsed.showTitle, false);
});

test('parseDefinitionDisplay: Jira ticket with ticket emoji', () => {
  const parsed = parseDefinitionDisplay({
    id: '[🎫EXP-128756]',
    title: ''
  });

  assert.equal(parsed.icon, '🎫');
  assert.equal(parsed.badgeType, 'jira');
  assert.equal(parsed.code, 'EXP-128756');
  assert.equal(parsed.showTitle, false);
});

test('parseDefinitionDisplay: Jira ticket with custom distinct title shows title', () => {
  const parsed = parseDefinitionDisplay({
    id: '[🎫EXP-128756]',
    title: 'Migración módulo pagos'
  });

  assert.equal(parsed.icon, '🎫');
  assert.equal(parsed.badgeType, 'jira');
  assert.equal(parsed.code, 'EXP-128756');
  assert.equal(parsed.showTitle, true);
  assert.equal(parsed.title, 'Migración módulo pagos');
});

test('parseDefinitionDisplay: dashboard, AI, bare ticket code, and generic link', () => {
  const dash = parseDefinitionDisplay({ id: '[📊GrafanaProd]' });
  assert.equal(dash.icon, '📊');
  assert.equal(dash.badgeType, 'dashboard');
  assert.equal(dash.code, 'GrafanaProd');

  const ai = parseDefinitionDisplay({ id: '[🤖AssistantPrompt]' });
  assert.equal(ai.icon, '🤖');
  assert.equal(ai.badgeType, 'ai');
  assert.equal(ai.code, 'AssistantPrompt');

  const bareJira = parseDefinitionDisplay({ id: '[PROJ-42]' });
  assert.equal(bareJira.icon, '🎫');
  assert.equal(bareJira.badgeType, 'jira');
  assert.equal(bareJira.code, 'PROJ-42');

  const plain = parseDefinitionDisplay({ id: '[DocsInternos]', title: 'Manual de arquitectura' });
  assert.equal(plain.icon, '🔗');
  assert.equal(plain.badgeType, 'link');
  assert.equal(plain.code, 'DocsInternos');
  assert.equal(plain.showTitle, true);
});

// =============================================================================
// 2. parseTaskDescriptionLines & combineDescriptionAndSubtasks
// =============================================================================
test('parseTaskDescriptionLines: parses plain lines and pending/done subtasks', () => {
  const input = 'Contexto general\n[ ] Revisar logs\n[x] Ejecutar pruebas\n[X] Desplegar en staging\nNota final';
  const parsed = parseTaskDescriptionLines(input);

  assert.deepEqual(parsed, [
    { isSubtask: false, text: 'Contexto general', lineIndex: 0 },
    { isSubtask: true, done: false, text: 'Revisar logs', lineIndex: 1 },
    { isSubtask: true, done: true, text: 'Ejecutar pruebas', lineIndex: 2 },
    { isSubtask: true, done: true, text: 'Desplegar en staging', lineIndex: 3 },
    { isSubtask: false, text: 'Nota final', lineIndex: 4 }
  ]);
});

test('parseTaskDescriptionLines & combineDescriptionAndSubtasks: empty and null edge cases', () => {
  assert.deepEqual(parseTaskDescriptionLines(null), []);
  assert.deepEqual(parseTaskDescriptionLines(''), []);
  assert.deepEqual(parseTaskDescriptionLines('   \n\n  '), []);

  assert.equal(combineDescriptionAndSubtasks('', []), null);
  assert.equal(combineDescriptionAndSubtasks('   \n  ', ['   ']), null);
  assert.equal(combineDescriptionAndSubtasks(null, null), null);
});

test('parseTaskDescriptionLines & combineDescriptionAndSubtasks: full roundtrip', () => {
  const plainDesc = 'Línea 1 de contexto\n\nLínea 2 con detalle   ';
  const subtaskLines = ['[ ] Paso 1', '[x] Paso 2', '   '];

  const combined = combineDescriptionAndSubtasks(plainDesc, subtaskLines);
  assert.equal(
    combined,
    'Línea 1 de contexto\nLínea 2 con detalle\n[ ] Paso 1\n[x] Paso 2'
  );

  const reparsed = parseTaskDescriptionLines(combined);
  const reparsedPlain = reparsed.filter((i) => !i.isSubtask).map((i) => i.text).join('\n');
  const reparsedSubtasks = reparsed
    .filter((i) => i.isSubtask)
    .map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`);

  assert.equal(reparsedPlain, 'Línea 1 de contexto\nLínea 2 con detalle');
  assert.deepEqual(reparsedSubtasks, ['[ ] Paso 1', '[x] Paso 2']);
  assert.equal(combineDescriptionAndSubtasks(reparsedPlain, reparsedSubtasks), combined);
});

// =============================================================================
// 3. isProjectSelectable
// =============================================================================
test('isProjectSelectable: active, inactive/resolved, selected override, and POR_ASIGNAR', () => {
  assert.equal(isProjectSelectable({ id: 'BRACKETS', status: 'active' }), true);
  assert.equal(isProjectSelectable({ id: 'DEFAULT_ACTIVE' }), true);

  assert.equal(isProjectSelectable({ id: 'OLD_PROJ', status: 'inactive' }), false);
  assert.equal(isProjectSelectable({ id: 'DONE_PROJ', status: 'resolved' }), false);
  assert.equal(isProjectSelectable({ id: 'ARCH_PROJ', status: 'archived' }), false);

  // Inactive/resolved becomes selectable when it matches selectedProjectId
  assert.equal(isProjectSelectable({ id: 'OLD_PROJ', status: 'inactive' }, 'OLD_PROJ'), true);
  assert.equal(isProjectSelectable({ id: 'DONE_PROJ', status: 'resolved' }, 'DONE_PROJ'), true);
  assert.equal(isProjectSelectable({ id: 'DONE_PROJ', status: 'resolved' }, 'OTHER_PROJ'), false);

  // POR_ASIGNAR is never selectable, even if active or selected
  assert.equal(isProjectSelectable({ id: 'POR_ASIGNAR', status: 'active' }), false);
  assert.equal(isProjectSelectable({ id: 'POR_ASIGNAR', status: 'active' }, 'POR_ASIGNAR'), false);

  // Invalid / null projects
  assert.equal(isProjectSelectable(null), false);
  assert.equal(isProjectSelectable({}), false);
});

// =============================================================================
// 4. BitacoraMarkdownCodec (parseWeekMarkdown & renderWeekMarkdown)
// =============================================================================
test('BitacoraMarkdownCodec: parses and roundtrips tasks with #[PROJECT] and indented subtasks', () => {
  const sampleMarkdown = [
    '# 🗓️Week 48',
    '',
    '## 🎯Topics',
    '  - [BRACKETS] Estabilización Web Hub',
    '  ---',
    '',
    '## 📋Week Tasks',
    '  - [ ] Revisar arquitectura #[BRACKETS]',
    '    - [ ] Paso 1',
    '    - [x] Paso 2',
    '  - [x] Documentar release #[DOCS]',
    '  ---',
    '',
    '## 📝Notes',
    '- ### [BRACKETS] Decisiones',
    '  - Usar tests nativos de Node',
    '  ---',
    '',
    '## 🏠24',
    '  - [ ] Implementar codec #[BRACKETS]',
    '    - Nota técnica de contexto',
    '    - [ ] Subtarea A',
    '    - [x] Subtarea B',
    '  - [ ] 🐛 Corregir parseo #[BUGFIX]',
    '  - [ ] ~~Tarea cancelada #[LEGACY]~~',
    '',
    '## Definiciones',
    '<!-- Definiciones -->',
    '[🎫EXP-128756]: https://jira.example.com/browse/EXP-128756',
    ''
  ].join('\n');

  const parsed = BitacoraMarkdownCodec.parseWeekMarkdown(sampleMarkdown, 2026, 48, {
    vault_type: 'work',
    days_per_week: 5
  });

  // Week tasks: subtasks must NOT become top-level tasks
  assert.equal(parsed.week_tasks.length, 2);
  assert.equal(parsed.week_tasks[0].title, 'Revisar arquitectura');
  assert.equal(parsed.week_tasks[0].project_id, 'BRACKETS');
  assert.equal(parsed.week_tasks[0].status, 'pending');
  assert.equal(parsed.week_tasks[0].description, '[ ] Paso 1\n[x] Paso 2');

  assert.equal(parsed.week_tasks[1].title, 'Documentar release');
  assert.equal(parsed.week_tasks[1].project_id, 'DOCS');
  assert.equal(parsed.week_tasks[1].status, 'done');

  // Day tasks: indented plain note + subtasks stay attached to parent task
  assert.equal(parsed.days.length, 1);
  assert.equal(parsed.days[0].day_number, 24);
  assert.equal(parsed.days[0].location_emoji, '🏠');
  assert.equal(parsed.days[0].tasks.length, 3);

  const dayTask0 = parsed.days[0].tasks[0];
  assert.equal(dayTask0.title, 'Implementar codec');
  assert.equal(dayTask0.project_id, 'BRACKETS');
  assert.equal(dayTask0.description, 'Nota técnica de contexto\n[ ] Subtarea A\n[x] Subtarea B');

  const dayTask1 = parsed.days[0].tasks[1];
  assert.equal(dayTask1.task_type, 'bug');
  assert.equal(dayTask1.premoji, '🐛');
  assert.equal(dayTask1.title, 'Corregir parseo');
  assert.equal(dayTask1.project_id, 'BUGFIX');

  const dayTask2 = parsed.days[0].tasks[2];
  assert.equal(dayTask2.status, 'cancelled');
  assert.equal(dayTask2.title, 'Tarea cancelada');
  assert.equal(dayTask2.project_id, 'LEGACY');

  // Render back to Markdown and re-parse to verify clean idempotent roundtrip
  const rendered = BitacoraMarkdownCodec.renderWeekMarkdown(parsed);
  assert.match(rendered, /  - \[ \] Revisar arquitectura #\[BRACKETS\]\n    - \[ \] Paso 1\n    - \[x\] Paso 2/);
  assert.match(rendered, /  - \[ \] Implementar codec #\[BRACKETS\]\n    - Nota técnica de contexto\n    - \[ \] Subtarea A\n    - \[x\] Subtarea B/);

  const reparsed = BitacoraMarkdownCodec.parseWeekMarkdown(rendered, 2026, 48, {
    vault_type: 'work',
    days_per_week: 5
  });

  assert.equal(reparsed.week_tasks.length, 2);
  assert.equal(reparsed.week_tasks[0].title, 'Revisar arquitectura');
  assert.equal(reparsed.week_tasks[0].project_id, 'BRACKETS');
  assert.equal(reparsed.week_tasks[0].description, '[ ] Paso 1\n[x] Paso 2');

  assert.equal(reparsed.days[0].tasks.length, 3);
  assert.equal(reparsed.days[0].tasks[0].title, 'Implementar codec');
  assert.equal(reparsed.days[0].tasks[0].project_id, 'BRACKETS');
  assert.equal(
    reparsed.days[0].tasks[0].description,
    'Nota técnica de contexto\n[ ] Subtarea A\n[x] Subtarea B'
  );
  assert.equal(reparsed.days[0].tasks[1].task_type, 'bug');
  assert.equal(reparsed.days[0].tasks[2].status, 'cancelled');
  assert.equal(reparsed.definitions.length, 1);
  assert.equal(reparsed.definitions[0].id, '[🎫EXP-128756]');
});

// =============================================================================
// 5. parseRecurringTasksYaml
// =============================================================================
test('parseRecurringTasksYaml: parses inline and block-list YAML recurring tasks', () => {
  const yamlText = `
# Tareas recurrentes del vault
recurring_tasks:
- id: REC-0001
  title: "Daily StandUp"
  recurrence_type: weekly_days
  days_of_week: [0, 1, 2, 3, 4]
  interval_weeks: 1
  base_week: 1
  day_of_week: 0
  project_id: "CORE"
  active: true
  task_type: meeting
- id: REC-0002
  title: "Revisión quincenal"
  recurrence_type: interval_weeks
  days_of_week:
  - 2
  - 4
  interval_weeks: 2
  base_week: 40
  day_of_week: 4
  project_id: null
  active: false
  task_type: task
`;

  const tasks = parseRecurringTasksYaml(yamlText);
  assert.equal(tasks.length, 2);

  assert.deepEqual(tasks[0], {
    id: 'REC-0001',
    title: 'Daily StandUp',
    recurrence_type: 'weekly_days',
    days_of_week: [0, 1, 2, 3, 4],
    interval_weeks: 1,
    base_week: 1,
    day_of_week: 0,
    project_id: 'CORE',
    active: true,
    task_type: 'meeting'
  });

  assert.deepEqual(tasks[1], {
    id: 'REC-0002',
    title: 'Revisión quincenal',
    recurrence_type: 'interval_weeks',
    days_of_week: [2, 4],
    interval_weeks: 2,
    base_week: 40,
    day_of_week: 4,
    project_id: null,
    active: false,
    task_type: 'task'
  });
});

test('parseRecurringTasksYaml: handles empty or comment-only input', () => {
  assert.deepEqual(parseRecurringTasksYaml(''), []);
  assert.deepEqual(parseRecurringTasksYaml(null), []);
  assert.deepEqual(parseRecurringTasksYaml('# only comment\nrecurring_tasks: []\n'), []);
});

// =============================================================================
// 6. createSubtasksEditor autocomplete attachment (@mentions & [defs])
// =============================================================================
test('createSubtasksEditor: attaches autocomplete to initial and dynamically added subtask inputs', () => {
  const attachedInputs = [];
  const makeEl = (tagName = 'div') => {
    const el = {
      tagName,
      className: '',
      value: '',
      checked: false,
      children: [],
      listeners: {},
      focused: false,
      innerHTML: '',
      addEventListener(type, fn) {
        this.listeners[type] = fn;
      },
      focus() {
        this.focused = true;
      },
      remove() {},
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      querySelector(sel) {
        if (sel === '.subtasks-editor-rows') {
          if (!this._rowsEl) this._rowsEl = makeEl('div');
          return this._rowsEl;
        }
        if (sel === '.btn-add-subtask-plus') {
          if (!this._btnAdd) this._btnAdd = makeEl('button');
          return this._btnAdd;
        }
        if (sel === '.subtask-editor-input') {
          if (!this._inputEl) this._inputEl = makeEl('input');
          return this._inputEl;
        }
        if (sel === '.btn-remove-subtask') {
          if (!this._btnRem) this._btnRem = makeEl('button');
          return this._btnRem;
        }
        return null;
      },
      querySelectorAll(sel) {
        if (sel === '.subtask-editor-row' && this._rowsEl) {
          return this._rowsEl.children;
        }
        return [];
      }
    };
    return el;
  };

  const sandbox = {
    document: { createElement: (t) => makeEl(t) },
    escapeHtml: (s) => String(s ?? ''),
    attachDefinitionAutocomplete: (inp) => attachedInputs.push(inp)
  };
  const fnSource = extractFunctionSource(taskUtilsSource, 'createSubtasksEditor');
  vm.runInNewContext(`${fnSource}\nthis.createSubtasksEditor = createSubtasksEditor;`, sandbox);

  const container = makeEl('div');
  sandbox.createSubtasksEditor(container, [{ text: 'Paso inicial', done: false }]);
  assert.equal(attachedInputs.length, 1);

  const btnAdd = container.querySelector('.btn-add-subtask-plus');
  btnAdd.listeners.click({ stopPropagation() {} });
  assert.equal(attachedInputs.length, 2);
});

test('setButtonBusy: swaps icon/label with inline spinner, locks input, and restores cleanly', () => {
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      toggle: (c, force) => (force ? set.add(c) : set.delete(c)),
      contains: (c) => set.has(c)
    };
  };
  const makeBtn = (text) => ({
    innerHTML: text,
    textContent: text,
    disabled: false,
    dataset: {},
    attrs: {},
    classList: makeClassList(),
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; }
  });
  const inputEl = { disabled: false, classList: makeClassList() };

  const sandbox = {};
  const fnSource = extractFunctionSource(taskUtilsSource, 'setButtonBusy');
  vm.runInNewContext(`${fnSource}\nthis.setButtonBusy = setButtonBusy;`, sandbox);

  // 1. Short "+" button replaces content with spinner only and locks input
  const plusBtn = makeBtn('+');
  sandbox.setButtonBusy(plusBtn, true, { inputEl });
  assert.equal(plusBtn.disabled, true);
  assert.equal(inputEl.disabled, true);
  assert.equal(plusBtn.classList.contains('is-busy'), true);
  assert.equal(inputEl.classList.contains('is-busy-input'), true);
  assert.equal(plusBtn.attrs['aria-busy'], 'true');
  assert.ok(plusBtn.innerHTML.includes('brackets-inline-spinner'));
  assert.ok(!plusBtn.innerHTML.includes('+'));

  sandbox.setButtonBusy(plusBtn, false, { inputEl });
  assert.equal(plusBtn.disabled, false);
  assert.equal(inputEl.disabled, false);
  assert.equal(plusBtn.classList.contains('is-busy'), false);
  assert.equal(plusBtn.innerHTML, '+');
  assert.equal(plusBtn.attrs['aria-busy'], undefined);

  // 2. Labeled button keeps its label alongside the spinner and restores original HTML
  const saveBtn = makeBtn('Guardar ✓');
  sandbox.setButtonBusy(saveBtn, true);
  assert.equal(saveBtn.disabled, true);
  assert.ok(saveBtn.innerHTML.includes('brackets-inline-spinner'));
  assert.ok(saveBtn.innerHTML.includes('Guardar ✓'));

  sandbox.setButtonBusy(saveBtn, false);
  assert.equal(saveBtn.disabled, false);
  assert.equal(saveBtn.innerHTML, 'Guardar ✓');
});
