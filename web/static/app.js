/**
 * Brackets Web Hub — Frontend Vanilla JavaScript
 * Cero frameworks, cero dependencias, carga ultra rápida.
 */

// Estado de la aplicación
const state = {
  currentVault: null,
  activeYear: null,
  activeWeekNumber: null,
  activeDayNumber: null,
  hubData: null,
  captureMode: 'today_task', // 'today_task' | 'week_task' | 'note' | 'definition'
  createStatus: 'pending',   // 'pending' | 'done'
  deferredPrompt: null
};

// Elementos del DOM
const el = {
  vaultSelect: document.getElementById('vaultSelect'),
  btnHamburger: document.getElementById('btnHamburger'),
  hamburgerDrawer: document.getElementById('hamburgerDrawer'),
  hamburgerBackdrop: document.getElementById('hamburgerBackdrop'),
  btnCloseHamburger: document.getElementById('btnCloseHamburger'),
  hamburgerMenuContent: document.getElementById('hamburgerMenuContent'),
  btnPrevWeek: document.getElementById('btnPrevWeek'),
  btnNextWeek: document.getElementById('btnNextWeek'),
  weekBadge: document.getElementById('weekBadge'),
  weightBadge: document.getElementById('weightBadge'),
  btnQuickWeight: document.getElementById('btnQuickWeight'),
  btnQuickExtraDay: document.getElementById('btnQuickExtraDay'),
  btnQuickNewWeek: document.getElementById('btnQuickNewWeek'),
  daysStrip: document.getElementById('daysStrip'),
  activeDayTitle: document.getElementById('activeDayTitle'),
  locGroup: document.getElementById('locGroup'),
  todayTasksList: document.getElementById('todayTasksList'),
  weekTasksList: document.getElementById('weekTasksList'),
  todayCountBadge: document.getElementById('todayCountBadge'),
  weekCountBadge: document.getElementById('weekCountBadge'),
  topicsCountBadge: document.getElementById('topicsCountBadge'),
  notesCountBadge: document.getElementById('notesCountBadge'),
  defsCountBadge: document.getElementById('defsCountBadge'),
  topicsContainer: document.getElementById('topicsContainer'),
  notesContainer: document.getElementById('notesContainer'),
  definitionsContainer: document.getElementById('definitionsContainer'),

    // Inline Section Creation
  inputTodayTitle: document.getElementById('inputTodayTitle'),
  btnToggleTodayStatus: document.getElementById('btnToggleTodayStatus'),
  btnToggleTodayDesc: document.getElementById('btnToggleTodayDesc'),
  btnSubmitTodayTask: document.getElementById('btnSubmitTodayTask'),
  descBoxTodayTask: document.getElementById('descBoxTodayTask'),
  descTodayText: document.getElementById('descTodayText'),

  inputTopicTitle: document.getElementById('inputTopicTitle'),
  btnSubmitTopic: document.getElementById('btnSubmitTopic'),

  inputWeekTitle: document.getElementById('inputWeekTitle'),
  btnToggleWeekStatus: document.getElementById('btnToggleWeekStatus'),
  btnToggleWeekDesc: document.getElementById('btnToggleWeekDesc'),
  btnSubmitWeekTask: document.getElementById('btnSubmitWeekTask'),
  descBoxWeekTask: document.getElementById('descBoxWeekTask'),
  descWeekText: document.getElementById('descWeekText'),

  inputNoteTitle: document.getElementById('inputNoteTitle'),
  btnToggleNoteDesc: document.getElementById('btnToggleNoteDesc'),
  btnSubmitNote: document.getElementById('btnSubmitNote'),
  descBoxNote: document.getElementById('descBoxNote'),
  descNoteText: document.getElementById('descNoteText'),

  inputDefCode: document.getElementById('inputDefCode'),
  inputDefUrl: document.getElementById('inputDefUrl'),
  btnSubmitDef: document.getElementById('btnSubmitDef'),

  btnSoundToggle: document.getElementById('btnSoundToggle'),
  btnVisualSettings: document.getElementById('btnVisualSettings'),
  btnSync: document.getElementById('btnSync'),
  btnPwaInstall: document.getElementById('btnPwaInstall'),

  toastContainer: document.getElementById('toastContainer'),
  appModalOverlay: document.getElementById('appModalOverlay'),
  modalTitle: document.getElementById('modalTitle'),
  modalBody: document.getElementById('modalBody'),
  btnCloseModal: document.getElementById('btnCloseModal'),

  pomodoroBackdrop: document.getElementById('pomodoroBackdrop'),
  pomodoroWidget: document.getElementById('pomodoroFloatingWidget'),
  pomoDragHandle: document.getElementById('pomoDragHandle'),
  btnPomoBlurToggle: document.getElementById('btnPomoBlurToggle'),
  btnPomoMinimize: document.getElementById('btnPomoMinimize'),
  btnPomoClose: document.getElementById('btnPomoClose'),
  pomoTimeDisplay: document.getElementById('pomoTimeDisplay'),
  pomoTaskSelect: document.getElementById('pomoTaskSelect'),
  btnPomoStartPause: document.getElementById('btnPomoStartPause'),
  btnPomoReset: document.getElementById('btnPomoReset'),

  fabContainer: document.getElementById('fabContainer'),
  fabMenu: document.getElementById('fabMenu'),
  fabBackdrop: document.getElementById('fabBackdrop'),
  btnFabMain: document.getElementById('btnFabMain')
};

// ---------------------------------------------------------------------------
// Inicialización y Registro de PWA
// ---------------------------------------------------------------------------
// Cerrar popover de ubicación y menús desplegables al pulsar fuera o Esc
document.addEventListener('click', (e) => {
  if (
    !e.target.closest('#locationPopover') &&
    !e.target.closest('.day-loc-btn') &&
    !e.target.closest('#dayNotePopover') &&
    !e.target.closest('.day-note-indicator')
  ) {
    closeLocationPopover();
  }
  // No cerrar si el clic ocurre dentro del drawer, en el botón hamburguesa o en elementos de menú
  if (
    !e.target.closest('#hamburgerDrawer') &&
    !e.target.closest('#btnHamburger') &&
    !e.target.closest('.btn-hamburger') &&
    !e.target.closest('.menu-group')
  ) {
    closeAllTopMenuDropdowns();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeLocationPopover();
    closeAllTopMenuDropdowns();
    closeFabMenu();
    closeModal();
  }
});

let _lastWindowWidth = window.innerWidth;
window.addEventListener('resize', () => {
  const widthChanged = window.innerWidth !== _lastWindowWidth;
  _lastWindowWidth = window.innerWidth;
  const pop = document.getElementById('locationPopover');
  if (pop && pop.contains(document.activeElement)) return;
  if (widthChanged) closeLocationPopover();
});

// Evitar que al pulsar un botón de guardar se pierda el foco del input antes del click
// (en móvil/tablet cerrar el teclado virtual en mousedown desplaza el layout o dispara resize antes del click)
document.addEventListener('mousedown', (e) => {
  const saveBtn = e.target.closest('.btn-edit-save, .btn-save-loc-note, .btn-popover-loc, .btn-inline-add');
  if (saveBtn && document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    e.preventDefault();
  }
});

const APP_PWA_VERSION = 'v2.2.0';

document.addEventListener('DOMContentLoaded', async () => {
  const verBadge = document.getElementById('appVersionBadge');
  if (verBadge) verBadge.textContent = APP_PWA_VERSION;
  applyVisualSettings(loadVisualSettings());
  setupPwaInstall();
  setupEventListeners();
  setupFabMenu();
  setupPomodoroWidget();
  updateSoundToggleButton();
  setupCollapsibleSections();
  setupSectionReordering();
  renderHamburgerMenu([]);
  await loadVaults();
  await loadHub();
});

const VISUAL_SETTINGS_KEY = 'brackets_visual_settings_v1';
const DEFAULT_VISUAL_SETTINGS = {
  sectionGap: 12,
  itemGap: 4,
  itemPadY: 3,
  sectionTitleSize: 17,
  sectionTitlePadY: 4,
  itemTitleSize: 14,
  tintIntensity: 7,
  sectionColors: {
    'today-tasks': '#3b82f6',
    'week-topics': '#8b5cf6',
    'week-tasks': '#14b8a6',
    'week-notes': '#f59e0b',
    'week-definitions': '#10b981'
  }
};

function hexToRgba(hex, alpha) {
  const clean = String(hex || '#3b82f6').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(59, 130, 246, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function loadVisualSettings() {
  try {
    const raw = localStorage.getItem(VISUAL_SETTINGS_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_VISUAL_SETTINGS));
    const parsed = JSON.parse(raw);
    return {
      sectionGap: Number.isFinite(parsed.sectionGap) ? parsed.sectionGap : DEFAULT_VISUAL_SETTINGS.sectionGap,
      itemGap: Number.isFinite(parsed.itemGap) ? parsed.itemGap : DEFAULT_VISUAL_SETTINGS.itemGap,
      itemPadY: Number.isFinite(parsed.itemPadY) ? parsed.itemPadY : DEFAULT_VISUAL_SETTINGS.itemPadY,
      sectionTitleSize: Number.isFinite(parsed.sectionTitleSize) ? parsed.sectionTitleSize : DEFAULT_VISUAL_SETTINGS.sectionTitleSize,
      sectionTitlePadY: Number.isFinite(parsed.sectionTitlePadY) ? parsed.sectionTitlePadY : DEFAULT_VISUAL_SETTINGS.sectionTitlePadY,
      itemTitleSize: Number.isFinite(parsed.itemTitleSize) ? parsed.itemTitleSize : DEFAULT_VISUAL_SETTINGS.itemTitleSize,
      tintIntensity: Number.isFinite(parsed.tintIntensity) ? parsed.tintIntensity : DEFAULT_VISUAL_SETTINGS.tintIntensity,
      sectionColors: Object.assign({}, DEFAULT_VISUAL_SETTINGS.sectionColors, parsed.sectionColors || {})
    };
  } catch (err) {
    return JSON.parse(JSON.stringify(DEFAULT_VISUAL_SETTINGS));
  }
}

function saveVisualSettings(settings) {
  try {
    localStorage.setItem(VISUAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('No se pudieron guardar los ajustes visuales:', err);
  }
}

function applyVisualSettings(settings) {
  const root = document.documentElement.style;
  root.setProperty('--section-gap', `${settings.sectionGap}px`);
  root.setProperty('--item-gap', `${settings.itemGap}px`);
  root.setProperty('--item-pad-y', `${settings.itemPadY}px`);
  root.setProperty('--section-title-size', `${settings.sectionTitleSize}px`);
  root.setProperty('--section-title-pad-y', `${settings.sectionTitlePadY}px`);
  root.setProperty('--item-title-size', `${settings.itemTitleSize}px`);

  const topAlpha = Math.max(0, Math.min(0.35, settings.tintIntensity / 100));
  const botAlpha = +(topAlpha * 0.28).toFixed(3);
  const borderAlpha = Math.min(0.45, +(0.11 + topAlpha * 1.15).toFixed(3));

  Object.entries(settings.sectionColors || {}).forEach(([secId, hex]) => {
    if (topAlpha <= 0) {
      root.setProperty(`--sec-${secId}-bg`, 'var(--bg-surface)');
      root.setProperty(`--sec-${secId}-border`, 'rgba(147, 197, 253, 0.14)');
    } else {
      root.setProperty(
        `--sec-${secId}-bg`,
        `linear-gradient(180deg, ${hexToRgba(hex, topAlpha.toFixed(3))} 0%, ${hexToRgba(hex, botAlpha)} 100%), var(--bg-surface)`
      );
      root.setProperty(`--sec-${secId}-border`, hexToRgba(hex, borderAlpha));
    }
  });
}

function openVisualSettingsModal() {
  let current = loadVisualSettings();
  const sectionLabels = [
    { id: 'today-tasks', label: 'Tareas de Hoy', desc: 'Panel principal de tareas del día activo', icon: '📋' },
    { id: 'week-topics', label: 'Topics de la Semana', desc: 'Frentes y objetivos semanales por proyecto', icon: '🎯' },
    { id: 'week-tasks', label: 'Tareas de la Semana', desc: 'Pendientes semanales sin día fijo asignado', icon: '⏳' },
    { id: 'week-notes', label: 'Notas de la Semana', desc: 'Apuntes y acuerdos registrados en la semana', icon: '📝' },
    { id: 'week-definitions', label: 'Definiciones y Enlaces', desc: 'Tickets Jira y referencias rápidas', icon: '🎫' }
  ];

  const colorsHtml = sectionLabels.map((s) => {
    const hex = current.sectionColors[s.id] || '#3b82f6';
    return `
      <div class="vs-setting-row">
        <div class="vs-setting-info">
          <div class="vs-setting-name">${s.icon} ${s.label}</div>
          <div class="vs-setting-desc">${s.desc}</div>
        </div>
        <label class="vs-color-pill" title="Elegir color">
          <span class="vs-color-hex" data-sec-hex="${s.id}">${escapeHtml(hex)}</span>
          <input type="color" class="vs-color-input" data-sec-color="${s.id}" value="${escapeHtml(hex)}">
        </label>
      </div>
    `;
  }).join('');

  const soundOn = isSoundEnabled();

  openModal('⚙️ Ajustes de Brackets', `
    <div class="vs-shell">
      <aside class="vs-sidebar" role="tablist" aria-label="Categorías de ajustes">
        <button type="button" class="vs-nav-item active" data-vs-tab="spacing" role="tab" aria-selected="true">
          <span class="vs-nav-icon">📐</span>
          <span>Espaciado</span>
        </button>
        <button type="button" class="vs-nav-item" data-vs-tab="colors" role="tab" aria-selected="false">
          <span class="vs-nav-icon">🎨</span>
          <span>Colores</span>
        </button>
        <button type="button" class="vs-nav-item" data-vs-tab="general" role="tab" aria-selected="false">
          <span class="vs-nav-icon">🔊</span>
          <span>General</span>
        </button>
      </aside>

      <div class="vs-content">
        <div class="vs-tab-pane active" data-vs-pane="spacing">
          <div class="vs-pane-header">
            <div class="vs-pane-title">Densidad y Espaciado</div>
            <div class="vs-pane-sub">Ajusta los márgenes en tiempo real sobre el Hub</div>
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Separación entre secciones</div>
                <div class="vs-setting-desc">Espacio vertical entre los paneles principales</div>
              </div>
              <span id="vsValSectionGap" class="vs-value-pill">${current.sectionGap}px</span>
            </div>
            <input id="vsSectionGap" class="vs-range" type="range" min="0" max="24" step="1" value="${current.sectionGap}">
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Separación entre elementos</div>
                <div class="vs-setting-desc">Distancia entre tarjetas dentro de cada sección</div>
              </div>
              <span id="vsValItemGap" class="vs-value-pill">${current.itemGap}px</span>
            </div>
            <input id="vsItemGap" class="vs-range" type="range" min="0" max="12" step="1" value="${current.itemGap}">
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Padding vertical en tarjetas</div>
                <div class="vs-setting-desc">Relleno interior arriba y abajo de cada elemento</div>
              </div>
              <span id="vsValItemPadY" class="vs-value-pill">${current.itemPadY}px</span>
            </div>
            <input id="vsItemPadY" class="vs-range" type="range" min="1" max="12" step="1" value="${current.itemPadY}">
          </div>
        </div>

        <div class="vs-tab-pane" data-vs-pane="colors">
          <div class="vs-pane-header">
            <div class="vs-pane-title">Colores de Secciones</div>
            <div class="vs-pane-sub">Tintes sutiles translúcidos para distinguir cada bloque</div>
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Intensidad del tinte</div>
                <div class="vs-setting-desc">Opacidad del degradado de fondo (0% = neutro)</div>
              </div>
              <span id="vsValTint" class="vs-value-pill">${current.tintIntensity}%</span>
            </div>
            <input id="vsTintIntensity" class="vs-range" type="range" min="0" max="25" step="1" value="${current.tintIntensity}">
          </div>

          <div class="vs-colors-list">
            ${colorsHtml}
          </div>
        </div>

        <div class="vs-tab-pane" data-vs-pane="general">
          <div class="vs-pane-header">
            <div class="vs-pane-title">Preferencias Generales</div>
            <div class="vs-pane-sub">Comportamiento local de la aplicación</div>
          </div>

          <div class="vs-setting-row">
            <div class="vs-setting-info">
              <div class="vs-setting-name">Efectos de sonido</div>
              <div class="vs-setting-desc">Sonido sutil al completar tareas</div>
            </div>
            <button id="vsSoundToggle" type="button" class="vs-toggle-btn ${soundOn ? 'active' : ''}">
              ${soundOn ? 'Activado' : 'Silenciado'}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="vs-footer">
      <button id="btnVsReset" class="btn-edit-cancel" type="button">↺ Restaurar valores</button>
      <button id="btnVsClose" class="btn-edit-save" type="button">Listo ✓</button>
    </div>
  `, { variant: 'floating-settings' });

  // Navegación de pestañas del sidebar
  document.querySelectorAll('.vs-nav-item').forEach((navBtn) => {
    navBtn.addEventListener('click', () => {
      const targetTab = navBtn.dataset.vsTab;
      document.querySelectorAll('.vs-nav-item').forEach((b) => {
        const isAct = b.dataset.vsTab === targetTab;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      document.querySelectorAll('.vs-tab-pane').forEach((pane) => {
        pane.classList.toggle('active', pane.dataset.vsPane === targetTab);
      });
    });
  });

  const sGap = document.getElementById('vsSectionGap');
  const iGap = document.getElementById('vsItemGap');
  const iPad = document.getElementById('vsItemPadY');
  const tint = document.getElementById('vsTintIntensity');

  const syncFromInputs = () => {
    current.sectionGap = parseInt(sGap.value, 10);
    current.itemGap = parseInt(iGap.value, 10);
    current.itemPadY = parseInt(iPad.value, 10);
    current.tintIntensity = parseInt(tint.value, 10);
    document.getElementById('vsValSectionGap').textContent = `${current.sectionGap}px`;
    document.getElementById('vsValItemGap').textContent = `${current.itemGap}px`;
    document.getElementById('vsValItemPadY').textContent = `${current.itemPadY}px`;
    document.getElementById('vsValTint').textContent = `${current.tintIntensity}%`;
    applyVisualSettings(current);
    saveVisualSettings(current);
  };

  [sGap, iGap, iPad, tint].forEach((inp) => inp.addEventListener('input', syncFromInputs));

  document.querySelectorAll('.vs-color-input').forEach((colorInput) => {
    colorInput.addEventListener('input', () => {
      const secId = colorInput.dataset.secColor;
      current.sectionColors[secId] = colorInput.value;
      const hexSpan = document.querySelector(`[data-sec-hex="${secId}"]`);
      if (hexSpan) hexSpan.textContent = colorInput.value;
      applyVisualSettings(current);
      saveVisualSettings(current);
    });
  });

  const vsSoundBtn = document.getElementById('vsSoundToggle');
  if (vsSoundBtn) {
    vsSoundBtn.addEventListener('click', () => {
      const nextState = !isSoundEnabled();
      setSoundEnabled(nextState);
      updateSoundToggleButton();
      vsSoundBtn.classList.toggle('active', nextState);
      vsSoundBtn.textContent = nextState ? 'Activado' : 'Silenciado';
      if (nextState) playTaskDoneSound();
    });
  }

  document.getElementById('btnVsReset').addEventListener('click', () => {
    current = JSON.parse(JSON.stringify(DEFAULT_VISUAL_SETTINGS));
    sGap.value = current.sectionGap;
    iGap.value = current.itemGap;
    iPad.value = current.itemPadY;
    tint.value = current.tintIntensity;
    document.querySelectorAll('.vs-color-input').forEach((ci) => {
      const val = current.sectionColors[ci.dataset.secColor] || '#3b82f6';
      ci.value = val;
      const hexSpan = document.querySelector(`[data-sec-hex="${ci.dataset.secColor}"]`);
      if (hexSpan) hexSpan.textContent = val;
    });
    syncFromInputs();
    showToast('Ajustes visuales restaurados', 'info');
  });

  document.getElementById('btnVsClose').addEventListener('click', closeModal);
}

function setupCollapsibleSections() {
  const sections = document.querySelectorAll('.collapsible-section');
  sections.forEach((sec) => {
    const sectionId = sec.dataset.section;
    const btn = sec.querySelector('.section-header-btn');
    if (!sectionId || !btn) return;

    // Cargar estado persistido (localStorage). Por defecto 'false' (abierto)
    const isCollapsed = localStorage.getItem(`brackets_section_collapsed_${sectionId}`) === 'true';
    if (isCollapsed) {
      sec.classList.add('collapsed');
      btn.setAttribute('aria-expanded', 'false');
    } else {
      sec.classList.remove('collapsed');
      btn.setAttribute('aria-expanded', 'true');
    }

    btn.addEventListener('click', () => {
      const currentlyCollapsed = sec.classList.toggle('collapsed');
      btn.setAttribute('aria-expanded', currentlyCollapsed ? 'false' : 'true');
      localStorage.setItem(`brackets_section_collapsed_${sectionId}`, currentlyCollapsed ? 'true' : 'false');
    });
  });
}

function saveSectionsOrder() {
  const container = document.getElementById('sectionsContainer');
  if (!container) return;
  const sections = container.querySelectorAll(':scope > .collapsible-section');
  const order = Array.from(sections).map((s) => s.dataset.section).filter(Boolean);
  localStorage.setItem('brackets_sections_order', JSON.stringify(order));
}

function restoreSectionsOrder() {
  const container = document.getElementById('sectionsContainer');
  if (!container) return;
  const saved = localStorage.getItem('brackets_sections_order');
  if (!saved) return;
  try {
    const order = JSON.parse(saved);
    if (!Array.isArray(order)) return;
    order.forEach((key) => {
      const sec = container.querySelector(`:scope > .collapsible-section[data-section="${key}"]`);
      if (sec) {
        container.appendChild(sec);
      }
    });
  } catch (err) {
    console.error('Error restaurando orden de secciones:', err);
  }
}

function setupSectionReordering() {
  restoreSectionsOrder();
  const container = document.getElementById('sectionsContainer');
  if (!container) return;

  let touchDraggedSec = null;
  let touchTargetSec = null;

  const sections = container.querySelectorAll(':scope > .collapsible-section');
  sections.forEach((sec) => {
    const handle = sec.querySelector('.section-drag-handle');
    if (handle) {
      handle.addEventListener('dragstart', (e) => {
        sec.classList.add('dragging-section');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', sec.dataset.section);
      });

      handle.addEventListener('dragend', () => {
        sec.classList.remove('dragging-section');
        container.querySelectorAll('.drag-over-section').forEach(s => s.classList.remove('drag-over-section'));
        saveSectionsOrder();
      });

      // Touch drag support on 6 dots for mobile
      handle.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        touchDraggedSec = sec;
        sec.classList.add('dragging-section');
      }, { passive: true });

      handle.addEventListener('touchmove', (e) => {
        if (!touchDraggedSec || touchDraggedSec !== sec) return;
        e.preventDefault();
        const touch = e.touches[0];
        const elem = document.elementFromPoint(touch.clientX, touch.clientY);
        const overSec = elem ? elem.closest('.collapsible-section') : null;
        container.querySelectorAll('.drag-over-section').forEach(s => s.classList.remove('drag-over-section'));
        if (overSec && overSec !== touchDraggedSec && overSec.parentNode === container) {
          overSec.classList.add('drag-over-section');
          touchTargetSec = overSec;
        } else {
          touchTargetSec = null;
        }
      }, { passive: false });

      handle.addEventListener('touchend', () => {
        if (!touchDraggedSec) return;
        touchDraggedSec.classList.remove('dragging-section');
        container.querySelectorAll('.drag-over-section').forEach(s => s.classList.remove('drag-over-section'));
        if (touchTargetSec && touchTargetSec !== touchDraggedSec) {
          const allSecs = Array.from(container.children);
          const dragIdx = allSecs.indexOf(touchDraggedSec);
          const targetIdx = allSecs.indexOf(touchTargetSec);
          if (dragIdx < targetIdx) {
            touchTargetSec.after(touchDraggedSec);
          } else {
            touchTargetSec.before(touchDraggedSec);
          }
          saveSectionsOrder();
        }
        touchDraggedSec = null;
        touchTargetSec = null;
      });
    }

    sec.addEventListener('dragover', (e) => {
      const draggingSec = container.querySelector('.dragging-section');
      if (!draggingSec || draggingSec === sec) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      container.querySelectorAll('.drag-over-section').forEach(s => {
        if (s !== sec) s.classList.remove('drag-over-section');
      });
      sec.classList.add('drag-over-section');
    });

    sec.addEventListener('dragleave', () => {
      sec.classList.remove('drag-over-section');
    });

    sec.addEventListener('drop', (e) => {
      const draggingSec = container.querySelector('.dragging-section');
      sec.classList.remove('drag-over-section');
      if (draggingSec && draggingSec !== sec) {
        e.preventDefault();
        const allSecs = Array.from(container.children);
        const dragIdx = allSecs.indexOf(draggingSec);
        const targetIdx = allSecs.indexOf(sec);
        if (dragIdx < targetIdx) {
          sec.after(draggingSec);
        } else {
          sec.before(draggingSec);
        }
        saveSectionsOrder();
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Reordenación de elementos (Tasks, Notes, Topics, Definitions)
// ---------------------------------------------------------------------------
async function saveItemsOrder(reorderType, container, dayNumber = null) {
  if (!container) return;
  const cards = container.querySelectorAll(':scope > [data-id]');
  const ids = Array.from(cards).map((c) => c.getAttribute('data-id')).filter(Boolean);
  try {
    await fetch('/api/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vault: state.currentVault,
        type: reorderType,
        ids: ids,
        day_number: dayNumber !== null ? dayNumber : state.activeDayNumber,
        year: state.activeYear,
        week: state.activeWeekNumber
      })
    });
  } catch (err) {
    console.error('Error al guardar nuevo orden de elementos:', err);
  }
}

let currentDraggedItem = null;

function setupDragAndDropForContainer(container, reorderType, dayNumber = null) {
  if (!container) return;
  container._dndReorderType = reorderType;
  container._dndDayNumber = dayNumber;
  if (container._dndBound) return;
  container._dndBound = true;

  let touchDraggedItem = null;
  let touchTargetCard = null;
  let touchIsAbove = true;

  container.addEventListener('dragstart', (e) => {
    const handle = e.target.closest('.drag-handle-item');
    if (!handle) return;
    const card = handle.closest('[data-id]');
    if (!card) return;
    currentDraggedItem = card;
    card.classList.add('item-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', card.getAttribute('data-id'));
  });

  container.addEventListener('dragover', (e) => {
    if (!currentDraggedItem) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const targetCard = e.target.closest('[data-id]');
    if (!targetCard || targetCard === currentDraggedItem || targetCard.parentNode !== container) return;

    const rect = targetCard.getBoundingClientRect();
    const isAbove = e.clientY < rect.top + rect.height / 2;
    container.querySelectorAll('.item-drop-above, .item-drop-below').forEach((el) => {
      if (el !== targetCard) {
        el.classList.remove('item-drop-above', 'item-drop-below');
      }
    });

    if (isAbove) {
      targetCard.classList.add('item-drop-above');
      targetCard.classList.remove('item-drop-below');
    } else {
      targetCard.classList.add('item-drop-below');
      targetCard.classList.remove('item-drop-above');
    }
  });

  container.addEventListener('dragleave', (e) => {
    const targetCard = e.target.closest('[data-id]');
    if (targetCard) {
      targetCard.classList.remove('item-drop-above', 'item-drop-below');
    }
  });

  container.addEventListener('drop', async (e) => {
    if (!currentDraggedItem) return;
    e.preventDefault();
    const targetCard = e.target.closest('[data-id]');
    container.querySelectorAll('.item-drop-above, .item-drop-below').forEach((el) => {
      el.classList.remove('item-drop-above', 'item-drop-below');
    });

    if (targetCard && targetCard !== currentDraggedItem && targetCard.parentNode === container) {
      const rect = targetCard.getBoundingClientRect();
      const isAbove = e.clientY < rect.top + rect.height / 2;
      if (isAbove) {
        container.insertBefore(currentDraggedItem, targetCard);
      } else {
        container.insertBefore(currentDraggedItem, targetCard.nextSibling);
      }
      await saveItemsOrder(container._dndReorderType, container, container._dndDayNumber);
    }
  });

  container.addEventListener('dragend', () => {
    if (currentDraggedItem) {
      currentDraggedItem.classList.remove('item-dragging');
      currentDraggedItem = null;
    }
    container.querySelectorAll('.item-drop-above, .item-drop-below').forEach((el) => {
      el.classList.remove('item-drop-above', 'item-drop-below');
    });
  });

  // Touch drag support for 6 dots (.drag-handle-item) on mobile
  container.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    const handle = e.target.closest('.drag-handle-item');
    if (!handle) return;
    const card = handle.closest('[data-id]');
    if (!card || card.parentNode !== container) return;
    touchDraggedItem = card;
    card.classList.add('item-dragging');
  }, { passive: true });

  container.addEventListener('touchmove', (e) => {
    if (!touchDraggedItem) return;
    e.preventDefault();
    const touch = e.touches[0];
    const elem = document.elementFromPoint(touch.clientX, touch.clientY);
    const targetCard = elem ? elem.closest('[data-id]') : null;
    container.querySelectorAll('.item-drop-above, .item-drop-below').forEach((el) => {
      el.classList.remove('item-drop-above', 'item-drop-below');
    });
    if (targetCard && targetCard !== touchDraggedItem && targetCard.parentNode === container) {
      const rect = targetCard.getBoundingClientRect();
      touchIsAbove = touch.clientY < rect.top + rect.height / 2;
      touchTargetCard = targetCard;
      targetCard.classList.add(touchIsAbove ? 'item-drop-above' : 'item-drop-below');
    } else {
      touchTargetCard = null;
    }
  }, { passive: false });

  container.addEventListener('touchend', async () => {
    if (!touchDraggedItem) return;
    const movedCard = touchDraggedItem;
    const target = touchTargetCard;
    const isAbove = touchIsAbove;
    touchDraggedItem = null;
    touchTargetCard = null;
    movedCard.classList.remove('item-dragging');
    container.querySelectorAll('.item-drop-above, .item-drop-below').forEach((el) => {
      el.classList.remove('item-drop-above', 'item-drop-below');
    });
    if (target && target !== movedCard && target.parentNode === container) {
      if (isAbove) {
        container.insertBefore(movedCard, target);
      } else {
        container.insertBefore(movedCard, target.nextSibling);
      }
      await saveItemsOrder(container._dndReorderType, container, container._dndDayNumber);
    }
  });
}

function isAppRunningStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    ('standalone' in navigator && navigator.standalone === true) ||
    localStorage.getItem('brackets_pwa_installed') === 'true'
  );
}

function setupPwaInstall() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker registration failed:', err);
    });
  }

  if (isAppRunningStandalone()) {
    if (el.btnPwaInstall) el.btnPwaInstall.style.display = 'none';
    return;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    if (isAppRunningStandalone()) {
      if (el.btnPwaInstall) el.btnPwaInstall.style.display = 'none';
      return;
    }
    e.preventDefault();
    state.deferredPrompt = e;
    if (el.btnPwaInstall) {
      el.btnPwaInstall.style.display = 'inline-flex';
    }
  });

  window.addEventListener('appinstalled', () => {
    localStorage.setItem('brackets_pwa_installed', 'true');
    if (el.btnPwaInstall) el.btnPwaInstall.style.display = 'none';
    state.deferredPrompt = null;
  });

  if (el.btnPwaInstall) {
    el.btnPwaInstall.addEventListener('click', async () => {
      if (!state.deferredPrompt) return;
      state.deferredPrompt.prompt();
      const { outcome } = await state.deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        localStorage.setItem('brackets_pwa_installed', 'true');
        el.btnPwaInstall.style.display = 'none';
      }
      state.deferredPrompt = null;
    });
  }
}

// ---------------------------------------------------------------------------
// Sistema de Sonidos y Efectos (Web Audio API)
// ---------------------------------------------------------------------------
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

function isSoundEnabled() {
  const saved = localStorage.getItem('brackets_sound_enabled');
  return saved !== 'false';
}

function setSoundEnabled(enabled) {
  localStorage.setItem('brackets_sound_enabled', enabled ? 'true' : 'false');
  updateSoundToggleButton();
}

function updateSoundToggleButton() {
  if (!el.btnSoundToggle) return;
  const enabled = isSoundEnabled();
  const icon = enabled ? '🔊' : '🔇';
  const label = enabled ? 'Sonido: Activado' : 'Sonido: Silenciado';
  el.btnSoundToggle.innerHTML = `<span class="drawer-sound-icon">${icon}</span> <span class="drawer-sound-label">${label}</span>`;
  el.btnSoundToggle.title = enabled ? 'Sonido activado (clic para silenciar)' : 'Sonido silenciado (clic para activar)';
  el.btnSoundToggle.setAttribute('aria-label', enabled ? 'Silenciar sonidos' : 'Activar sonidos');
}

function playTone(ctx, freq, startTime, duration, type = 'sine', maxGain = 0.15) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(maxGain, startTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.05);
}

function playTaskDoneSound() {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Chime melodico suave: Sol5 (784Hz) -> Do6 (1046.5Hz)
    playTone(ctx, 784, now, 0.12, 'sine', 0.14);
    playTone(ctx, 1046.5, now + 0.08, 0.24, 'sine', 0.18);
    playTone(ctx, 1046.5 * 2, now + 0.08, 0.16, 'triangle', 0.04);
  } catch (err) {
    console.warn('No se pudo reproducir el sonido de tarea:', err);
  }
}

function playAllDoneSound() {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Fanfarria arpegiada alegre: C5 -> E5 -> G5 -> C6 -> E6 + acorde brillante
    const notes = [
      { f: 523.25, t: 0.00, d: 0.14, v: 0.13 },
      { f: 659.25, t: 0.09, d: 0.14, v: 0.14 },
      { f: 783.99, t: 0.18, d: 0.16, v: 0.16 },
      { f: 1046.50, t: 0.27, d: 0.35, v: 0.20 },
      { f: 1318.51, t: 0.35, d: 0.42, v: 0.18 },
      { f: 1567.98, t: 0.42, d: 0.50, v: 0.15 }
    ];

    notes.forEach((n) => {
      playTone(ctx, n.f, now + n.t, n.d, 'sine', n.v);
      playTone(ctx, n.f * 1.5, now + n.t, n.d * 0.7, 'triangle', n.v * 0.25);
    });
  } catch (err) {
    console.warn('No se pudo reproducir el sonido de fin de jornada:', err);
  }
}

function triggerCelebrationEffect() {
  const colors = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#a855f7'];
  const container = document.createElement('div');
  container.className = 'celebration-container';
  container.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;overflow:hidden;';

  const count = 36;
  for (let i = 0; i < count; i++) {
    const particle = document.createElement('div');
    const color = colors[Math.floor(Math.random() * colors.length)];
    const size = Math.floor(Math.random() * 8 + 6);
    const startX = window.innerWidth / 2 + (Math.random() * 240 - 120);
    const startY = window.innerHeight * 0.35;
    const destX = (Math.random() - 0.5) * window.innerWidth * 0.85;
    const destY = Math.random() * 320 + 80;
    const rotate = Math.random() * 720 - 360;

    particle.style.cssText = `
      position: absolute;
      top: ${startY}px;
      left: ${startX}px;
      width: ${size}px;
      height: ${size * (Math.random() > 0.5 ? 1 : 1.4)}px;
      background-color: ${color};
      border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
      opacity: 1;
      transform: translate(0, 0) rotate(0deg);
      transition: transform 1.2s cubic-bezier(0.25, 1, 0.5, 1), opacity 1.2s ease-out;
    `;
    container.appendChild(particle);

    requestAnimationFrame(() => {
      particle.style.transform = `translate(${destX}px, ${destY}px) rotate(${rotate}deg)`;
      particle.style.opacity = '0';
    });
  }

  document.body.appendChild(container);
  setTimeout(() => container.remove(), 1400);
}

function checkAndPlayTaskCompletion(taskId, sectionType) {
  if (sectionType === 'today_tasks') {
    const todayList = (state.hubData && state.hubData.today_tasks) ? state.hubData.today_tasks : [];
    const pendingTasks = todayList.filter((t) => !t.is_done && t.status !== 'done');
    const isThisPending = pendingTasks.some((t) => t.id === taskId);
    const remainingAfterThis = isThisPending ? pendingTasks.length - 1 : pendingTasks.length;

    if (todayList.length > 0 && remainingAfterThis === 0) {
      playAllDoneSound();
      triggerCelebrationEffect();
    } else {
      playTaskDoneSound();
    }
  } else {
    playTaskDoneSound();
  }
}

// ---------------------------------------------------------------------------
// Event Listeners
// ---------------------------------------------------------------------------

function setupEventListeners() {
  // Cambio de Vault
  if (el.vaultSelect) {
    el.vaultSelect.addEventListener('change', async (e) => {
      state.currentVault = e.target.value;
      state.activeYear = null;
      state.activeWeekNumber = null;
      state.activeDayNumber = null;
      await loadHub();
    });
  }

  // Cerrar modal con botón X o haciendo clic en el fondo
  if (el.btnCloseModal) {
    el.btnCloseModal.addEventListener('click', closeModal);
  }
  if (el.appModalOverlay) {
    el.appModalOverlay.addEventListener('click', (e) => {
      if (e.target === el.appModalOverlay) closeModal();
    });
  }

  // Menú Hamburguesa Drawer
  if (el.btnHamburger) {
    el.btnHamburger.addEventListener('click', (e) => {
      e.stopPropagation();
      openHamburgerMenu();
    });
  }
  if (el.btnCloseHamburger) {
    el.btnCloseHamburger.addEventListener('click', (e) => {
      e.stopPropagation();
      closeHamburgerMenu();
    });
  }
  if (el.hamburgerBackdrop) {
    el.hamburgerBackdrop.addEventListener('click', (e) => {
      e.stopPropagation();
      closeHamburgerMenu();
    });
  }

  // Navegación rápida de semanas y botones del banner
  if (el.btnPrevWeek) {
    el.btnPrevWeek.addEventListener('click', () => navigateAdjacentWeek(1));
  }
  if (el.btnNextWeek) {
    el.btnNextWeek.addEventListener('click', () => {
      if (el.btnNextWeek.classList.contains('is-create-next')) {
        executeMenuCommand('next_weekly');
      } else {
        navigateAdjacentWeek(-1);
      }
    });
  }
  if (el.weekBadge) {
    el.weekBadge.addEventListener('click', () => executeMenuCommand('switch_week'));
  }
  if (el.weightBadge) {
    el.weightBadge.addEventListener('click', () => executeMenuCommand('set_weight'));
  }
  if (el.btnQuickWeight) {
    el.btnQuickWeight.addEventListener('click', () => executeMenuCommand('set_weight'));
  }
  if (el.btnQuickExtraDay) {
    el.btnQuickExtraDay.addEventListener('click', () => executeMenuCommand('add_extra_day'));
  }
  if (el.btnQuickNewWeek) {
    el.btnQuickNewWeek.addEventListener('click', () => executeMenuCommand('next_weekly'));
  }

  // Botón Ajustes Visuales
  if (el.btnVisualSettings) {
    el.btnVisualSettings.addEventListener('click', (e) => {
      e.stopPropagation();
      closeHamburgerMenu();
      openVisualSettingsModal();
    });
  }

  // Botón Alternar Sonido
  if (el.btnSoundToggle) {
    el.btnSoundToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextState = !isSoundEnabled();
      setSoundEnabled(nextState);
      updateSoundToggleButton();
      if (nextState) {
        playTaskDoneSound();
      }
      showToast(nextState ? '🔊 Sonidos activados' : '🔇 Sonidos silenciados', 'info');
    });
  }

  // Botón Sincronizar
  if (el.btnSync) {
    el.btnSync.addEventListener('click', async () => {
      el.btnSync.style.opacity = '0.5';
      try {
        const res = await fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        const data = await res.json();
        if (data.status === 'ok') {
          showToast(`Sincronizada ${data.file || 'semana actual'}`, 'success');
          await loadHub();
        }
      } catch (err) {
        console.error('Error al sincronizar:', err);
      } finally {
        el.btnSync.style.opacity = '1';
      }
    });
  }

  // 1. Tareas de Hoy
  if (el.btnToggleTodayStatus) {
    el.btnToggleTodayStatus.addEventListener('click', () => {
      state.todayStatus = state.todayStatus === 'pending' ? 'done' : 'pending';
      el.btnToggleTodayStatus.textContent = state.todayStatus === 'done' ? '✓ Hecha [x]' : 'Pendiente [ ]';
      el.btnToggleTodayStatus.classList.toggle('done', state.todayStatus === 'done');
    });
  }

  if (el.btnToggleTodayDesc) {
    el.btnToggleTodayDesc.addEventListener('click', () => {
      if (!el.descBoxTodayTask) return;
      const isHidden = el.descBoxTodayTask.style.display === 'none';
      el.descBoxTodayTask.style.display = isHidden ? 'block' : 'none';
      el.btnToggleTodayDesc.classList.toggle('active', isHidden);
      if (isHidden && el.descTodayText) el.descTodayText.focus();
    });
  }

  if (el.btnSubmitTodayTask) {
    el.btnSubmitTodayTask.addEventListener('click', createTodayTask);
  }

  if (el.inputTodayTitle) {
    el.inputTodayTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        createTodayTask();
      }
    });
  }

  if (el.descTodayText) {
    el.descTodayText.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        createTodayTask();
      }
    });
  }

  // 2. Topics de la Semana
  if (el.btnSubmitTopic) {
    el.btnSubmitTopic.addEventListener('click', createTopic);
  }

  if (el.inputTopicTitle) {
    el.inputTopicTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        createTopic();
      }
    });
  }

  // 3. Tareas de la Semana
  if (el.btnToggleWeekStatus) {
    el.btnToggleWeekStatus.addEventListener('click', () => {
      state.weekStatus = state.weekStatus === 'pending' ? 'done' : 'pending';
      el.btnToggleWeekStatus.textContent = state.weekStatus === 'done' ? '✓ Hecha [x]' : 'Pendiente [ ]';
      el.btnToggleWeekStatus.classList.toggle('done', state.weekStatus === 'done');
    });
  }

  if (el.btnToggleWeekDesc) {
    el.btnToggleWeekDesc.addEventListener('click', () => {
      if (!el.descBoxWeekTask) return;
      const isHidden = el.descBoxWeekTask.style.display === 'none';
      el.descBoxWeekTask.style.display = isHidden ? 'block' : 'none';
      el.btnToggleWeekDesc.classList.toggle('active', isHidden);
      if (isHidden && el.descWeekText) el.descWeekText.focus();
    });
  }

  if (el.btnSubmitWeekTask) {
    el.btnSubmitWeekTask.addEventListener('click', createWeekTask);
  }

  if (el.inputWeekTitle) {
    el.inputWeekTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        createWeekTask();
      }
    });
  }

  if (el.descWeekText) {
    el.descWeekText.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        createWeekTask();
      }
    });
  }

  // 4. Notas de la Semana
  if (el.btnToggleNoteDesc) {
    el.btnToggleNoteDesc.addEventListener('click', () => {
      if (!el.descBoxNote) return;
      const isHidden = el.descBoxNote.style.display === 'none';
      el.descBoxNote.style.display = isHidden ? 'block' : 'none';
      el.btnToggleNoteDesc.classList.toggle('active', isHidden);
      if (isHidden && el.descNoteText) el.descNoteText.focus();
    });
  }

  if (el.btnSubmitNote) {
    el.btnSubmitNote.addEventListener('click', createNote);
  }

  if (el.inputNoteTitle) {
    el.inputNoteTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (el.descBoxNote && el.descBoxNote.style.display === 'none') {
          el.descBoxNote.style.display = 'block';
          if (el.btnToggleNoteDesc) el.btnToggleNoteDesc.classList.add('active');
          if (el.descNoteText) el.descNoteText.focus();
        } else {
          createNote();
        }
      }
    });
  }

  if (el.descNoteText) {
    el.descNoteText.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        createNote();
      }
    });
  }

  // 5. Definiciones y Enlaces
  if (el.btnSubmitDef) {
    el.btnSubmitDef.addEventListener('click', createDefinition);
  }

  if (el.inputDefUrl) {
    const handleUrlAutoDetect = () => {
      const urlVal = el.inputDefUrl.value.trim();
      const ticket = extractJiraTicketFromUrl(urlVal);
      if (ticket) {
        const curCode = el.inputDefCode ? el.inputDefCode.value.trim() : '';
        if (!curCode || curCode.startsWith('[🎫') || !curCode.includes('[')) {
          if (el.inputDefCode) el.inputDefCode.value = `[🎫${ticket}]`;
        }
      }
    };
    el.inputDefUrl.addEventListener('input', handleUrlAutoDetect);
    el.inputDefUrl.addEventListener('paste', () => setTimeout(handleUrlAutoDetect, 50));
    el.inputDefUrl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        createDefinition();
      }
    });
  }

  if (el.inputDefCode) {
    const handleCodeAutoDetect = () => {
      const codeVal = el.inputDefCode.value.trim();
      if (codeVal.startsWith('http://') || codeVal.startsWith('https://')) {
        const ticket = extractJiraTicketFromUrl(codeVal);
        if (ticket) {
          el.inputDefCode.value = `[🎫${ticket}]`;
          if (el.inputDefUrl && !el.inputDefUrl.value.trim()) {
            el.inputDefUrl.value = codeVal;
          }
        }
      }
    };
    el.inputDefCode.addEventListener('input', handleCodeAutoDetect);
    el.inputDefCode.addEventListener('paste', () => setTimeout(handleCodeAutoDetect, 50));
    el.inputDefCode.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (el.inputDefUrl && !el.inputDefUrl.value.trim() && !isTicketFormat(el.inputDefCode.value)) {
          el.inputDefUrl.focus();
        } else {
          createDefinition();
        }
      }
    });
  }

  // Adjuntar autocompletado de definiciones al escribir [ en campos de creación directa
  [
    el.inputTodayTitle,
    el.descTodayText,
    el.inputWeekTitle,
    el.descWeekText,
    el.inputNoteTitle,
    el.descNoteText,
    el.inputTopicTitle
  ].forEach((inputEl) => {
    if (inputEl) attachDefinitionAutocomplete(inputEl);
  });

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

  // Atajo N global para enfocar la creación de Tarea de Hoy
  document.addEventListener('keydown', (e) => {
    const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if ((e.key === 'n' || e.key === 'N') && !isInput && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (el.inputTodayTitle) {
        el.inputTodayTitle.focus();
      } else {
        openFabQuickCreateModal('today_task');
      }
    }
  });
}

function isTicketFormat(text) {
  if (!text) return false;
  const clean = text.replace(/[\[\]🎫]/g, '').trim();
  return /^[A-Za-z]+-\d+$/.test(clean);
}

// ---------------------------------------------------------------------------
// Autocompletado de Definiciones ([🎫ticket]) y Personas (@handle)
// ---------------------------------------------------------------------------
let defAutocompleteEl = null;
let activeAutocompleteTarget = null;
let activeAutocompleteMode = 'definition'; // 'definition' | 'person'
let currentFilteredDefs = [];
let selectedDefIndex = 0;
let bracketStartIndex = -1;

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

// ---------------------------------------------------------------------------
// Creación Directa en Cada Sección
// ---------------------------------------------------------------------------

async function createTodayTask() {
  if (!el.inputTodayTitle) return;
  const title = el.inputTodayTitle.value.trim();
  if (!title) {
    el.inputTodayTitle.focus();
    return;
  }
  const desc = el.descTodayText ? el.descTodayText.value.trim() : '';
  const target = state.activeDayNumber ? `day:${state.activeDayNumber}` : 'today';

  if (el.btnSubmitTodayTask) el.btnSubmitTodayTask.disabled = true;
  try {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vault: state.currentVault,
        title: title,
        target: target,
        status: state.todayStatus || 'pending',
        description: desc || null,
        year: state.activeYear,
        week: state.activeWeekNumber
      })
    });
    if (res.ok) {
      el.inputTodayTitle.value = '';
      if (el.descTodayText) el.descTodayText.value = '';
      if (el.descBoxTodayTask) el.descBoxTodayTask.style.display = 'none';
      if (el.btnToggleTodayDesc) el.btnToggleTodayDesc.classList.remove('active');
      await loadHub();
    }
  } catch (err) {
    console.error('Error creando tarea de hoy:', err);
  } finally {
    if (el.btnSubmitTodayTask) el.btnSubmitTodayTask.disabled = false;
    el.inputTodayTitle.focus();
  }
}

async function createTopic() {
  if (!el.inputTopicTitle) return;
  const title = el.inputTopicTitle.value.trim();
  if (!title) {
    el.inputTopicTitle.focus();
    return;
  }

  if (el.btnSubmitTopic) el.btnSubmitTopic.disabled = true;
  try {
    const res = await fetch('/api/topics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vault: state.currentVault,
        title: title,
        year: state.activeYear,
        week: state.activeWeekNumber
      })
    });
    if (res.ok) {
      el.inputTopicTitle.value = '';
      await loadHub();
    }
  } catch (err) {
    console.error('Error creando topic:', err);
  } finally {
    if (el.btnSubmitTopic) el.btnSubmitTopic.disabled = false;
    el.inputTopicTitle.focus();
  }
}

async function createWeekTask() {
  if (!el.inputWeekTitle) return;
  const title = el.inputWeekTitle.value.trim();
  if (!title) {
    el.inputWeekTitle.focus();
    return;
  }
  const desc = el.descWeekText ? el.descWeekText.value.trim() : '';

  if (el.btnSubmitWeekTask) el.btnSubmitWeekTask.disabled = true;
  try {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vault: state.currentVault,
        title: title,
        target: 'week',
        status: state.weekStatus || 'pending',
        description: desc || null,
        year: state.activeYear,
        week: state.activeWeekNumber
      })
    });
    if (res.ok) {
      el.inputWeekTitle.value = '';
      if (el.descWeekText) el.descWeekText.value = '';
      if (el.descBoxWeekTask) el.descBoxWeekTask.style.display = 'none';
      if (el.btnToggleWeekDesc) el.btnToggleWeekDesc.classList.remove('active');
      await loadHub();
    }
  } catch (err) {
    console.error('Error creando tarea semanal:', err);
  } finally {
    if (el.btnSubmitWeekTask) el.btnSubmitWeekTask.disabled = false;
    el.inputWeekTitle.focus();
  }
}

async function createNote() {
  if (!el.inputNoteTitle) return;
  const title = el.inputNoteTitle.value.trim();
  const rawContent = el.descNoteText ? el.descNoteText.value.trim() : '';

  if (!title && !rawContent) {
    el.inputNoteTitle.focus();
    return;
  }

  const bullets = rawContent
    ? rawContent.split('\n').map((l) => l.trim()).filter((l) => l.length > 0)
    : [];

  if (el.btnSubmitNote) el.btnSubmitNote.disabled = true;
  try {
    const res = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vault: state.currentVault,
        title: title,
        content: bullets,
        year: state.activeYear,
        week: state.activeWeekNumber
      })
    });
    if (res.ok) {
      el.inputNoteTitle.value = '';
      if (el.descNoteText) el.descNoteText.value = '';
      if (el.descBoxNote) el.descBoxNote.style.display = 'none';
      if (el.btnToggleNoteDesc) el.btnToggleNoteDesc.classList.remove('active');
      await loadHub();
    }
  } catch (err) {
    console.error('Error creando nota:', err);
  } finally {
    if (el.btnSubmitNote) el.btnSubmitNote.disabled = false;
    el.inputNoteTitle.focus();
  }
}

async function createDefinition() {
  if (!el.inputDefCode) return;
  let code = el.inputDefCode.value.trim();
  let url = el.inputDefUrl ? el.inputDefUrl.value.trim() : '';

  // Auto-extraer ticket desde la URL si code está vacío
  if (!code && url) {
    const ticketFromUrl = extractJiraTicketFromUrl(url);
    if (ticketFromUrl) {
      code = `[🎫${ticketFromUrl}]`;
    }
  }

  // Si se pegó la URL directamente en el input de código
  if (code.startsWith('http://') || code.startsWith('https://')) {
    const ticketInCode = extractJiraTicketFromUrl(code);
    if (ticketInCode) {
      if (!url) url = code;
      code = `[🎫${ticketInCode}]`;
    }
  }

  if (!code) {
    el.inputDefCode.focus();
    return;
  }

  // Normalizar ticket a formato [🎫TICKET] si es un código Jira estándar
  const cleanTicket = code.replace(/[\[\]🎫]/g, '').trim();
  if (/^[A-Za-z][A-Za-z0-9_]*-\d+$/i.test(cleanTicket)) {
    code = `[🎫${cleanTicket.toUpperCase()}]`;
  } else if (!code.startsWith('[')) {
    code = `[${code}]`;
  }

  if (el.btnSubmitDef) el.btnSubmitDef.disabled = true;
  try {
    const res = await fetch('/api/definitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vault: state.currentVault,
        code: code,
        url: url || null,
        year: state.activeYear,
        week: state.activeWeekNumber
      })
    });
    if (res.ok) {
      el.inputDefCode.value = '';
      if (el.inputDefUrl) el.inputDefUrl.value = '';
      await loadHub();
      showToast(`Enlace ${code} guardado`, 'success');
    }
  } catch (err) {
    console.error('Error creando definición:', err);
  } finally {
    if (el.btnSubmitDef) el.btnSubmitDef.disabled = false;
    el.inputDefCode.focus();
  }
}

// ---------------------------------------------------------------------------
// Carga de Datos desde la API
// ---------------------------------------------------------------------------
async function loadVaults() {
  try {
    const res = await fetch('/api/vaults');
    const data = await res.json();
    if (!el.vaultSelect) return;
    el.vaultSelect.innerHTML = '';

    data.vaults.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.name;
      opt.textContent = `${v.vault_type === 'personal' ? '🌱' : '💼'} ${v.name}`;
      el.vaultSelect.appendChild(opt);
    });

    if (data.vaults.length > 0) {
      state.currentVault = data.vaults[0].name;
    }
  } catch (err) {
    console.error('Error cargando vaults:', err);
  }
}

async function loadHub() {
  try {
    let url = `/api/hub?vault=${encodeURIComponent(state.currentVault || '')}`;
    if (state.activeDayNumber) {
      url += `&day=${state.activeDayNumber}`;
    }
    if (state.activeYear) {
      url += `&year=${state.activeYear}`;
    }
    if (state.activeWeekNumber) {
      url += `&week=${state.activeWeekNumber}`;
    }

    const res = await fetch(url);
    const data = await res.json();
    state.hubData = data;
    if (data.week) {
      state.activeYear = data.week.year;
      state.activeWeekNumber = data.week.week_number;
    }

    renderHub(data);
  } catch (err) {
    console.error('Error cargando Daily Hub:', err);
  }
}

// ---------------------------------------------------------------------------
// Renderizado de Componentes
// ---------------------------------------------------------------------------
function renderHub(data) {
  renderHamburgerMenu(data.top_menu || []);
  updatePomodoroTaskOptions(data);

  if (!data.week) {
    if (el.todayTasksList) {
      el.todayTasksList.innerHTML = `<div class="empty-state">${data.message || 'No hay semana activa.'}</div>`;
    }
    updateTaskCountBadge(el.todayCountBadge, []);
    updateTaskCountBadge(el.weekCountBadge, []);
    updateSimpleCountBadge(el.topicsCountBadge, 0);
    updateSimpleCountBadge(el.notesCountBadge, 0);
    updateSimpleCountBadge(el.defsCountBadge, 0);
    return;
  }

  // 1. Banner de Semana y flechas de navegación
  if (el.weekBadge) {
    el.weekBadge.textContent = `🗓️ Semana ${data.week.week_number} (${data.week.year})`;
  }
  const weeksList = data.available_weeks || [];
  const curKey = `${data.week.year}-W${String(data.week.week_number).padStart(2, '0')}`;
  const curIdx = weeksList.findIndex((w) => w.key === curKey);
  if (el.btnPrevWeek) {
    el.btnPrevWeek.disabled = (curIdx === -1 || curIdx >= weeksList.length - 1);
  }
  if (el.btnNextWeek) {
    if (curIdx <= 0) {
      // Semana más reciente: modo creación de siguiente semana (azul brillante)
      el.btnNextWeek.disabled = false;
      el.btnNextWeek.classList.add('is-create-next');
      el.btnNextWeek.title = 'Estás en la última semana. Clic para crear la siguiente bitácora semanal';
    } else {
      el.btnNextWeek.disabled = false;
      el.btnNextWeek.classList.remove('is-create-next');
      el.btnNextWeek.title = 'Semana siguiente';
    }
  }

  if (el.weightBadge) {
    if (data.week.weight) {
      el.weightBadge.textContent = `⚖️ ${data.week.weight} kg`;
      el.weightBadge.style.display = 'inline-block';
      if (el.btnQuickWeight) el.btnQuickWeight.style.display = 'none';
    } else {
      el.weightBadge.style.display = 'none';
      if (el.btnQuickWeight) el.btnQuickWeight.style.display = 'inline-block';
    }
  }

  // 2. Tira de Días con selector interactivo de ubicación en el emoji
  if (el.daysStrip) {
    el.daysStrip.innerHTML = '';
    data.days.forEach((day) => {
      const chip = document.createElement('div');
      chip.className = `day-chip ${day.is_active ? 'active' : ''} ${day.is_today ? 'today' : ''}`;
      const weekdayFallbacks = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
      const weekdayLetter = day.weekday_letter || weekdayFallbacks[data.days.indexOf(day) % 7] || 'L';
      const noteText = (day.location_note || '').trim();
      const noteFullLabel = noteText ? `${day.location_emoji || '🏠'}${day.day_number} ${noteText}` : '';
      const noteIndicatorHtml = noteText
        ? `<button class="day-note-indicator" type="button" title="${escapeHtml(noteFullLabel)}" aria-label="${escapeHtml(noteFullLabel)}">💬</button>`
        : '';
      chip.innerHTML = `
        <span class="day-weekday-letter" title="${escapeHtml(day.weekday_name || '')}">${escapeHtml(weekdayLetter)}</span>
        ${noteIndicatorHtml}
        <button class="day-loc-btn" type="button" title="Cambiar ubicación (${day.location_emoji || '🏠'})" aria-label="Cambiar ubicación">
          <span class="day-loc-emoji">${day.location_emoji || '🏠'}</span>
        </button>
        <span class="day-number">Día ${day.day_number}</span>
        <span class="day-badge-count">${day.task_count} tareas</span>
      `;

      // Clic en el chip (fuera del botón de ubicación o marca de comentario) selecciona el día activo
      chip.addEventListener('click', (e) => {
        if (e.target.closest('.day-loc-btn, .day-note-indicator')) return;
        state.activeDayNumber = day.day_number;
        loadHub();
      });

      // Clic en la marca 💬 muestra el detalle "💻19 AWS Event" y permite editarlo
      const noteBtn = chip.querySelector('.day-note-indicator');
      if (noteBtn) {
        noteBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleDayNotePopover(day, noteBtn, locBtn || noteBtn);
        });
      }

      // Clic en el botón/emoji de ubicación abre el selector de ubicación y aclaración
      const locBtn = chip.querySelector('.day-loc-btn');
      if (locBtn) {
        locBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleLocationPopover(day.day_number, day.location_emoji || '🏠', locBtn, noteText);
        });
      }

      el.daysStrip.appendChild(chip);
    });
  }

  // 3. Encabezado del Día Activo (si existe en el DOM)
  if (data.active_day && el.activeDayTitle) {
    const noteText = data.active_day.location_note ? ` (${data.active_day.location_note})` : '';
    el.activeDayTitle.textContent = `${data.active_day.location_emoji} Día ${data.active_day.day_number}${noteText}`;
  }

  // Actualizar placeholder del input según el día activo
  if (el.inputTodayTitle) {
    if (data.active_day && !data.active_day.is_today) {
      el.inputTodayTitle.placeholder = `Nueva tarea para Día ${data.active_day.day_number}... (ej: Reunión: Sync #[PROYECTO])`;
    } else {
      el.inputTodayTitle.placeholder = `Nueva tarea para hoy... (ej: Reunión: Sync #[PROYECTO])`;
    }
  }

  // 4. Lista de Tareas de Hoy
  const activeDayNum = data.active_day ? data.active_day.day_number : (state.activeDayNumber || null);
  renderTaskList(el.todayTasksList, data.today_tasks, 'No hay tareas asignadas para hoy.', 'today_tasks', activeDayNum);
  updateTaskCountBadge(el.todayCountBadge, data.today_tasks);

  // 5. Lista de Tareas de la Semana
  renderTaskList(el.weekTasksList, data.week_tasks, 'No hay tareas semanales pendientes.', 'week_tasks', null);
  updateTaskCountBadge(el.weekCountBadge, data.week_tasks);

  // 5.5 Lista de Topics de la Semana
  renderTopicsList(data.topics);
  updateSimpleCountBadge(el.topicsCountBadge, (data.topics || []).length);

  // 6. Lista de Notas
  renderNotesList(data.notes);
  updateSimpleCountBadge(el.notesCountBadge, (data.notes || []).length);

  // 7. Lista de Definiciones y Enlaces
  renderDefinitionsList(data.definitions);
  updateSimpleCountBadge(el.defsCountBadge, (data.definitions || []).length);
}

function updateTaskCountBadge(badgeEl, tasks) {
  if (!badgeEl) return;
  const list = tasks || [];
  const total = list.length;
  const done = list.filter((t) => t.is_done || t.status === 'done').length;

  badgeEl.textContent = `[${done}/${total}]`;
  badgeEl.classList.remove('completed', 'in-progress', 'empty');

  if (total === 0) {
    badgeEl.classList.add('empty');
  } else if (done === total) {
    badgeEl.classList.add('completed');
  } else {
    badgeEl.classList.add('in-progress');
  }
}

function updateSimpleCountBadge(badgeEl, count) {
  if (!badgeEl) return;
  badgeEl.textContent = `[${count}]`;
  badgeEl.classList.remove('completed', 'in-progress', 'empty');
  if (count === 0) {
    badgeEl.classList.add('empty');
  } else {
    badgeEl.classList.add('completed');
  }
}

const LOCATION_OPTIONS = [
  { emoji: '🏠', label: 'Casa' },
  { emoji: '🚗', label: 'Oficina' },
  { emoji: '💻', label: 'Remoto' },
  { emoji: '🏖️', label: 'Libre' }
];

function closeLocationPopover() {
  const existing = document.getElementById('locationPopover');
  if (existing) {
    existing.remove();
  }
  const existingNote = document.getElementById('dayNotePopover');
  if (existingNote) {
    existingNote.remove();
  }
}

function toggleDayNotePopover(day, anchorEl, locAnchorEl) {
  const existing = document.getElementById('dayNotePopover');
  if (existing) {
    const prevDay = existing.dataset.dayNumber;
    existing.remove();
    if (prevDay === String(day.day_number)) {
      return;
    }
  }
  closeLocationPopover();

  const popover = document.createElement('div');
  popover.id = 'dayNotePopover';
  popover.className = 'location-popover day-note-popover';
  popover.dataset.dayNumber = String(day.day_number);

  const label = `${day.location_emoji || '🏠'}${day.day_number} ${(day.location_note || '').trim()}`;
  popover.innerHTML = `
    <div class="day-note-popover-row">
      <span class="day-note-popover-text">${escapeHtml(label)}</span>
      <button type="button" class="btn-edit-day-note" title="Editar aclaración">✏️</button>
    </div>
  `;

  popover.querySelector('.btn-edit-day-note').addEventListener('click', (e) => {
    e.stopPropagation();
    popover.remove();
    toggleLocationPopover(day.day_number, day.location_emoji || '🏠', locAnchorEl || anchorEl, day.location_note || '');
  });

  document.body.appendChild(popover);
  const rect = anchorEl.getBoundingClientRect();
  popover.style.top = `${rect.bottom + 6}px`;
  popover.style.left = `${rect.left + rect.width / 2}px`;
  popover.style.transform = 'translateX(-50%)';

  const popoverRect = popover.getBoundingClientRect();
  if (popoverRect.left < 8) {
    popover.style.left = '8px';
    popover.style.transform = 'translateX(0)';
  } else if (popoverRect.right > window.innerWidth - 8) {
    popover.style.left = `${window.innerWidth - popoverRect.width - 8}px`;
    popover.style.transform = 'translateX(0)';
  }
}

function toggleLocationPopover(dayNumber, currentEmoji, anchorEl, currentNote = '') {
  const existing = document.getElementById('locationPopover');
  if (existing) {
    const prevDay = existing.dataset.dayNumber;
    existing.remove();
    if (prevDay === String(dayNumber)) {
      return;
    }
  }
  closeLocationPopover();

  const popover = document.createElement('div');
  popover.id = 'locationPopover';
  popover.className = 'location-popover';
  popover.dataset.dayNumber = String(dayNumber);

  popover.innerHTML = `
    <div class="location-popover-header">Ubicación Día ${dayNumber}</div>
  `;

  const saveDayLocation = async (emoji, noteValue) => {
    closeLocationPopover();
    try {
      await fetch(`/api/days/${dayNumber}/location`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vault: state.currentVault,
          emoji,
          location_note: (noteValue || '').trim(),
          year: state.activeYear,
          week: state.activeWeekNumber
        })
      });
      state.activeDayNumber = dayNumber;
      await loadHub();
    } catch (err) {
      console.error('Error al cambiar ubicación:', err);
    }
  };

  LOCATION_OPTIONS.forEach((loc) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn-popover-loc ${currentEmoji === loc.emoji ? 'active' : ''}`;
    btn.innerHTML = `
      <span class="loc-emoji">${loc.emoji}</span>
      <span class="loc-label">${loc.label}</span>
    `;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const noteInputEl = popover.querySelector('.location-note-input');
      saveDayLocation(loc.emoji, noteInputEl ? noteInputEl.value : currentNote);
    });
    popover.appendChild(btn);
  });

  const noteRow = document.createElement('div');
  noteRow.className = 'location-note-row';
  noteRow.innerHTML = `
    <input type="text" class="location-note-input" placeholder="Aclaración (ej: AWS Event)" value="${escapeHtml(currentNote || '')}" />
    <button type="button" class="btn-save-loc-note" title="Guardar aclaración">✓</button>
  `;
  noteRow.addEventListener('click', (e) => e.stopPropagation());
  const noteInput = noteRow.querySelector('.location-note-input');
  const saveNoteBtn = noteRow.querySelector('.btn-save-loc-note');
  saveNoteBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  saveNoteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    saveDayLocation(currentEmoji, noteInput.value);
  });
  noteInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      saveDayLocation(currentEmoji, noteInput.value);
    }
  });
  popover.appendChild(noteRow);

  document.body.appendChild(popover);

  // Posicionar debajo del botón ancla
  const rect = anchorEl.getBoundingClientRect();
  popover.style.top = `${rect.bottom + 6}px`;
  popover.style.left = `${rect.left + rect.width / 2}px`;
  popover.style.transform = 'translateX(-50%)';

  const popoverRect = popover.getBoundingClientRect();
  if (popoverRect.left < 8) {
    popover.style.left = '8px';
    popover.style.transform = 'none';
  } else if (popoverRect.right > window.innerWidth - 8) {
    popover.style.left = `${window.innerWidth - popoverRect.width - 8}px`;
    popover.style.transform = 'none';
  }
}

async function openExternalUrl(url) {
  if (!url) return;
  const isGitHubMode = Boolean(
    window.BracketsGitHubAdapter &&
    typeof window.BracketsGitHubAdapter.isActive === 'function' &&
    window.BracketsGitHubAdapter.isActive()
  );
  if (!isGitHubMode) {
    try {
      const res = await fetch('/api/open-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      if (res.ok) return;
    } catch (err) {
      console.warn('Fallback a window.open para URL externa:', err);
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function renderRichInlineText(text) {
  if (!text) return '';
  const definitions = (state.hubData && Array.isArray(state.hubData.definitions)) ? state.hubData.definitions : [];
  if (definitions.length === 0) return escapeHtml(text);

  const defMap = new Map();
  definitions.forEach((d) => {
    if (d && d.id && d.url) {
      defMap.set(d.id, d);
    }
  });
  if (defMap.size === 0) return escapeHtml(text);

  return String(text).split(/(\[[^\[\]]+\])/g).map((part) => {
    const def = defMap.get(part);
    if (def && def.url) {
      const tooltip = def.title ? `${def.title} (${def.url})` : def.url;
      return `<a class="inline-def-link" href="${escapeHtml(def.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(tooltip)}">${escapeHtml(part)}</a>`;
    }
    return escapeHtml(part);
  }).join('');
}

function renderTaskList(container, tasks, emptyMsg, reorderType = null, dayNumber = null) {
  if (!container) return;
  container.innerHTML = '';
  if (!tasks || tasks.length === 0) {
    container.innerHTML = `<div class="empty-state">${emptyMsg}</div>`;
    return;
  }

  tasks.forEach((task) => {
    const card = document.createElement('div');
    card.className = `task-card ${task.is_done ? 'done' : ''} ${task.is_cancelled ? 'cancelled' : ''}`;
    card.setAttribute('data-id', task.id);

    function renderNormalView() {
      card.className = `task-card ${task.is_done ? 'done' : ''} ${task.is_cancelled ? 'cancelled' : ''}`;
      const premojiSpan = task.premoji ? `<span class="task-premoji">${task.premoji}</span>` : '';
      const projSpan = task.project_id ? `<span class="task-project-tag">${escapeHtml(task.project_id)}</span>` : '';

      const hasDetails = Boolean(task.description && task.description.trim());
      const descIndicator = hasDetails
        ? `<span class="task-has-desc-indicator" title="Tiene descripción o subtareas">...</span>`
        : '';

      const moveTodayBtn = (reorderType === 'week_tasks')
        ? `<button class="btn-item-action btn-move-today" type="button" title="Trasladar tarea a hoy"><span class="btn-move-today-icon">📅</span><span class="btn-move-today-label">Hoy</span></button>`
        : '';

      card.innerHTML = `
        <div class="task-main-row">
          <span class="drag-handle-item" draggable="true" title="Arrastrar para mover">⋮⋮</span>
          <input type="checkbox" class="task-checkbox" ${task.is_done ? 'checked' : ''}>
          <div class="task-content">
            ${premojiSpan}
            <span class="task-title">${renderRichInlineText(task.title)}</span>
            ${projSpan}
            ${descIndicator}
          </div>
          ${moveTodayBtn}

        </div>
      `;

      card.querySelectorAll('a.inline-def-link').forEach((linkEl) => {
        linkEl.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openExternalUrl(linkEl.href);
        });
      });

      const btnMoveToday = card.querySelector('.btn-move-today');
      if (btnMoveToday) {
        btnMoveToday.addEventListener('click', async (e) => {
          e.stopPropagation();
          const activeDay = (state.hubData && state.hubData.active_day) ? state.hubData.active_day.day_number : (state.activeDayNumber || 'today');
          btnMoveToday.disabled = true;
          try {
            const res = await fetch(`/api/tasks/${task.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                vault: state.currentVault,
                target: `day:${activeDay}`,
                year: state.activeYear,
                week: state.activeWeekNumber
              })
            });
            if (res.ok) {
              showToast(`Tarea trasladada a hoy (Día ${activeDay})`, 'success');
              await loadHub();
            }
          } catch (err) {
            console.error('Error al trasladar tarea a hoy:', err);
          } finally {
            btnMoveToday.disabled = false;
          }
        });
      }

      const chk = card.querySelector('.task-checkbox');
      chk.addEventListener('change', async (e) => {
        e.stopPropagation();
        const willBeDone = chk.checked;
        if (willBeDone) {
          checkAndPlayTaskCompletion(task.id, reorderType);
        }
        try {
          await fetch(`/api/tasks/${task.id}/toggle`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
          if (reorderType === 'week_tasks' && willBeDone) {
            showToast('Tarea completada y trasladada a hoy', 'success');
          }
          await loadHub();
        } catch (err) {
          console.error('Error al cambiar estado de tarea:', err);
        }
      });

      card.onclick = (e) => {
        if (
          e.target.closest('.task-checkbox') ||
          e.target.closest('.task-desc-subtask') ||
          e.target.closest('.subtask-inline-checkbox') ||
          e.target.closest('.btn-card-edit') ||
          e.target.closest('.edit-form-box') ||
          e.target.closest('.drag-handle-item') ||
          e.target.closest('.item-reorder-btns') ||
          e.target.closest('.btn-move-today') ||
          e.target.closest('a.inline-def-link')
        ) return;
        openTaskViewModal(task, reorderType, dayNumber);
      };
    }

    function renderEditView() {
      openTaskEditModal(task, reorderType, dayNumber);
    }

    function _unusedInlineEditPlaceholder() {
      const fullTitle = task.project_id && !task.title.includes(task.project_id)
        ? `${task.title} #[${task.project_id}]`
        : task.title;

      const days = (state.hubData && state.hubData.days) ? state.hubData.days : [];
      const topics = (state.hubData && Array.isArray(state.hubData.topics)) ? state.hubData.topics : [];
      const projects = (state.hubData && Array.isArray(state.hubData.projects)) ? state.hubData.projects : [];
      const effectiveIsWeek = reorderType === 'week_tasks' ? true : Boolean(task.is_week_task);
      const effectiveDayNum = effectiveIsWeek ? null : (task.day_number || dayNumber || state.activeDayNumber || null);

      let targetOpts = `<option value="week" ${effectiveIsWeek ? 'selected' : ''}>⏳ Tarea Semana</option>`;
      days.forEach((d) => {
        const isSel = (!effectiveIsWeek && effectiveDayNum === d.day_number);
        targetOpts += `<option value="day:${d.day_number}" ${isSel ? 'selected' : ''}>${d.location_emoji || '📅'} Día ${d.day_number}</option>`;
      });

      const assocOpts = buildAssociationOptionsHtml(topics, projects, task.topic_id || null, task.project_id || null);
      const ttlOpts = buildTtlOptionsHtml(task.rollover_ttl_weeks);
      const isCurrentlyDone = task.status === 'done' || task.is_done;
      const completedDateVal = task.completed_at || getTodayIsoDate();

      const parsedDetails = parseTaskDescriptionLines(task.description);
      const plainDescValue = parsedDetails.filter((i) => !i.isSubtask).map((i) => i.text).join('\n');
      const initialSubtasks = parsedDetails.filter((i) => i.isSubtask);

      card.innerHTML = `
        <div class="edit-form-box">
          <input class="edit-input edit-task-title" type="text" value="${escapeHtml(fullTitle)}" placeholder="Título de la tarea...">
          <textarea class="edit-textarea edit-task-desc" rows="2" placeholder="Descripción (una o varias líneas, opcional)...">${escapeHtml(plainDescValue)}</textarea>
          <div class="edit-subtasks-editor"></div>
          <div class="edit-actions-row">
            <div class="edit-actions-left">
              <select class="edit-select edit-task-target">
                ${targetOpts}
              </select>
              <select class="edit-select edit-task-assoc" title="Topic semanal o Proyecto">
                ${assocOpts}
              </select>
              <select class="edit-select edit-task-ttl" title="Caducidad en arrastre semanal">
                ${ttlOpts}
              </select>
              <select class="edit-select edit-task-status">
                <option value="pending" ${task.status === 'pending' ? 'selected' : ''}>[ ] Pendiente</option>
                <option value="done" ${task.status === 'done' ? 'selected' : ''}>[x] Hecha</option>
                <option value="cancelled" ${task.status === 'cancelled' ? 'selected' : ''}>[~] Cancelada</option>
              </select>
              <label class="edit-date-wrap ${isCurrentlyDone ? '' : 'hidden'}">
                <span class="edit-date-label">Resuelta:</span>
                <input class="edit-input edit-date-input edit-task-completed-at" type="date" value="${escapeHtml(completedDateVal)}">
              </label>
            </div>
            <div class="edit-actions-right">
              <button class="btn-edit-save btn-save-task" type="button">Guardar ✓</button>
              <button class="btn-edit-cancel btn-cancel-task" type="button">Cancelar ✕</button>
              <button class="btn-edit-delete btn-delete-task" title="Eliminar tarea" type="button">🗑️</button>
            </div>
          </div>
        </div>
      `;

      const inputTitle = card.querySelector('.edit-task-title');
      const inputDesc = card.querySelector('.edit-task-desc');
      const subtasksEditor = createSubtasksEditor(card.querySelector('.edit-subtasks-editor'), initialSubtasks);
      const selectTarget = card.querySelector('.edit-task-target');
      const selectAssoc = card.querySelector('.edit-task-assoc');
      attachQuickProjectCreate(selectAssoc, 'assoc');
      const selectTtl = card.querySelector('.edit-task-ttl');
      const selectStatus = card.querySelector('.edit-task-status');
      const dateWrap = card.querySelector('.edit-date-wrap');
      const inputCompletedAt = card.querySelector('.edit-task-completed-at');
      const btnSave = card.querySelector('.btn-save-task');
      const btnCancel = card.querySelector('.btn-cancel-task');
      const btnDelete = card.querySelector('.btn-delete-task');

      selectStatus.addEventListener('change', () => {
        const showDate = selectStatus.value === 'done';
        dateWrap.classList.toggle('hidden', !showDate);
        if (showDate && !inputCompletedAt.value) {
          inputCompletedAt.value = getTodayIsoDate();
        }
      });

      attachDefinitionAutocomplete(inputTitle);
      attachDefinitionAutocomplete(inputDesc);

      inputTitle.focus();

      async function saveTask() {
        const newTitle = inputTitle.value.trim();
        if (!newTitle) return;
        const wasDone = task.is_done || task.status === 'done';
        const nowDone = selectStatus.value === 'done';
        if (!wasDone && nowDone) {
          checkAndPlayTaskCompletion(task.id, selectTarget.value === 'week' ? 'week_tasks' : 'today_tasks');
        }
        const assoc = parseAssociationValue(selectAssoc.value);
        btnSave.disabled = true;
        try {
          const res = await fetch(`/api/tasks/${task.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              title: newTitle,
              description: combineDescriptionAndSubtasks(inputDesc.value, subtasksEditor.getLines()),
              target: selectTarget.value,
              status: selectStatus.value,
              topic_id: assoc.topic_id,
              project_id: assoc.project_id === null ? '' : assoc.project_id,
              completed_at: nowDone ? (inputCompletedAt.value || getTodayIsoDate()) : null,
              rollover_ttl_weeks: parseTtlValue(selectTtl.value),
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
          if (res.ok) {
            await loadHub();
          }
        } catch (err) {
          console.error('Error guardando tarea:', err);
        } finally {
          btnSave.disabled = false;
        }
      }

      const editBox = card.querySelector('.edit-form-box');
      if (editBox) editBox.onclick = (e) => e.stopPropagation();

      btnSave.addEventListener('click', (e) => { e.stopPropagation(); saveTask(); });
      btnCancel.addEventListener('click', (e) => { e.stopPropagation(); renderNormalView(); });

      btnDelete.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar la tarea "${task.title}"?`)) return;
        btnDelete.disabled = true;
        try {
          const res = await fetch(`/api/tasks/${task.id}?vault=${encodeURIComponent(state.currentVault || '')}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
          if (res.ok) {
            await loadHub();
          }
        } catch (err) {
          console.error('Error eliminando tarea:', err);
        }
      });

      inputTitle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveTask(); }
        if (e.key === 'Escape') { renderNormalView(); }
      });
      inputDesc.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); saveTask(); }
        if (e.key === 'Escape') { renderNormalView(); }
      });
    }

    renderNormalView();
    container.appendChild(card);
  });
  if (reorderType) {
    setupDragAndDropForContainer(container, reorderType, dayNumber);
  }
}

function renderNotesList(notes) {
  if (!el.notesContainer) return;
  el.notesContainer.innerHTML = '';
  if (!notes || notes.length === 0) {
    el.notesContainer.innerHTML = `<div class="empty-state">No hay notas registradas en esta semana.</div>`;
    return;
  }

  notes.forEach((note) => {
    const card = document.createElement('div');
    card.className = 'note-card';
    card.setAttribute('data-id', note.id);

    function renderNormalView() {
      const bulletsHtml = (note.content || [])
        .map((b) => `<li class="note-bullet">${renderRichInlineText(b)}</li>`)
        .join('');

      card.innerHTML = `
        <div class="note-header" style="display:flex; align-items:center; justify-content:space-between;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="drag-handle-item" draggable="true" title="Arrastrar para mover">⋮⋮</span>
            <span>${escapeHtml(note.title || 'Nota')}</span>
            ${note.project_id ? `<span class="task-project-tag">${escapeHtml(note.project_id)}</span>` : ''}
          </div>
        </div>
        ${bulletsHtml ? `<ul>${bulletsHtml}</ul>` : ''}
      `;

      card.onclick = (e) => {
        if (
          e.target.closest('.edit-form-box') ||
          e.target.closest('.drag-handle-item') ||
          e.target.closest('a.inline-def-link')
        ) return;
        openNoteViewModal(note);
      };
    }

    function renderEditView() {
      openNoteEditModal(note);
    }

    function _unusedNoteEditPlaceholder() {
      const fullTitle = note.project_id && note.title && !note.title.includes(note.project_id)
        ? `${note.title} #[${note.project_id}]`
        : (note.title || '');

      card.innerHTML = `
        <div class="edit-form-box">
          <input class="edit-input edit-note-title" type="text" value="${escapeHtml(fullTitle)}" placeholder="Título de la nota (ej: Decisiones #[Proyecto])">
          <textarea class="edit-textarea edit-note-content" rows="4" placeholder="Viñetas (una por línea)...">${escapeHtml((note.content || []).join('\n'))}</textarea>
          <div class="edit-actions-row">
            <div class="edit-actions-left"></div>
            <div class="edit-actions-right">
              <button class="btn-edit-save btn-save-note" type="button">Guardar ✓</button>
              <button class="btn-edit-cancel btn-cancel-note" type="button">Cancelar ✕</button>
              <button class="btn-edit-delete btn-delete-note" title="Eliminar nota" type="button">🗑️</button>
            </div>
          </div>
        </div>
      `;

      const inputTitle = card.querySelector('.edit-note-title');
      const inputContent = card.querySelector('.edit-note-content');
      const btnSave = card.querySelector('.btn-save-note');
      const btnCancel = card.querySelector('.btn-cancel-note');
      const btnDelete = card.querySelector('.btn-delete-note');

      attachDefinitionAutocomplete(inputTitle);
      attachDefinitionAutocomplete(inputContent);

      inputTitle.focus();

      async function saveNote() {
        const rawContent = inputContent.value.trim();
        const bullets = rawContent ? rawContent.split('\n').map((l) => l.trim()).filter((l) => l.length > 0) : [];
        btnSave.disabled = true;
        try {
          const res = await fetch(`/api/notes/${note.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              title: inputTitle.value.trim(),
              content: bullets,
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
          if (res.ok) {
            await loadHub();
          }
        } catch (err) {
          console.error('Error guardando nota:', err);
        } finally {
          btnSave.disabled = false;
        }
      }

      const editBox = card.querySelector('.edit-form-box');
      if (editBox) editBox.onclick = (e) => e.stopPropagation();

      btnSave.addEventListener('click', (e) => { e.stopPropagation(); saveNote(); });
      btnCancel.addEventListener('click', (e) => { e.stopPropagation(); renderNormalView(); });

      btnDelete.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar la nota "${note.title || note.id}"?`)) return;
        btnDelete.disabled = true;
        try {
          const res = await fetch(`/api/notes/${note.id}?vault=${encodeURIComponent(state.currentVault || '')}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
          if (res.ok) {
            await loadHub();
          }
        } catch (err) {
          console.error('Error eliminando nota:', err);
        }
      });

      inputTitle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveNote(); }
        if (e.key === 'Escape') { renderNormalView(); }
      });
      inputContent.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); saveNote(); }
        if (e.key === 'Escape') { renderNormalView(); }
      });
    }

    renderNormalView();
    el.notesContainer.appendChild(card);
  });
  setupDragAndDropForContainer(el.notesContainer, 'notes', null);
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

function renderDefinitionsList(definitions) {
  if (!el.definitionsContainer) return;
  el.definitionsContainer.innerHTML = '';
  if (!definitions || definitions.length === 0) {
    el.definitionsContainer.innerHTML = `<div class="empty-state">No hay definiciones ni enlaces en esta semana.</div>`;
    return;
  }

  definitions.forEach((def) => {
    const card = document.createElement('div');
    card.className = 'definition-card';
    card.setAttribute('data-id', def.id);

    function renderNormalView() {
      const parsed = parseDefinitionDisplay(def);
      const titleHtml = parsed.showTitle ? `<span class="def-custom-title">${escapeHtml(parsed.title)}</span>` : '';
      const linkHtml = def.url
        ? `<a href="${escapeHtml(def.url)}" class="def-url-link" target="_blank" rel="noopener noreferrer" title="Abrir: ${escapeHtml(def.url)}">
             <span class="def-url-text">${escapeHtml(def.url)}</span>
             <span class="def-link-arrow">↗</span>
           </a>`
        : '<span class="def-no-link">(Sin URL asignada)</span>';

      card.innerHTML = `
        <div class="def-main-row">
          <span class="drag-handle-item" draggable="true" title="Arrastrar para mover">⋮⋮</span>
          <div class="def-badge def-badge-${parsed.badgeType}">
            <span class="def-badge-icon">${parsed.icon}</span>
            <span class="def-badge-code">${escapeHtml(parsed.code)}</span>
          </div>
          ${titleHtml}
          ${linkHtml}

        </div>
      `;

      card.onclick = (e) => {
        if (e.target.closest('.def-url-link') || e.target.closest('.edit-form-box') || e.target.closest('.drag-handle-item')) return;
        renderEditView();
      };
    }

    function renderEditView() {
      card.innerHTML = `
        <div class="edit-form-box">
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
            <input class="edit-input edit-def-code" style="flex:0 0 180px;" type="text" value="${escapeHtml(def.id)}" placeholder="Código (ej: [🎫EXP-119781])">
            <input class="edit-input edit-def-url" style="flex:1; min-width:200px;" type="text" value="${escapeHtml(def.url || '')}" placeholder="URL">
          </div>
          <div class="edit-actions-row">
            <div class="edit-actions-left"></div>
            <div class="edit-actions-right">
              <button class="btn-edit-save btn-save-def" type="button">Guardar ✓</button>
              <button class="btn-edit-cancel btn-cancel-def" type="button">Cancelar ✕</button>
              <button class="btn-edit-delete btn-delete-def" title="Eliminar definición" type="button">🗑️</button>
            </div>
          </div>
        </div>
      `;

      const inputCode = card.querySelector('.edit-def-code');
      const inputUrl = card.querySelector('.edit-def-url');
      const btnSave = card.querySelector('.btn-save-def');
      const btnCancel = card.querySelector('.btn-cancel-def');
      const btnDelete = card.querySelector('.btn-delete-def');

      if (inputUrl && inputCode) {
        inputUrl.addEventListener('input', () => {
          const ticket = extractJiraTicketFromUrl(inputUrl.value.trim());
          if (ticket && (!inputCode.value.trim() || inputCode.value.trim().startsWith('[🎫'))) {
            inputCode.value = `[🎫${ticket}]`;
          }
        });
      }

      inputCode.focus();

      async function saveDef() {
        const newCode = inputCode.value.trim();
        if (!newCode) return;
        btnSave.disabled = true;
        try {
          const res = await fetch(`/api/definitions/${encodeURIComponent(def.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              new_id: newCode,
              url: inputUrl.value.trim() || null,
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
          if (res.ok) {
            await loadHub();
          }
        } catch (err) {
          console.error('Error guardando definición:', err);
        } finally {
          btnSave.disabled = false;
        }
      }

      const editBox = card.querySelector('.edit-form-box');
      if (editBox) editBox.onclick = (e) => e.stopPropagation();

      btnSave.addEventListener('click', (e) => { e.stopPropagation(); saveDef(); });
      btnCancel.addEventListener('click', (e) => { e.stopPropagation(); renderNormalView(); });

      btnDelete.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar la definición "${def.id}"?`)) return;
        btnDelete.disabled = true;
        try {
          const res = await fetch(`/api/definitions/${encodeURIComponent(def.id)}?vault=${encodeURIComponent(state.currentVault || '')}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
          if (res.ok) {
            await loadHub();
          }
        } catch (err) {
          console.error('Error eliminando definición:', err);
        }
      });

      inputCode.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveDef(); }
        if (e.key === 'Escape') { renderNormalView(); }
      });
      inputUrl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveDef(); }
        if (e.key === 'Escape') { renderNormalView(); }
      });
    }

    renderNormalView();
    el.definitionsContainer.appendChild(card);
  });
  setupDragAndDropForContainer(el.definitionsContainer, 'definitions', null);
}

// ---------------------------------------------------------------------------
// Acciones de Creación (Tareas, Notas y Definiciones)
// ---------------------------------------------------------------------------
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

function renderTopicsList(topics) {
  if (!el.topicsContainer) return;
  el.topicsContainer.innerHTML = '';
  if (!topics || topics.length === 0) {
    el.topicsContainer.innerHTML = '<div class="empty-state">No hay topics definidos en esta semana.</div>';
    return;
  }

  topics.forEach((topic) => {
    const card = document.createElement('div');
    card.className = 'topic-card';
    card.setAttribute('data-id', topic.id);

    function renderNormalView() {
      const projTag = topic.project_id ? `<span class="task-project-tag">${escapeHtml(topic.project_id)}</span>` : '';
      card.innerHTML = `
        <div class="topic-main-info" style="display:flex; align-items:center; gap:8px; width:100%;">
          <span class="drag-handle-item" draggable="true" title="Arrastrar para mover">⋮⋮</span>
          <span class="topic-title">${escapeHtml(topic.title)}</span>
          ${projTag}

        </div>
      `;

      card.onclick = (e) => {
        if (e.target.closest('.edit-form-box') || e.target.closest('.drag-handle-item')) return;
        renderEditView();
      };
    }

    function renderEditView() {
      const fullTitle = topic.project_id && topic.project_id !== 'GENERAL' && !topic.title.includes(topic.project_id)
        ? `${topic.title} #[${topic.project_id}]`
        : topic.title;
      const projects = (state.hubData && Array.isArray(state.hubData.projects)) ? state.hubData.projects : [];
      const projOpts = buildProjectOnlyOptionsHtml(projects, topic.project_id || null);

      card.innerHTML = `
        <div class="edit-form-box">
          <input class="edit-input edit-topic-title" type="text" value="${escapeHtml(fullTitle)}" placeholder="Título del topic (ej: Core Engine #[Core])">
          <div class="edit-actions-row">
            <div class="edit-actions-left">
              <select class="edit-select edit-topic-project" title="Proyecto del topic">${projOpts}</select>
            </div>
            <div class="edit-actions-right">
              <button class="btn-edit-save btn-save-topic" type="button">Guardar ✓</button>
              <button class="btn-edit-cancel btn-cancel-topic" type="button">Cancelar ✕</button>
              <button class="btn-edit-delete btn-delete-topic" title="Eliminar topic" type="button">🗑️</button>
            </div>
          </div>
        </div>
      `;

      const inputTitle = card.querySelector('.edit-topic-title');
      const selectProject = card.querySelector('.edit-topic-project');
      attachQuickProjectCreate(selectProject, 'project');
      const btnSave = card.querySelector('.btn-save-topic');
      const btnCancel = card.querySelector('.btn-cancel-topic');
      const btnDelete = card.querySelector('.btn-delete-topic');

      attachDefinitionAutocomplete(inputTitle);

      inputTitle.focus();

      async function saveTopic() {
        const newTitle = inputTitle.value.trim();
        if (!newTitle) return;
        btnSave.disabled = true;
        try {
          const res = await fetch(`/api/topics/${topic.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              title: newTitle,
              project_id: selectProject.value || null,
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
          if (res.ok) {
            await loadHub();
          }
        } catch (err) {
          console.error('Error guardando topic:', err);
        } finally {
          btnSave.disabled = false;
        }
      }

      const editBox = card.querySelector('.edit-form-box');
      if (editBox) editBox.onclick = (e) => e.stopPropagation();

      btnSave.addEventListener('click', (e) => { e.stopPropagation(); saveTopic(); });
      btnCancel.addEventListener('click', (e) => { e.stopPropagation(); renderNormalView(); });

      btnDelete.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar el topic "${topic.title}"?`)) return;
        btnDelete.disabled = true;
        try {
          const res = await fetch(`/api/topics/${topic.id}?vault=${encodeURIComponent(state.currentVault || '')}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
          if (res.ok) {
            await loadHub();
          }
        } catch (err) {
          console.error('Error eliminando topic:', err);
        }
      });

      inputTitle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveTopic(); }
        if (e.key === 'Escape') { renderNormalView(); }
      });
    }

    renderNormalView();
    el.topicsContainer.appendChild(card);
  });
  setupDragAndDropForContainer(el.topicsContainer, 'topics', null);
}

// ---------------------------------------------------------------------------
// Sistema de Notificaciones Toast y Modales
// ---------------------------------------------------------------------------
function showToast(message, type = 'info') {
  if (!el.toastContainer) return;
  const toast = document.createElement('div');
  toast.className = `toast-msg ${type}`;
  toast.textContent = message;
  el.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 3200);
}

function openModal(title, htmlContent, options = {}) {
  if (!el.appModalOverlay || !el.modalTitle || !el.modalBody) return;
  el.appModalOverlay.classList.toggle('vs-settings-overlay', options.variant === 'floating-settings');
  el.modalTitle.textContent = title;
  el.modalBody.innerHTML = htmlContent;
  el.appModalOverlay.style.display = 'flex';
}

function closeModal() {
  if (el.appModalOverlay) {
    el.appModalOverlay.classList.remove('vs-settings-overlay');
    el.appModalOverlay.style.display = 'none';
  }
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
      <input type="text" class="edit-input subtask-editor-input" value="${escapeHtml(text)}" placeholder="Paso o subtarea...">
      <button type="button" class="btn-remove-subtask" title="Quitar subtarea">✕</button>
    `;
    const input = row.querySelector('.subtask-editor-input');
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

    saveBtn.disabled = true;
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
      saveBtn.disabled = false;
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

async function saveTaskDescription(task, newDescription) {
  const res = await fetch(`/api/tasks/${task.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      vault: state.currentVault,
      description: newDescription,
      year: state.activeYear,
      week: state.activeWeekNumber
    })
  });
  if (!res.ok) throw new Error('No se pudo actualizar la descripción de la tarea');
  task.description = newDescription;
  await loadHub();
}

async function toggleTaskSubtaskLine(task, lineIndex, checked) {
  const rawLines = String(task.description || '').split('\n');
  if (lineIndex < 0 || lineIndex >= rawLines.length) return;
  const trimmed = rawLines[lineIndex].trim();
  const mSub = trimmed.match(/^\[([ xX])\]\s*(.*)$/);
  if (!mSub) return;
  rawLines[lineIndex] = `[${checked ? 'x' : ' '}] ${mSub[2]}`;
  const newDesc = rawLines.join('\n');
  try {
    await saveTaskDescription(task, newDesc);
  } catch (err) {
    console.error('Error al actualizar subtarea:', err);
    showToast('Error al actualizar la subtarea', 'error');
  }
}

function openTaskViewModal(task, reorderType = null, dayNumber = null) {
  const statusMap = {
    done: { label: '✅ Hecha', cls: 'done' },
    cancelled: { label: '🚫 Cancelada', cls: 'cancelled' },
    pending: { label: '⏳ Pendiente', cls: 'pending' }
  };
  const st = statusMap[task.status] || (task.is_done ? statusMap.done : (task.is_cancelled ? statusMap.cancelled : statusMap.pending));

  const renderModalContent = () => {
    const items = parseTaskDescriptionLines(task.description);
    const subtasks = items.filter((i) => i.isSubtask);
    const notes = items.filter((i) => !i.isSubtask);
    const doneCount = subtasks.filter((s) => s.done).length;

    const subtasksHtml = subtasks.length > 0
      ? `
        <div class="detail-section">
          <div class="detail-section-title">Subtareas (${doneCount}/${subtasks.length})</div>
          <div class="detail-subtasks-list">
            ${subtasks.map((s) => `
              <label class="detail-subtask-item ${s.done ? 'done' : ''}">
                <input type="checkbox" class="detail-subtask-chk" data-line="${s.lineIndex}" ${s.done ? 'checked' : ''}>
                <span>${renderRichInlineText(s.text)}</span>
              </label>
            `).join('')}
          </div>
        </div>
      `
      : '';

    const notesHtml = notes.length > 0
      ? `
        <div class="detail-section">
          <div class="detail-section-title">Descripción</div>
          <div class="detail-desc-lines">
            ${notes.map((n) => `<div class="detail-desc-line">${renderRichInlineText(n.text)}</div>`).join('')}
          </div>
        </div>
      `
      : (subtasks.length === 0 ? `<div class="detail-empty">Esta tarea no tiene descripción ni subtareas todavía.</div>` : '');

    const html = `
      <div class="detail-view-panel">
        <div class="detail-meta-row">
          <span class="detail-status-pill ${st.cls}">${st.label}</span>
          ${task.project_id ? `<span class="task-project-tag">${escapeHtml(task.project_id)}</span>` : ''}
          <button type="button" id="btnDetailEditTask" class="btn-detail-edit-subtle" title="Editar tarea">${EDIT_ICON_SVG}</button>
        </div>
        <div class="detail-main-title">${task.premoji ? `<span class="task-premoji">${task.premoji}</span> ` : ''}${renderRichInlineText(task.title)}</div>
        ${notesHtml}
        ${subtasksHtml}
        <div class="detail-add-subtask-row">
          <input type="text" id="detailNewSubtaskInput" class="edit-input" placeholder="Nueva subtarea..." autocomplete="off">
          <button type="button" id="btnDetailAddSubtask" class="btn-add-subtask-plus" title="Añadir subtarea">+</button>
        </div>
      </div>
    `;

    openModal('Detalle de Tarea', html);

    if (!el.modalBody) return;
    el.modalBody.querySelectorAll('a.inline-def-link').forEach((linkEl) => {
      linkEl.addEventListener('click', (e) => {
        e.preventDefault();
        openExternalUrl(linkEl.href);
      });
    });

    el.modalBody.querySelectorAll('.detail-subtask-chk').forEach((chk) => {
      chk.addEventListener('change', async () => {
        const lineIdx = Number(chk.dataset.line);
        await toggleTaskSubtaskLine(task, lineIdx, chk.checked);
        renderModalContent();
      });
    });

    const btnEdit = document.getElementById('btnDetailEditTask');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        openTaskEditModal(task, reorderType, dayNumber);
      });
    }

    const inputNewSub = document.getElementById('detailNewSubtaskInput');
    const btnAddSub = document.getElementById('btnDetailAddSubtask');
    const addSubtask = async () => {
      const txt = (inputNewSub?.value || '').trim();
      if (!txt) {
        if (inputNewSub) inputNewSub.focus();
        return;
      }
      if (btnAddSub) btnAddSub.disabled = true;
      const newLine = `[ ] ${txt.replace(/^\[[ xX]\]\s*/, '')}`;
      const newDesc = task.description && task.description.trim()
        ? `${task.description.trimEnd()}\n${newLine}`
        : newLine;
      try {
        await saveTaskDescription(task, newDesc);
        renderModalContent();
      } catch (err) {
        console.error('Error al añadir subtarea:', err);
        showToast('Error al añadir la subtarea', 'error');
      } finally {
        if (btnAddSub) btnAddSub.disabled = false;
      }
    };
    if (btnAddSub) btnAddSub.addEventListener('click', addSubtask);
    if (inputNewSub) {
      inputNewSub.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          addSubtask();
        }
      });
    }
  };

  renderModalContent();
}

function openTaskEditModal(task, reorderType = null, dayNumber = null) {
  const fullTitle = task.project_id && !task.title.includes(task.project_id)
    ? `${task.title} #[${task.project_id}]`
    : task.title;

  const days = (state.hubData && state.hubData.days) ? state.hubData.days : [];
  const topics = (state.hubData && Array.isArray(state.hubData.topics)) ? state.hubData.topics : [];
  const projects = (state.hubData && Array.isArray(state.hubData.projects)) ? state.hubData.projects : [];
  const effectiveIsWeek = reorderType === 'week_tasks' ? true : Boolean(task.is_week_task);
  const effectiveDayNum = effectiveIsWeek ? null : (task.day_number || dayNumber || state.activeDayNumber || null);

  let targetOpts = `<option value="week" ${effectiveIsWeek ? 'selected' : ''}>⏳ Tarea Semana</option>`;
  days.forEach((d) => {
    const isSel = (!effectiveIsWeek && effectiveDayNum === d.day_number);
    targetOpts += `<option value="day:${d.day_number}" ${isSel ? 'selected' : ''}>${d.location_emoji || '📅'} Día ${d.day_number}</option>`;
  });

  const assocOpts = buildAssociationOptionsHtml(topics, projects, task.topic_id || null, task.project_id || null);
  const ttlOpts = buildTtlOptionsHtml(task.rollover_ttl_weeks);
  const isCurrentlyDone = task.status === 'done' || task.is_done;
  const completedDateVal = task.completed_at || getTodayIsoDate();
  const parsedDetails = parseTaskDescriptionLines(task.description);
  const plainDescValue = parsedDetails.filter((i) => !i.isSubtask).map((i) => i.text).join('\n');
  const initialSubtasks = parsedDetails.filter((i) => i.isSubtask);

  openModal('Editar Tarea', `
    <div class="edit-form-box">
      <input class="edit-input edit-task-title" type="text" value="${escapeHtml(fullTitle)}" placeholder="Título de la tarea...">
      <textarea class="edit-textarea edit-task-desc" rows="3" placeholder="Descripción (una o varias líneas, opcional)...">${escapeHtml(plainDescValue)}</textarea>
      <div class="edit-subtasks-editor"></div>
      <div class="edit-actions-row">
        <div class="edit-actions-left">
          <select class="edit-select edit-task-target">${targetOpts}</select>
          <select class="edit-select edit-task-assoc" title="Topic semanal o Proyecto">${assocOpts}</select>
          <select class="edit-select edit-task-ttl" title="Caducidad en arrastre semanal">${ttlOpts}</select>
          <select class="edit-select edit-task-status">
            <option value="pending" ${task.status === 'pending' ? 'selected' : ''}>[ ] Pendiente</option>
            <option value="done" ${task.status === 'done' ? 'selected' : ''}>[x] Hecha</option>
            <option value="cancelled" ${task.status === 'cancelled' ? 'selected' : ''}>[~] Cancelada</option>
          </select>
          <label class="edit-date-wrap ${isCurrentlyDone ? '' : 'hidden'}">
            <span class="edit-date-label">Resuelta:</span>
            <input class="edit-input edit-date-input edit-task-completed-at" type="date" value="${escapeHtml(completedDateVal)}">
          </label>
        </div>
        <div class="edit-actions-right">
          <button class="btn-edit-save btn-save-task" type="button">Guardar ✓</button>
          <button class="btn-edit-cancel btn-cancel-task" type="button">Cancelar ✕</button>
          <button class="btn-edit-delete btn-delete-task" title="Eliminar tarea" type="button">🗑️</button>
        </div>
      </div>
    </div>
  `);

  if (!el.modalBody) return;
  const inputTitle = el.modalBody.querySelector('.edit-task-title');
  const inputDesc = el.modalBody.querySelector('.edit-task-desc');
  const subtasksEditor = createSubtasksEditor(el.modalBody.querySelector('.edit-subtasks-editor'), initialSubtasks);
  const selectTarget = el.modalBody.querySelector('.edit-task-target');
  const selectAssoc = el.modalBody.querySelector('.edit-task-assoc');
  attachQuickProjectCreate(selectAssoc, 'assoc');
  const selectTtl = el.modalBody.querySelector('.edit-task-ttl');
  const selectStatus = el.modalBody.querySelector('.edit-task-status');
  const dateWrap = el.modalBody.querySelector('.edit-date-wrap');
  const inputCompletedAt = el.modalBody.querySelector('.edit-task-completed-at');
  const btnSave = el.modalBody.querySelector('.btn-save-task');
  const btnCancel = el.modalBody.querySelector('.btn-cancel-task');
  const btnDelete = el.modalBody.querySelector('.btn-delete-task');

  selectStatus.addEventListener('change', () => {
    const showDate = selectStatus.value === 'done';
    dateWrap.classList.toggle('hidden', !showDate);
    if (showDate && !inputCompletedAt.value) {
      inputCompletedAt.value = getTodayIsoDate();
    }
  });

  attachDefinitionAutocomplete(inputTitle);
  attachDefinitionAutocomplete(inputDesc);
  setTimeout(() => inputTitle.focus(), 30);

  async function saveTask() {
    const newTitle = inputTitle.value.trim();
    if (!newTitle) return;
    const wasDone = task.is_done || task.status === 'done';
    const nowDone = selectStatus.value === 'done';
    if (!wasDone && nowDone) {
      checkAndPlayTaskCompletion(task.id, selectTarget.value === 'week' ? 'week_tasks' : 'today_tasks');
    }
    const assoc = parseAssociationValue(selectAssoc.value);
    btnSave.disabled = true;
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vault: state.currentVault,
          title: newTitle,
          description: combineDescriptionAndSubtasks(inputDesc.value, subtasksEditor.getLines()),
          target: selectTarget.value,
          status: selectStatus.value,
          topic_id: assoc.topic_id,
          project_id: assoc.project_id === null ? '' : assoc.project_id,
          completed_at: nowDone ? (inputCompletedAt.value || getTodayIsoDate()) : null,
          rollover_ttl_weeks: parseTtlValue(selectTtl.value),
          year: state.activeYear,
          week: state.activeWeekNumber
        })
      });
      if (res.ok) {
        closeModal();
        await loadHub();
      }
    } catch (err) {
      console.error('Error guardando tarea:', err);
    } finally {
      btnSave.disabled = false;
    }
  }

  btnSave.addEventListener('click', saveTask);
  btnCancel.addEventListener('click', () => openTaskViewModal(task, reorderType, dayNumber));
  btnDelete.addEventListener('click', async () => {
    if (!confirm(`¿Eliminar la tarea "${task.title}"?`)) return;
    btnDelete.disabled = true;
    try {
      const res = await fetch(`/api/tasks/${task.id}?vault=${encodeURIComponent(state.currentVault || '')}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vault: state.currentVault,
          year: state.activeYear,
          week: state.activeWeekNumber
        })
      });
      if (res.ok) {
        closeModal();
        await loadHub();
      }
    } catch (err) {
      console.error('Error eliminando tarea:', err);
    } finally {
      btnDelete.disabled = false;
    }
  });

  inputTitle.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); saveTask(); }
  });
  inputDesc.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); saveTask(); }
  });
}

function openNoteViewModal(note) {
  const bullets = Array.isArray(note.content) ? note.content : [];
  const bulletsHtml = bullets.length > 0
    ? `<ul class="detail-note-bullets">${bullets.map((b) => `<li>${renderRichInlineText(b)}</li>`).join('')}</ul>`
    : `<div class="detail-empty">Esta nota no tiene viñetas todavía.</div>`;

  const html = `
    <div class="detail-view-panel">
      <div class="detail-meta-row">
        ${note.project_id ? `<span class="task-project-tag">${escapeHtml(note.project_id)}</span>` : '<span></span>'}
        <button type="button" id="btnDetailEditNote" class="btn-detail-edit-subtle" title="Editar nota">${EDIT_ICON_SVG}</button>
      </div>
      <div class="detail-main-title">${escapeHtml(note.title || 'Nota')}</div>
      <div class="detail-section">
        ${bulletsHtml}
      </div>
    </div>
  `;

  openModal('Detalle de Nota', html);

  if (!el.modalBody) return;
  el.modalBody.querySelectorAll('a.inline-def-link').forEach((linkEl) => {
    linkEl.addEventListener('click', (e) => {
      e.preventDefault();
      openExternalUrl(linkEl.href);
    });
  });

  const btnEdit = document.getElementById('btnDetailEditNote');
  if (btnEdit) {
    btnEdit.addEventListener('click', () => {
      openNoteEditModal(note);
    });
  }
}

function openNoteEditModal(note) {
  const fullTitle = note.project_id && note.title && !note.title.includes(note.project_id)
    ? `${note.title} #[${note.project_id}]`
    : (note.title || '');

  openModal('Editar Nota', `
    <div class="edit-form-box">
      <input class="edit-input edit-note-title" type="text" value="${escapeHtml(fullTitle)}" placeholder="Título de la nota (ej: Decisiones #[Proyecto])">
      <textarea class="edit-textarea edit-note-content" rows="5" placeholder="Viñetas (una por línea)...">${escapeHtml((note.content || []).join('\n'))}</textarea>
      <div class="edit-actions-row">
        <div class="edit-actions-left"></div>
        <div class="edit-actions-right">
          <button class="btn-edit-save btn-save-note" type="button">Guardar ✓</button>
          <button class="btn-edit-cancel btn-cancel-note" type="button">Cancelar ✕</button>
          <button class="btn-edit-delete btn-delete-note" title="Eliminar nota" type="button">🗑️</button>
        </div>
      </div>
    </div>
  `);

  if (!el.modalBody) return;
  const inputTitle = el.modalBody.querySelector('.edit-note-title');
  const inputContent = el.modalBody.querySelector('.edit-note-content');
  const btnSave = el.modalBody.querySelector('.btn-save-note');
  const btnCancel = el.modalBody.querySelector('.btn-cancel-note');
  const btnDelete = el.modalBody.querySelector('.btn-delete-note');

  attachDefinitionAutocomplete(inputTitle);
  attachDefinitionAutocomplete(inputContent);
  setTimeout(() => inputTitle.focus(), 30);

  async function saveNote() {
    const rawContent = inputContent.value.trim();
    const bullets = rawContent ? rawContent.split('\n').map((l) => l.trim()).filter((l) => l.length > 0) : [];
    btnSave.disabled = true;
    try {
      const res = await fetch(`/api/notes/${note.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vault: state.currentVault,
          title: inputTitle.value.trim(),
          content: bullets,
          year: state.activeYear,
          week: state.activeWeekNumber
        })
      });
      if (res.ok) {
        closeModal();
        await loadHub();
      }
    } catch (err) {
      console.error('Error guardando nota:', err);
    } finally {
      btnSave.disabled = false;
    }
  }

  btnSave.addEventListener('click', saveNote);
  btnCancel.addEventListener('click', () => openNoteViewModal(note));
  btnDelete.addEventListener('click', async () => {
    if (!confirm(`¿Eliminar la nota "${note.title || note.id}"?`)) return;
    btnDelete.disabled = true;
    try {
      const res = await fetch(`/api/notes/${note.id}?vault=${encodeURIComponent(state.currentVault || '')}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vault: state.currentVault,
          year: state.activeYear,
          week: state.activeWeekNumber
        })
      });
      if (res.ok) {
        closeModal();
        await loadHub();
      }
    } catch (err) {
      console.error('Error eliminando nota:', err);
    } finally {
      btnDelete.disabled = false;
    }
  });

  inputTitle.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); saveNote(); }
  });
  inputContent.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); saveNote(); }
  });
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Menú Hamburguesa Declarativo (Acciones CLI en Web Hub)
// ---------------------------------------------------------------------------
let lastRenderedMenuJson = '';

function openHamburgerMenu() {
  if (el.hamburgerDrawer) el.hamburgerDrawer.style.display = 'flex';
  if (el.hamburgerBackdrop) el.hamburgerBackdrop.style.display = 'block';
  if (el.btnHamburger) el.btnHamburger.setAttribute('aria-expanded', 'true');
}

function closeHamburgerMenu() {
  if (el.hamburgerDrawer) el.hamburgerDrawer.style.display = 'none';
  if (el.hamburgerBackdrop) el.hamburgerBackdrop.style.display = 'none';
  if (el.btnHamburger) el.btnHamburger.setAttribute('aria-expanded', 'false');
}

const MENU_COMMAND_META = {
  next_weekly: { desc: 'Crea la siguiente semana arrastrando pendientes e inyectando recurrentes', action: 'Crear →' },
  switch_week: { desc: 'Navega a cualquier otra bitácora semanal disponible en el vault', action: 'Cambiar →' },
  add_extra_day: { desc: 'Añade un día extra o de guardia/intervención a la semana actual', action: 'Añadir →' },
  sync_current_week: { desc: 'Reconcilia cambios entre el archivo .md y las tablas YAML de esta semana', action: 'Sincronizar ↻' },
  sync_all_weeks: { desc: 'Escanea e importa todas las bitácoras semanales del vault hacia YAML', action: 'Ejecutar ↻' },
  apply_recurring: { desc: 'Inyecta las tareas y reuniones recurrentes correspondientes a esta semana', action: 'Inyectar ⚡' },
  manage_recurring: { desc: 'Configura tus reuniones fijas (L-V) y tareas periódicas', action: 'Gestionar →' },
  apply_calendar: { desc: 'Reaplica el patrón de oficina/teletrabajo, festivos y vacaciones', action: 'Aplicar 📆' },
  projects_overview: { desc: 'Consulta métricas globales por proyecto y da de alta nuevos proyectos', action: 'Abrir →' },
  backlog_manager: { desc: 'Explora tareas pendientes sin fecha y agéndalas en tu semana', action: 'Abrir →' },
  ideas_manager: { desc: 'Captura y clasifica ideas de mejora asociadas a tus proyectos', action: 'Abrir →' },
  schedule_week_to_today: { desc: 'Pasa tareas pendientes de la semana directamente al día activo', action: 'Agendar →' },
  consolidate_month: { desc: 'Genera el resumen ejecutivo mensual ([YYYY][MM].md)', action: 'Consolidar →' },
  consolidate_year: { desc: 'Genera el resumen ejecutivo anual ([YYYY].md)', action: 'Consolidar →' },
  pomodoro_timer: { desc: 'Abre el temporizador Pomodoro flotante vinculado a tus tareas', action: 'Iniciar 🍅' },
  pomodoro_focus: { desc: 'Abre el temporizador Pomodoro flotante vinculado a tus tareas', action: 'Iniciar 🍅' },
  work_calendar: { desc: 'Edita tu patrón semanal (L-V), días festivos y vacaciones', action: 'Configurar →' },
  github_settings: { desc: 'Configura tu repositorio, token PAT y vaults remotos', action: 'Configurar ☁️' },
  toggle_all_sections: { desc: 'Expande o colapsa todas las secciones del Hub de un vistazo', action: 'Alternar ↕️' }
};

const MENU_GROUP_SUBTITLES = {
  bitacoras: 'Creación y navegación de bitácoras semanales',
  sync_recurring: 'Sincronización Markdown ↔ YAML y tareas periódicas',
  projects_backlog: 'Gestión de proyectos, backlog e ideas',
  consolidation: 'Resúmenes ejecutivos mensuales y anuales',
  tools: 'Utilidades de productividad y calendario laboral'
};

function splitLeadingEmoji(text, fallbackEmoji = '⚙️') {
  const str = String(text || '').trim();
  const match = str.match(/^(\S+)\s+(.*)$/);
  if (match && /[^\w\sÁÉÍÓÚáéíóúñÑ]/.test(match[1])) {
    return { icon: match[1], label: match[2].trim() };
  }
  return { icon: fallbackEmoji, label: str };
}

function renderHamburgerMenu(groups) {
  if (!el.hamburgerMenuContent) return;
  const validGroups = Array.isArray(groups) && groups.length > 0 ? groups : [];
  lastRenderedMenuJson = JSON.stringify(validGroups);

  let current = loadVisualSettings();
  const sectionLabels = [
    { id: 'today-tasks', label: 'Tareas de Hoy', desc: 'Panel principal de tareas del día activo', icon: '📋' },
    { id: 'week-topics', label: 'Topics de la Semana', desc: 'Frentes y objetivos semanales por proyecto', icon: '🎯' },
    { id: 'week-tasks', label: 'Tareas de la Semana', desc: 'Pendientes semanales sin día fijo asignado', icon: '⏳' },
    { id: 'week-notes', label: 'Notas de la Semana', desc: 'Apuntes y acuerdos registrados en la semana', icon: '📝' },
    { id: 'week-definitions', label: 'Definiciones y Enlaces', desc: 'Tickets Jira y referencias rápidas', icon: '🎫' }
  ];

  const colorsHtml = sectionLabels.map((s) => {
    const hex = current.sectionColors[s.id] || '#3b82f6';
    return `
      <div class="vs-setting-row">
        <div class="vs-setting-info">
          <div class="vs-setting-name">${s.icon} ${s.label}</div>
          <div class="vs-setting-desc">${s.desc}</div>
        </div>
        <label class="vs-color-pill" title="Elegir color">
          <span class="vs-color-hex" data-sec-hex="${s.id}">${escapeHtml(hex)}</span>
          <input type="color" class="vs-color-input" data-sec-color="${s.id}" value="${escapeHtml(hex)}">
        </label>
      </div>
    `;
  }).join('');

  const soundOn = isSoundEnabled();

  const navButtonsHtml = validGroups.map((g, idx) => {
    const parsed = splitLeadingEmoji(g.label, '📁');
    return `
      <button type="button" class="vs-nav-item ${idx === 0 ? 'active' : ''}" data-menu-tab="grp-${escapeHtml(g.id)}" role="tab" aria-selected="${idx === 0 ? 'true' : 'false'}">
        <span class="vs-nav-icon">${escapeHtml(parsed.icon)}</span>
        <span>${escapeHtml(parsed.label)}</span>
      </button>
    `;
  }).join('');

  const groupPanesHtml = validGroups.map((g, idx) => {
    const parsedGroup = splitLeadingEmoji(g.label, '📁');
    const sub = MENU_GROUP_SUBTITLES[g.id] || 'Acciones y herramientas del sistema';
    const itemsHtml = (g.items || [])
      .filter((item) => item.command !== 'set_weight')
      .map((item) => {
        const parsedItem = splitLeadingEmoji(item.label, '▸');
        const meta = MENU_COMMAND_META[item.command] || { desc: 'Ejecutar acción en el vault activo', action: 'Abrir →' };
        return `
          <div class="vs-setting-row vs-action-row" data-command="${escapeHtml(item.command)}" role="button" tabindex="0">
            <div class="vs-setting-info">
              <div class="vs-setting-name">${escapeHtml(parsedItem.icon)} ${escapeHtml(parsedItem.label)}</div>
              <div class="vs-setting-desc">${escapeHtml(meta.desc)}</div>
            </div>
            <span class="vs-action-pill">${escapeHtml(meta.action)}</span>
          </div>
        `;
      }).join('');

    return `
      <div class="vs-tab-pane ${idx === 0 ? 'active' : ''}" data-menu-pane="grp-${escapeHtml(g.id)}">
        <div class="vs-pane-header">
          <div class="vs-pane-title">${escapeHtml(parsedGroup.icon)} ${escapeHtml(parsedGroup.label)}</div>
          <div class="vs-pane-sub">${escapeHtml(sub)}</div>
        </div>
        <div class="vs-actions-list">
          ${itemsHtml}
        </div>
      </div>
    `;
  }).join('');

  const defaultVisualActive = validGroups.length === 0 ? 'active' : '';

  el.hamburgerMenuContent.innerHTML = `
    <div class="vs-shell menu-unified-shell">
      <aside class="vs-sidebar" role="tablist" aria-label="Secciones del menú">
        ${navButtonsHtml}
        <div class="vs-nav-divider">Apariencia y App</div>
        <button type="button" class="vs-nav-item ${defaultVisualActive}" data-menu-tab="vs-spacing" role="tab" aria-selected="${validGroups.length === 0 ? 'true' : 'false'}">
          <span class="vs-nav-icon">📐</span>
          <span>Espaciado</span>
        </button>
        <button type="button" class="vs-nav-item" data-menu-tab="vs-colors" role="tab" aria-selected="false">
          <span class="vs-nav-icon">🎨</span>
          <span>Colores</span>
        </button>
        <button type="button" class="vs-nav-item" data-menu-tab="vs-general" role="tab" aria-selected="false">
          <span class="vs-nav-icon">🔊</span>
          <span>Sonido</span>
        </button>
      </aside>

      <div class="vs-content">
        ${groupPanesHtml}

        <div class="vs-tab-pane ${defaultVisualActive}" data-menu-pane="vs-spacing">
          <div class="vs-pane-header">
            <div class="vs-pane-title">📐 Densidad y Espaciado</div>
            <div class="vs-pane-sub">Ajusta los márgenes en tiempo real sobre el Hub</div>
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Separación entre secciones</div>
                <div class="vs-setting-desc">Espacio vertical entre los paneles principales</div>
              </div>
              <span id="drawerValSectionGap" class="vs-value-pill">${current.sectionGap}px</span>
            </div>
            <input id="drawerSectionGap" class="vs-range" type="range" min="0" max="24" step="1" value="${current.sectionGap}">
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Separación entre elementos</div>
                <div class="vs-setting-desc">Distancia entre tarjetas dentro de cada sección</div>
              </div>
              <span id="drawerValItemGap" class="vs-value-pill">${current.itemGap}px</span>
            </div>
            <input id="drawerItemGap" class="vs-range" type="range" min="0" max="12" step="1" value="${current.itemGap}">
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Padding vertical en tarjetas</div>
                <div class="vs-setting-desc">Relleno interior arriba y abajo de cada elemento</div>
              </div>
              <span id="drawerValItemPadY" class="vs-value-pill">${current.itemPadY}px</span>
            </div>
            <input id="drawerItemPadY" class="vs-range" type="range" min="1" max="12" step="1" value="${current.itemPadY}">
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Tamaño de títulos de sección</div>
                <div class="vs-setting-desc">Tamaño de letra de las cabeceras (Topics, Tareas, Notas...)</div>
              </div>
              <span id="drawerValSecTitleSize" class="vs-value-pill">${current.sectionTitleSize}px</span>
            </div>
            <input id="drawerSecTitleSize" class="vs-range" type="range" min="13" max="24" step="1" value="${current.sectionTitleSize}">
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Padding vertical en títulos de sección</div>
                <div class="vs-setting-desc">Altura de la cabecera de cada panel</div>
              </div>
              <span id="drawerValSecTitlePadY" class="vs-value-pill">${current.sectionTitlePadY}px</span>
            </div>
            <input id="drawerSecTitlePadY" class="vs-range" type="range" min="0" max="14" step="1" value="${current.sectionTitlePadY}">
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Tamaño de letra en elementos</div>
                <div class="vs-setting-desc">Tamaño de los títulos de tareas, topics y notas</div>
              </div>
              <span id="drawerValItemTitleSize" class="vs-value-pill">${current.itemTitleSize}px</span>
            </div>
            <input id="drawerItemTitleSize" class="vs-range" type="range" min="11" max="20" step="1" value="${current.itemTitleSize}">
          </div>

          <div class="vs-inline-reset-row">
            <button id="btnDrawerResetSpacing" class="btn-edit-cancel" type="button">↺ Restaurar valores por defecto</button>
          </div>
        </div>

        <div class="vs-tab-pane" data-menu-pane="vs-colors">
          <div class="vs-pane-header">
            <div class="vs-pane-title">🎨 Colores de Secciones</div>
            <div class="vs-pane-sub">Tintes sutiles translúcidos para distinguir cada bloque</div>
          </div>

          <div class="vs-setting-row vs-setting-row-col">
            <div class="vs-setting-top">
              <div class="vs-setting-info">
                <div class="vs-setting-name">Intensidad del tinte</div>
                <div class="vs-setting-desc">Opacidad del degradado de fondo (0% = neutro)</div>
              </div>
              <span id="drawerValTint" class="vs-value-pill">${current.tintIntensity}%</span>
            </div>
            <input id="drawerTintIntensity" class="vs-range" type="range" min="0" max="25" step="1" value="${current.tintIntensity}">
          </div>

          <div class="vs-colors-list">
            ${colorsHtml}
          </div>

          <div class="vs-inline-reset-row">
            <button id="btnDrawerResetColors" class="btn-edit-cancel" type="button">↺ Restaurar colores por defecto</button>
          </div>
        </div>

        <div class="vs-tab-pane" data-menu-pane="vs-general">
          <div class="vs-pane-header">
            <div class="vs-pane-title">🔊 Sonido y General</div>
            <div class="vs-pane-sub">Comportamiento local de la aplicación</div>
          </div>

          <div class="vs-setting-row">
            <div class="vs-setting-info">
              <div class="vs-setting-name">Efectos de sonido</div>
              <div class="vs-setting-desc">Sonido sutil al completar tareas</div>
            </div>
            <button id="drawerSoundToggleBtn" type="button" class="vs-toggle-btn ${soundOn ? 'active' : ''}">
              ${soundOn ? '🔊 Activado' : '🔇 Silenciado'}
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  // Cambio de categoría en el sidebar del menú
  el.hamburgerMenuContent.querySelectorAll('.vs-nav-item').forEach((navBtn) => {
    navBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = navBtn.dataset.menuTab;
      el.hamburgerMenuContent.querySelectorAll('.vs-nav-item').forEach((b) => {
        const isAct = b.dataset.menuTab === target;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      el.hamburgerMenuContent.querySelectorAll('.vs-tab-pane').forEach((pane) => {
        pane.classList.toggle('active', pane.dataset.menuPane === target);
      });
    });
  });

  // Ejecución de comandos de Brackets
  el.hamburgerMenuContent.querySelectorAll('.vs-action-row').forEach((row) => {
    const runCmd = (e) => {
      e.stopPropagation();
      const cmd = row.dataset.command;
      closeHamburgerMenu();
      executeMenuCommand(cmd);
    };
    row.addEventListener('click', runCmd);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        runCmd(e);
      }
    });
  });

  // Controles de espaciado y colores integrados en el menú
  const sGap = document.getElementById('drawerSectionGap');
  const iGap = document.getElementById('drawerItemGap');
  const iPad = document.getElementById('drawerItemPadY');
  const stSize = document.getElementById('drawerSecTitleSize');
  const stPad = document.getElementById('drawerSecTitlePadY');
  const itSize = document.getElementById('drawerItemTitleSize');
  const tint = document.getElementById('drawerTintIntensity');

  const syncDrawerVisuals = () => {
    current.sectionGap = parseInt(sGap.value, 10);
    current.itemGap = parseInt(iGap.value, 10);
    current.itemPadY = parseInt(iPad.value, 10);
    current.sectionTitleSize = parseInt(stSize.value, 10);
    current.sectionTitlePadY = parseInt(stPad.value, 10);
    current.itemTitleSize = parseInt(itSize.value, 10);
    current.tintIntensity = parseInt(tint.value, 10);
    document.getElementById('drawerValSectionGap').textContent = `${current.sectionGap}px`;
    document.getElementById('drawerValItemGap').textContent = `${current.itemGap}px`;
    document.getElementById('drawerValItemPadY').textContent = `${current.itemPadY}px`;
    document.getElementById('drawerValSecTitleSize').textContent = `${current.sectionTitleSize}px`;
    document.getElementById('drawerValSecTitlePadY').textContent = `${current.sectionTitlePadY}px`;
    document.getElementById('drawerValItemTitleSize').textContent = `${current.itemTitleSize}px`;
    document.getElementById('drawerValTint').textContent = `${current.tintIntensity}%`;
    applyVisualSettings(current);
    saveVisualSettings(current);
  };

  [sGap, iGap, iPad, stSize, stPad, itSize, tint].forEach((inp) => {
    if (inp) inp.addEventListener('input', syncDrawerVisuals);
  });

  el.hamburgerMenuContent.querySelectorAll('.vs-color-input').forEach((colorInput) => {
    colorInput.addEventListener('input', () => {
      const secId = colorInput.dataset.secColor;
      current.sectionColors[secId] = colorInput.value;
      const hexSpan = el.hamburgerMenuContent.querySelector(`[data-sec-hex="${secId}"]`);
      if (hexSpan) hexSpan.textContent = colorInput.value;
      applyVisualSettings(current);
      saveVisualSettings(current);
    });
  });

  const resetAllVisuals = () => {
    current = JSON.parse(JSON.stringify(DEFAULT_VISUAL_SETTINGS));
    if (sGap) sGap.value = current.sectionGap;
    if (iGap) iGap.value = current.itemGap;
    if (iPad) iPad.value = current.itemPadY;
    if (stSize) stSize.value = current.sectionTitleSize;
    if (stPad) stPad.value = current.sectionTitlePadY;
    if (itSize) itSize.value = current.itemTitleSize;
    if (tint) tint.value = current.tintIntensity;
    el.hamburgerMenuContent.querySelectorAll('.vs-color-input').forEach((ci) => {
      const val = current.sectionColors[ci.dataset.secColor] || '#3b82f6';
      ci.value = val;
      const hexSpan = el.hamburgerMenuContent.querySelector(`[data-sec-hex="${ci.dataset.secColor}"]`);
      if (hexSpan) hexSpan.textContent = val;
    });
    syncDrawerVisuals();
    showToast('Ajustes visuales restaurados', 'info');
  };

  const btnResetSpacing = document.getElementById('btnDrawerResetSpacing');
  const btnResetColors = document.getElementById('btnDrawerResetColors');
  if (btnResetSpacing) btnResetSpacing.addEventListener('click', resetAllVisuals);
  if (btnResetColors) btnResetColors.addEventListener('click', resetAllVisuals);

  const drawerSoundBtn = document.getElementById('drawerSoundToggleBtn');
  if (drawerSoundBtn) {
    drawerSoundBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextState = !isSoundEnabled();
      setSoundEnabled(nextState);
      updateSoundToggleButton();
      drawerSoundBtn.classList.toggle('active', nextState);
      drawerSoundBtn.textContent = nextState ? '🔊 Activado' : '🔇 Silenciado';
      if (nextState) playTaskDoneSound();
    });
  }
}

// Alias para compatibilidad
function renderTopMenuBar(groups) {
  renderHamburgerMenu(groups);
}

async function navigateAdjacentWeek(offsetIndex) {
  const weeks = (state.hubData && state.hubData.available_weeks) ? state.hubData.available_weeks : [];
  if (!weeks.length || !state.hubData || !state.hubData.week) return;
  const curKey = `${state.hubData.week.year}-W${String(state.hubData.week.week_number).padStart(2, '0')}`;
  const curIdx = weeks.findIndex((w) => w.key === curKey);
  const targetIdx = curIdx + offsetIndex;
  if (targetIdx >= 0 && targetIdx < weeks.length) {
    const target = weeks[targetIdx];
    state.activeYear = target.year;
    state.activeWeekNumber = target.week_number;
    state.activeDayNumber = null;
    await loadHub();
    showToast(`Semana ${target.week_number} (${target.year}) cargada`, 'info');
  }
}

async function executeMenuCommand(command) {
  switch (command) {
    case 'next_weekly':
      return openNextWeeklyModal();
    case 'switch_week':
      return openSwitchWeekModal();
    case 'add_extra_day':
      return openAddExtraDayModal();
    case 'set_weight':
      return openSetWeightModal();
    case 'sync_current_week':
      return runSyncCurrentWeek();
    case 'sync_all_weeks':
      return runSyncAllWeeks();
    case 'apply_recurring':
      return runApplyRecurring();
    case 'manage_recurring':
      return openManageRecurringModal();
    case 'apply_calendar':
      return runApplyCalendar();
    case 'projects_overview':
      return openProjectsOverviewModal();
    case 'backlog_manager':
      return openBacklogManagerModal();
    case 'ideas_manager':
      return openIdeasManagerModal();
    case 'schedule_week_to_today':
      return openScheduleWeekToTodayModal();
    case 'consolidate_month':
      return openConsolidateMonthModal();
    case 'consolidate_year':
      return openConsolidateYearModal();
    case 'pomodoro_timer':
      return togglePomodoroWidget(true);
    case 'work_calendar':
      return openWorkCalendarModal();
    case 'toggle_all_sections':
      return toggleAllCollapsibleSections();
    default:
      showToast(`Comando no reconocido: ${command}`, 'error');
  }
}

// ---------------------------------------------------------------------------
// Implementación de Comandos y Modales CLI
// ---------------------------------------------------------------------------
function openNextWeeklyModal() {
  const curWeight = (state.hubData && state.hubData.week && state.hubData.week.weight) ? state.hubData.week.weight : '';
  openModal('➕ Crear Siguiente Bitácora Semanal', `
    <p style="color:var(--text-muted);">
      Genera automáticamente la siguiente semana ISO, arrastra las tareas pendientes de la semana actual (aplicando la regla de 2 semanas hacia el Backlog), asigna ubicaciones según tu calendario laboral e inyecta las tareas recurrentes activas.
    </p>
    <div class="modal-form-row">
      <input id="modalNextWeekWeight" class="edit-input" style="flex:1;" type="number" step="0.1" placeholder="Peso semanal opcional en kg (ej: 81.5)" value="${escapeHtml(String(curWeight))}">
      <button id="btnConfirmNextWeek" class="btn-edit-save" type="button">Crear Semana ➔</button>
    </div>
  `);

  const btn = document.getElementById('btnConfirmNextWeek');
  const inputWeight = document.getElementById('modalNextWeekWeight');
  if (btn) {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const wVal = inputWeight && inputWeight.value.trim() ? parseFloat(inputWeight.value.trim()) : null;
        const res = await fetch('/api/weeks/next', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vault: state.currentVault, weight: wVal })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          closeModal();
          state.activeYear = data.year;
          state.activeWeekNumber = data.week_number;
          state.activeDayNumber = null;
          await loadHub();
          playTaskDoneSound();
          showToast(`Creada Semana ${data.week_number} (${data.rolled_tasks} arrastradas, ${data.injected_recurring} recurrentes)`, 'success');
        } else {
          showToast(data.error || 'Error creando semana', 'error');
        }
      } catch (err) {
        showToast('Error de red al crear semana', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }
}

async function openSwitchWeekModal() {
  openModal('🗓️ Cambiar / Navegar Semana', `<div style="color:var(--text-muted);">Cargando semanas...</div>`);
  try {
    const res = await fetch(`/api/weeks?vault=${encodeURIComponent(state.currentVault || '')}`);
    const data = await res.json();
    const weeks = data.weeks || [];
    const curKey = state.hubData && state.hubData.week
      ? `${state.hubData.week.year}-W${String(state.hubData.week.week_number).padStart(2, '0')}`
      : '';

    let listHtml = weeks.map((w) => {
      const isCurrent = w.key === curKey;
      return `
        <div class="modal-list-item" style="${isCurrent ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
          <div>
            <strong>🗓️ Semana ${w.week_number} (${w.year})</strong>
            <span style="color:var(--text-dim);font-size:0.78rem;margin-left:8px;">${escapeHtml(w.file || w.key)}</span>
          </div>
          <button type="button" class="btn-edit-save btn-select-week" data-year="${w.year}" data-week="${w.week_number}">
            ${isCurrent ? 'Activa ✓' : 'Abrir'}
          </button>
        </div>
      `;
    }).join('');

    if (!listHtml) {
      listHtml = `<div class="empty-state">No hay semanas registradas en este vault.</div>`;
    }

    el.modalBody.innerHTML = `
      <div class="modal-section-title">Semanas disponibles en ${escapeHtml(state.currentVault || '')} (${weeks.length})</div>
      <div class="modal-list">${listHtml}</div>
    `;

    el.modalBody.querySelectorAll('.btn-select-week').forEach((b) => {
      b.addEventListener('click', async () => {
        state.activeYear = parseInt(b.dataset.year, 10);
        state.activeWeekNumber = parseInt(b.dataset.week, 10);
        state.activeDayNumber = null;
        closeModal();
        await loadHub();
        showToast(`Semana ${state.activeWeekNumber} (${state.activeYear}) abierta`, 'info');
      });
    });
  } catch (err) {
    el.modalBody.innerHTML = `<div class="empty-state">Error cargando lista de semanas.</div>`;
  }
}

function openAddExtraDayModal() {
  const now = new Date();
  openModal('🛠️ Añadir Día Extra / Intervención', `
    <p style="color:var(--text-muted);">
      Añade un día adicional (ej. Sábado o Domingo de guardia o intervención) a la bitácora semanal activa.
    </p>
    <div class="modal-form-row">
      <input id="modalExtraDayNum" class="edit-input" style="flex:0 0 110px;" type="number" min="1" max="31" value="${now.getDate()}" placeholder="Día (1-31)">
      <select id="modalExtraDayEmoji" class="edit-select" style="flex:0 0 150px;">
        <option value="🛠️">🛠️ Intervención</option>
        <option value="🏠">🏠 Casa / Remoto</option>
        <option value="🚗">🚗 Oficina</option>
        <option value="🏖️">🏖️ Festivo / Libre</option>
      </select>
      <input id="modalExtraDayNote" class="edit-input" style="flex:1;" type="text" value="Intervención" placeholder="Nota opcional (ej: Guardia)">
    </div>
    <div style="display:flex;justify-content:flex-end;margin-top:6px;">
      <button id="btnConfirmExtraDay" class="btn-edit-save" type="button">Añadir Día ✓</button>
    </div>
  `);

  const btn = document.getElementById('btnConfirmExtraDay');
  if (btn) {
    btn.addEventListener('click', async () => {
      const dayNum = parseInt(document.getElementById('modalExtraDayNum').value, 10);
      const emoji = document.getElementById('modalExtraDayEmoji').value;
      const note = document.getElementById('modalExtraDayNote').value.trim();
      if (!dayNum || dayNum < 1 || dayNum > 31) {
        showToast('Introduce un día válido entre 1 y 31', 'error');
        return;
      }
      btn.disabled = true;
      try {
        const res = await fetch('/api/weeks/extra-day', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            day_number: dayNum,
            emoji: emoji,
            note: note || null,
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        if (res.ok) {
          closeModal();
          state.activeDayNumber = dayNum;
          await loadHub();
          showToast(`Día ${dayNum} añadido a la semana`, 'success');
        }
      } catch (err) {
        showToast('Error añadiendo día extra', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }
}

function openSetWeightModal() {
  const curWeight = (state.hubData && state.hubData.week && state.hubData.week.weight) ? state.hubData.week.weight : '';
  openModal('⚖️ Registrar Peso Semanal (kg)', `
    <div class="modal-form-row">
      <input id="modalWeightInput" class="edit-input" style="flex:1;" type="number" step="0.1" value="${escapeHtml(String(curWeight))}" placeholder="Ej: 81.4 (dejar vacío para borrar)">
      <button id="btnSaveWeight" class="btn-edit-save" type="button">Guardar ✓</button>
    </div>
  `);

  const input = document.getElementById('modalWeightInput');
  const btn = document.getElementById('btnSaveWeight');
  if (input) input.focus();
  if (btn) {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const res = await fetch('/api/weeks/weight', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            weight: input ? input.value.trim() : null,
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          closeModal();
          await loadHub();
          showToast(data.weight ? `Peso actualizado: ${data.weight} kg` : 'Peso semanal eliminado', 'success');
        } else {
          showToast(data.error || 'Valor inválido', 'error');
        }
      } catch (err) {
        showToast('Error guardando peso', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }
}

async function runSyncCurrentWeek() {
  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vault: state.currentVault,
        year: state.activeYear,
        week: state.activeWeekNumber
      })
    });
    const data = await res.json();
    if (data.status === 'ok') {
      await loadHub();
      showToast(`Sincronizada ${data.file || 'semana activa'}`, 'success');
    } else {
      showToast(data.message || 'No se pudo sincronizar', 'error');
    }
  } catch (err) {
    showToast('Error al sincronizar semana actual', 'error');
  }
}

async function runSyncAllWeeks() {
  showToast('Sincronizando todas las bitácoras del vault...', 'info');
  try {
    const res = await fetch('/api/sync/all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vault: state.currentVault })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      await loadHub();
      showToast(`Sincronizadas ${data.count} bitácoras semanales`, 'success');
    }
  } catch (err) {
    showToast('Error al sincronizar todas las semanas', 'error');
  }
}

async function runApplyRecurring() {
  try {
    const res = await fetch('/api/recurring/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vault: state.currentVault,
        year: state.activeYear,
        week: state.activeWeekNumber
      })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      await loadHub();
      showToast(`Inyectadas ${data.injected} tareas recurrentes en la semana`, 'success');
    }
  } catch (err) {
    showToast('Error inyectando tareas recurrentes', 'error');
  }
}

async function runApplyCalendar() {
  try {
    const res = await fetch('/api/calendar/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vault: state.currentVault,
        year: state.activeYear,
        week: state.activeWeekNumber
      })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      await loadHub();
      showToast(data.changed ? 'Calendario laboral aplicado a la semana' : 'El calendario ya estaba al día', 'success');
    }
  } catch (err) {
    showToast('Error aplicando calendario laboral', 'error');
  }
}

async function openManageRecurringModal() {
  openModal('🔁 Gestionar Tareas Recurrentes y Reuniones', `<div>Cargando recurrencias...</div>`);
  try {
    const res = await fetch(`/api/recurring?vault=${encodeURIComponent(state.currentVault || '')}`);
    const data = await res.json();
    const list = data.recurring_tasks || [];
    const dayLabels = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

    const itemsHtml = list.map((r) => {
      let schedDesc = 'Semanal (sin día fijo)';
      if (r.recurrence_type === 'weekly_days') {
        const daysStr = (r.days_of_week || []).map((d) => dayLabels[d] || d).join(', ');
        schedDesc = `Días: ${daysStr || 'Ninguno'}`;
      } else if (r.recurrence_type === 'interval_weeks') {
        schedDesc = `Cada ${r.interval_weeks} sem (${dayLabels[r.day_of_week] || 'V'})`;
      }
      return `
        <div class="modal-list-item" style="${r.active ? '' : 'opacity:0.55;'}">
          <div style="flex:1;min-width:0;">
            <div>
              <span>${r.premoji || '🔄'}</span>
              <strong>${escapeHtml(r.title)}</strong>
              ${r.project_id ? `<span class="task-project-tag">${escapeHtml(r.project_id)}</span>` : ''}
            </div>
            <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(schedDesc)} • ${r.active ? '🟢 Activa' : '⏸️ Pausada'}</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn-edit-cancel btn-toggle-rec" data-id="${r.id}">${r.active ? '⏸️' : '▶️'}</button>
            <button type="button" class="btn-edit-delete btn-del-rec" data-id="${r.id}">🗑️</button>
          </div>
        </div>
      `;
    }).join('');

    el.modalBody.innerHTML = `
      <div class="modal-section-title">Nueva Tarea / Reunión Recurrente</div>
      <div class="edit-form-box" style="background:var(--bg-card);padding:10px;border-radius:var(--radius-md);border:1px solid var(--border);">
        <input id="recTitleInput" class="edit-input" type="text" placeholder="Título (ej: Reunión: Daily Sync #[PROYECTO])">
        <div class="modal-form-row">
          <select id="recTypeSelect" class="edit-select" style="flex:1;">
            <option value="weekly_days">📅 Días fijos de la semana</option>
            <option value="interval_weeks">⏱️ Cada N semanas</option>
            <option value="week_tasks">⏳ Tarea general de la semana</option>
          </select>
          <input id="recIntervalInput" class="edit-input" style="width:90px;display:none;" type="number" min="1" max="52" value="2" title="Intervalo de semanas">
        </div>
        <div id="recDaysRow" class="weekday-pills">
          ${dayLabels.map((lbl, idx) => `<button type="button" class="weekday-pill ${idx === 0 ? 'active' : ''}" data-day="${idx}">${lbl}</button>`).join('')}
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button id="btnCreateRec" class="btn-edit-save" type="button">➕ Crear e Inyectar</button>
        </div>
      </div>
      <div class="modal-section-title">Definiciones registradas (${list.length})</div>
      <div class="modal-list">${itemsHtml || '<div class="empty-state">No hay tareas recurrentes definidas.</div>'}</div>
    `;

    // Eventos de selección de días
    const recTypeSelect = document.getElementById('recTypeSelect');
    const recIntervalInput = document.getElementById('recIntervalInput');
    const recDaysRow = document.getElementById('recDaysRow');

    recTypeSelect.addEventListener('change', () => {
      const val = recTypeSelect.value;
      recIntervalInput.style.display = val === 'interval_weeks' ? 'block' : 'none';
      recDaysRow.style.display = val === 'week_tasks' ? 'none' : 'flex';
    });

    el.modalBody.querySelectorAll('.weekday-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        if (recTypeSelect.value === 'interval_weeks') {
          el.modalBody.querySelectorAll('.weekday-pill').forEach((p) => p.classList.remove('active'));
          pill.classList.add('active');
        } else {
          pill.classList.toggle('active');
        }
      });
    });

    document.getElementById('btnCreateRec').addEventListener('click', async () => {
      const title = document.getElementById('recTitleInput').value.trim();
      if (!title) return;
      const rtype = recTypeSelect.value;
      const selectedDays = Array.from(el.modalBody.querySelectorAll('.weekday-pill.active')).map((p) => parseInt(p.dataset.day, 10));
      const resCreate = await fetch('/api/recurring', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vault: state.currentVault,
          title: title,
          recurrence_type: rtype,
          days_of_week: selectedDays,
          interval_weeks: parseInt(recIntervalInput.value, 10) || 1,
          day_of_week: selectedDays[0] ?? 4,
          year: state.activeYear,
          week: state.activeWeekNumber
        })
      });
      if (resCreate.ok) {
        await loadHub();
        openManageRecurringModal();
        showToast('Tarea recurrente creada e inyectada', 'success');
      }
    });

    el.modalBody.querySelectorAll('.btn-toggle-rec').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await fetch(`/api/recurring/${encodeURIComponent(btn.dataset.id)}/toggle`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vault: state.currentVault })
        });
        openManageRecurringModal();
      });
    });

    el.modalBody.querySelectorAll('.btn-del-rec').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('¿Eliminar esta definición recurrente?')) return;
        await fetch(`/api/recurring/${encodeURIComponent(btn.dataset.id)}?vault=${encodeURIComponent(state.currentVault || '')}`, {
          method: 'DELETE'
        });
        openManageRecurringModal();
      });
    });
  } catch (err) {
    el.modalBody.innerHTML = `<div class="empty-state">Error cargando tareas recurrentes.</div>`;
  }
}

async function openProjectsOverviewModal(activeFilter = 'all') {
  openModal('📊 Estado Global de Proyectos y Métricas', `<div>Calculando métricas...</div>`);
  try {
    const res = await fetch(`/api/projects?vault=${encodeURIComponent(state.currentVault || '')}`);
    const data = await res.json();
    const allProjects = data.projects || [];
    const normStatus = (st) => {
      const s = String(st || 'active').toLowerCase();
      if (s === 'resolved' || s === 'completed' || s === 'done') return 'resolved';
      if (s === 'inactive' || s === 'paused' || s === 'archived') return 'inactive';
      return 'active';
    };

    const counts = {
      all: allProjects.length,
      active: allProjects.filter((p) => normStatus(p.status) === 'active').length,
      inactive: allProjects.filter((p) => normStatus(p.status) === 'inactive').length,
      resolved: allProjects.filter((p) => normStatus(p.status) === 'resolved').length
    };

    const renderList = (filterVal) => {
      const filtered = filterVal === 'all'
        ? allProjects
        : allProjects.filter((p) => normStatus(p.status) === filterVal);

      const projRows = filtered.map((p) => {
        const s = p.stats || {};
        const st = normStatus(p.status);
        return `
          <div class="modal-list-item proj-card-${st}" style="flex-direction:column;align-items:stretch;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="min-width:0;flex:1;">
                <strong>📁 ${escapeHtml(p.id)}</strong>
                <span style="color:var(--text-muted);font-size:0.8rem;margin-left:6px;">${escapeHtml(p.name || '')}</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <select class="edit-select proj-status-select" data-id="${escapeHtml(p.id)}" title="Estado del proyecto">
                  <option value="active" ${st === 'active' ? 'selected' : ''}>🟢 Activo</option>
                  <option value="inactive" ${st === 'inactive' ? 'selected' : ''}>⏸️ Inactivo</option>
                  <option value="resolved" ${st === 'resolved' ? 'selected' : ''}>✅ Resuelto</option>
                </select>
                <span style="font-family:var(--font-mono);font-size:0.8rem;font-weight:700;color:var(--success);">${s.completion_rate ?? p.progress_pct ?? 0}%</span>
              </div>
            </div>
            <div class="progress-bar-track">
              <div class="progress-bar-fill" style="width:${Math.min(100, s.completion_rate ?? p.progress_pct ?? 0)}%;"></div>
            </div>
            <div style="display:flex;gap:12px;font-size:0.75rem;color:var(--text-muted);margin-top:4px;flex-wrap:wrap;">
              <span>✅ Hechas: ${s.done_tasks ?? p.done_tasks ?? 0}</span>
              <span>⏳ Pendientes: ${s.pending_tasks ?? p.pending_tasks ?? 0}</span>
              <span>🗂️ En Backlog: ${s.backlog_tasks ?? p.backlog_count ?? 0}</span>
              <span>💡 Ideas: ${s.total_ideas ?? 0}</span>
            </div>
          </div>
        `;
      }).join('');

      const listEl = document.getElementById('projectsOverviewList');
      if (listEl) {
        listEl.innerHTML = projRows || '<div class="empty-state">No hay proyectos en este estado.</div>';
        listEl.querySelectorAll('.proj-status-select').forEach((sel) => {
          sel.addEventListener('change', async () => {
            const pid = sel.dataset.id;
            const newStatus = sel.value;
            sel.disabled = true;
            try {
              const patchRes = await fetch(`/api/projects/${encodeURIComponent(pid)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ vault: state.currentVault, status: newStatus })
              });
              if (patchRes.ok) {
                showToast(`Proyecto ${pid} → ${newStatus}`, 'success');
                await loadHub();
                openProjectsOverviewModal(filterVal);
              } else {
                showToast('No se pudo actualizar el estado', 'error');
              }
            } catch (err) {
              console.error('Error actualizando estado de proyecto:', err);
              showToast('Error actualizando estado del proyecto', 'error');
            } finally {
              sel.disabled = false;
            }
          });
        });
      }
    };

    el.modalBody.innerHTML = `
      <div class="modal-metric-grid">
        <div class="modal-metric-card">
          <div class="modal-metric-val">${data.global_completion_rate || 0}%</div>
          <div class="modal-metric-lbl">Completado Global</div>
        </div>
        <div class="modal-metric-card">
          <div class="modal-metric-val">${data.total_done || 0}/${data.total_tasks || 0}</div>
          <div class="modal-metric-lbl">Tareas Hechas</div>
        </div>
        <div class="modal-metric-card">
          <div class="modal-metric-val">${counts.active}</div>
          <div class="modal-metric-lbl">Proyectos Activos</div>
        </div>
        <div class="modal-metric-card">
          <div class="modal-metric-val">${data.total_projects || counts.all}</div>
          <div class="modal-metric-lbl">Total Proyectos</div>
        </div>
      </div>
      <div class="modal-section-title">Registrar Nuevo Proyecto</div>
      <div class="modal-form-row">
        <input id="newProjId" class="edit-input" style="flex:0 0 150px;" type="text" placeholder="Código (ej: GRAFANA)">
        <input id="newProjName" class="edit-input" style="flex:1;" type="text" placeholder="Nombre descriptivo">
        <button id="btnCreateProj" class="btn-edit-save" type="button">➕ Crear</button>
      </div>
      <div class="proj-filter-bar">
        <button type="button" class="proj-filter-btn ${activeFilter === 'all' ? 'active' : ''}" data-filter="all">Todos (${counts.all})</button>
        <button type="button" class="proj-filter-btn ${activeFilter === 'active' ? 'active' : ''}" data-filter="active">🟢 Activos (${counts.active})</button>
        <button type="button" class="proj-filter-btn ${activeFilter === 'inactive' ? 'active' : ''}" data-filter="inactive">⏸️ Inactivos (${counts.inactive})</button>
        <button type="button" class="proj-filter-btn ${activeFilter === 'resolved' ? 'active' : ''}" data-filter="resolved">✅ Resueltos (${counts.resolved})</button>
      </div>
      <div id="projectsOverviewList" class="modal-list"></div>
    `;

    renderList(activeFilter);

    el.modalBody.querySelectorAll('.proj-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.filter;
        el.modalBody.querySelectorAll('.proj-filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderList(f);
      });
    });

    document.getElementById('btnCreateProj').addEventListener('click', async () => {
      const pid = document.getElementById('newProjId').value.trim();
      const pname = document.getElementById('newProjName').value.trim();
      if (!pid) return;
      const r = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vault: state.currentVault, id: pid, name: pname || pid })
      });
      if (r.ok) {
        showToast(`Proyecto ${pid.toUpperCase()} registrado`, 'success');
        openProjectsOverviewModal(activeFilter);
        loadHub();
      }
    });
  } catch (err) {
    el.modalBody.innerHTML = `<div class="empty-state">Error cargando métricas de proyectos.</div>`;
  }
}

async function openBacklogManagerModal() {
  openModal('🗂️ Gestionar Backlog (Tareas sin fecha)', `<div>Cargando backlog...</div>`);
  try {
    const [res, projects] = await Promise.all([
      fetch(`/api/backlog?vault=${encodeURIComponent(state.currentVault || '')}`),
      fetchVaultProjectsList()
    ]);
    const data = await res.json();
    const tasks = data.backlog_tasks || [];
    const activeDayNum = state.activeDayNumber || (state.hubData && state.hubData.active_day ? state.hubData.active_day.day_number : null);
    const projectOpts = buildProjectOnlyOptionsHtml(projects);

    const listHtml = tasks.map((t) => `
      <div class="modal-list-item">
        <div style="flex:1;min-width:0;">
          <span>${t.premoji || '📋'}</span>
          <strong>${escapeHtml(t.title)}</strong>
          ${t.project_id ? `<span class="task-project-tag">${escapeHtml(t.project_id)}</span>` : ''}
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn-edit-save btn-sched-backlog-day" data-id="${t.id}" title="Agendar al Día ${activeDayNum || 'Activo'}">➔ Día ${activeDayNum || 'Hoy'}</button>
          <button type="button" class="btn-edit-cancel btn-sched-backlog-week" data-id="${t.id}" title="Mover a Tareas de la Semana">⏳ Sem</button>
        </div>
      </div>
    `).join('');

    el.modalBody.innerHTML = `
      <div class="modal-section-title">Añadir Tarea Directamente al Backlog</div>
      <div class="modal-form-row" style="flex-wrap:wrap;">
        <input id="backlogNewTitle" class="edit-input" style="flex:1;min-width:180px;" type="text" placeholder="Nueva tarea de backlog... (ej: Migrar servidor #[INFRA])">
        <select id="backlogNewProject" class="edit-select" title="Proyecto de la tarea">${projectOpts}</select>
        <button id="btnAddBacklogTask" class="btn-edit-save" type="button">➕ Guardar en Backlog</button>
      </div>
      <div class="modal-section-title">Tareas Pendientes sin Agendar (${tasks.length})</div>
      <div class="modal-list">${listHtml || '<div class="empty-state">¡Backlog limpio! No hay tareas pendientes sin fecha.</div>'}</div>
    `;

    const submitBacklogTask = async () => {
      const titleInput = document.getElementById('backlogNewTitle');
      const title = titleInput.value.trim();
      if (!title) {
        titleInput.focus();
        return;
      }
      const projectId = document.getElementById('backlogNewProject').value || null;
      const btn = document.getElementById('btnAddBacklogTask');
      if (btn) btn.disabled = true;
      try {
        const r = await fetch('/api/backlog', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vault: state.currentVault, title, project_id: projectId })
        });
        if (r.ok) {
          showToast('Tarea añadida al Backlog', 'success');
          openBacklogManagerModal();
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    document.getElementById('btnAddBacklogTask').addEventListener('click', submitBacklogTask);
    attachQuickProjectCreate(document.getElementById('backlogNewProject'), 'project');
    document.getElementById('backlogNewTitle').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitBacklogTask();
      }
    });

    el.modalBody.querySelectorAll('.btn-sched-backlog-day').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await fetch('/api/backlog/schedule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            task_id: btn.dataset.id,
            target: 'day',
            day_number: activeDayNum,
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        await loadHub();
        openBacklogManagerModal();
        showToast('Tarea agendada al día activo', 'success');
      });
    });

    el.modalBody.querySelectorAll('.btn-sched-backlog-week').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await fetch('/api/backlog/schedule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            task_id: btn.dataset.id,
            target: 'week',
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        await loadHub();
        openBacklogManagerModal();
        showToast('Tarea añadida a Tareas de la Semana', 'success');
      });
    });
  } catch (err) {
    el.modalBody.innerHTML = `<div class="empty-state">Error cargando el Backlog.</div>`;
  }
}

async function openIdeasManagerModal() {
  openModal('💡 Gestionar Ideas ([🧩GENERAL]🧠Ideas.md)', `<div>Cargando ideas...</div>`);
  try {
    const res = await fetch(`/api/ideas?vault=${encodeURIComponent(state.currentVault || '')}`);
    const data = await res.json();
    const ideas = data.ideas || [];

    const statusEmoji = { evaluating: '🟡', accepted: '🟢', discarded: '🔴' };
    const rowsHtml = ideas.map((idea) => `
      <div class="modal-list-item">
        <div style="flex:1;min-width:0;">
          <span>${statusEmoji[idea.status] || '💡'}</span>
          <strong>${escapeHtml(idea.title)}</strong>
          ${idea.project_id ? `<span class="task-project-tag">${escapeHtml(idea.project_id)}</span>` : ''}
        </div>
        <select class="edit-select idea-status-select" data-id="${idea.id}" style="width:135px;">
          <option value="evaluating" ${idea.status === 'evaluating' ? 'selected' : ''}>🟡 Evaluando</option>
          <option value="accepted" ${idea.status === 'accepted' ? 'selected' : ''}>🟢 Aceptada</option>
          <option value="discarded" ${idea.status === 'discarded' ? 'selected' : ''}>🔴 Descartada</option>
        </select>
      </div>
    `).join('');

    el.modalBody.innerHTML = `
      <div class="modal-section-title">Capturar Nueva Idea</div>
      <div class="modal-form-row">
        <input id="ideaNewTitle" class="edit-input" style="flex:1;" type="text" placeholder="Título de la idea... (ej: Automatizar alertas #[GRAFANA])">
        <button id="btnAddIdea" class="btn-edit-save" type="button">💡 Guardar Idea</button>
      </div>
      <div class="modal-section-title">Ideas Registradas (${ideas.length})</div>
      <div class="modal-list">${rowsHtml || '<div class="empty-state">No hay ideas registradas todavía.</div>'}</div>
    `;

    document.getElementById('btnAddIdea').addEventListener('click', async () => {
      const title = document.getElementById('ideaNewTitle').value.trim();
      if (!title) return;
      const r = await fetch('/api/ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vault: state.currentVault, title })
      });
      if (r.ok) {
        showToast('Idea guardada y sincronizada en Markdown', 'success');
        openIdeasManagerModal();
      }
    });

    el.modalBody.querySelectorAll('.idea-status-select').forEach((sel) => {
      sel.addEventListener('change', async () => {
        await fetch(`/api/ideas/${encodeURIComponent(sel.dataset.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vault: state.currentVault, status: sel.value })
        });
        showToast('Estado de idea actualizado', 'info');
        openIdeasManagerModal();
      });
    });
  } catch (err) {
    el.modalBody.innerHTML = `<div class="empty-state">Error cargando ideas.</div>`;
  }
}

function openScheduleWeekToTodayModal() {
  const weekTasks = (state.hubData && state.hubData.week_tasks) ? state.hubData.week_tasks.filter((t) => !t.is_done) : [];
  const activeDayNum = state.activeDayNumber || (state.hubData && state.hubData.active_day ? state.hubData.active_day.day_number : null);

  const rowsHtml = weekTasks.map((t) => `
    <div class="modal-list-item">
      <div>
        <span>${t.premoji || '⏳'}</span>
        <strong>${escapeHtml(t.title)}</strong>
        ${t.project_id ? `<span class="task-project-tag">${escapeHtml(t.project_id)}</span>` : ''}
      </div>
      <button type="button" class="btn-edit-save btn-move-wk-to-day" data-id="${t.id}">➔ Pasar a Día ${activeDayNum || 'Hoy'}</button>
    </div>
  `).join('');

  openModal(`➡️ Agendar Tarea Semanal a Día ${activeDayNum || 'Activo'}`, `
    <div class="modal-list">${rowsHtml || '<div class="empty-state">No hay tareas semanales pendientes para mover.</div>'}</div>
  `);

  el.modalBody.querySelectorAll('.btn-move-wk-to-day').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fetch('/api/backlog/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vault: state.currentVault,
          task_id: btn.dataset.id,
          target: 'day',
          day_number: activeDayNum,
          year: state.activeYear,
          week: state.activeWeekNumber
        })
      });
      closeModal();
      await loadHub();
      showToast(`Tarea movida al Día ${activeDayNum}`, 'success');
    });
  });
}

function openConsolidateMonthModal() {
  const now = new Date();
  const curYear = (state.hubData && state.hubData.week) ? state.hubData.week.year : now.getFullYear();
  const curMonth = (state.hubData && state.hubData.week) ? state.hubData.week.month : (now.getMonth() + 1);

  openModal('📅 Consolidar Mes Completo ([YYYY][MM].md)', `
    <p style="color:var(--text-muted);">
      Une todas las bitácoras semanales del mes en un único archivo consolidado mensual <code>[YYYY][MM].md</code>.
    </p>
    <div class="modal-form-row">
      <input id="consMonthYear" class="edit-input" style="flex:1;" type="number" value="${curYear}" placeholder="Año (YYYY)">
      <input id="consMonthNum" class="edit-input" style="flex:1;" type="number" min="1" max="12" value="${curMonth}" placeholder="Mes (1-12)">
    </div>
    <label style="display:flex;align-items:center;gap:8px;font-size:0.82rem;color:var(--text-muted);cursor:pointer;">
      <input id="consMonthDelete" type="checkbox" checked>
      Borrar archivos semanales origen tras consolidar
    </label>
    <div style="display:flex;justify-content:flex-end;">
      <button id="btnRunConsMonth" class="btn-edit-save" type="button">📦 Consolidar Mes</button>
    </div>
  `);

  const btn = document.getElementById('btnRunConsMonth');
  if (btn) {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const res = await fetch('/api/consolidate/month', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            year: parseInt(document.getElementById('consMonthYear').value, 10),
            month: parseInt(document.getElementById('consMonthNum').value, 10),
            delete_source: document.getElementById('consMonthDelete').checked
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          closeModal();
          showToast(`Creado consolidado mensual: ${data.file}`, 'success');
        } else {
          showToast(data.message || data.error || 'No se pudo consolidar el mes', 'error');
        }
      } catch (err) {
        showToast('Error al consolidar mes', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }
}

function openConsolidateYearModal() {
  const now = new Date();
  const curYear = (state.hubData && state.hubData.week) ? state.hubData.week.year : now.getFullYear();

  openModal('🗓️ Consolidar Año Completo ([YYYY].md)', `
    <p style="color:var(--text-muted);">
      Une todos los archivos consolidados mensuales <code>[YYYY][MM].md</code> del año en un único archivo anual <code>[YYYY].md</code>.
    </p>
    <div class="modal-form-row">
      <input id="consYearInput" class="edit-input" style="flex:1;" type="number" value="${curYear}" placeholder="Año (YYYY)">
      <button id="btnRunConsYear" class="btn-edit-save" type="button">📦 Consolidar Año</button>
    </div>
  `);

  const btn = document.getElementById('btnRunConsYear');
  if (btn) {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const res = await fetch('/api/consolidate/year', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            year: parseInt(document.getElementById('consYearInput').value, 10),
            delete_source: false
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          closeModal();
          showToast(`Creado consolidado anual: ${data.file}`, 'success');
        } else {
          showToast(data.message || data.error || 'Primero consolida algún mes del año', 'error');
        }
      } catch (err) {
        showToast('Error al consolidar año', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }
}

async function openWorkCalendarModal() {
  openModal('🏖️ Calendario Laboral y Patrón de Trabajo', `<div>Cargando calendario...</div>`);
  try {
    const res = await fetch(`/api/calendar?vault=${encodeURIComponent(state.currentVault || '')}`);
    const data = await res.json();
    const holidays = data.holidays || [];
    const vacations = data.vacations || [];
    const wp = data.work_pattern || {};
    const wpDefaults = Object.assign({
      monday: 'office',
      tuesday: 'office',
      wednesday: 'home',
      thursday: 'home',
      friday: 'alternating'
    }, wp.defaults || {});

    const dayMeta = [
      { key: 'monday', label: 'Lunes', short: 'L' },
      { key: 'tuesday', label: 'Martes', short: 'M' },
      { key: 'wednesday', label: 'Miércoles', short: 'X' },
      { key: 'thursday', label: 'Jueves', short: 'J' },
      { key: 'friday', label: 'Viernes', short: 'V' }
    ];

    const locInfo = {
      office: { emoji: '🚗', name: 'Oficina' },
      home: { emoji: '🏠', name: 'Casa' },
      remote: { emoji: '💻', name: 'Remoto' },
      alternating: { emoji: '🔄', name: 'Alterno' }
    };
    const cycleLocs = ['office', 'home', 'remote', 'alternating'];

    const renderPatternButtonsHtml = () => {
      return dayMeta.map((dm) => {
        const curLoc = wpDefaults[dm.key] || 'office';
        const info = locInfo[curLoc] || locInfo.office;
        return `
          <button type="button" class="work-pattern-day-btn" data-day="${dm.key}" title="Toca para alternar ubicación de ${dm.label}">
            <span class="work-pattern-day-letter">${dm.short}</span>
            <span class="work-pattern-day-emoji">${info.emoji}</span>
            <span class="work-pattern-day-loc">${info.name}</span>
          </button>
        `;
      }).join('');
    };

    const holHtml = holidays.map((h, idx) => `
      <div class="modal-list-item">
        <div><strong>🎉 ${escapeHtml(h.date)}</strong> — ${escapeHtml(h.name || 'Festivo')}</div>
        <button type="button" class="btn-edit-delete btn-del-hol" data-idx="${idx}">🗑️</button>
      </div>
    `).join('');

    const vacHtml = vacations.map((v, idx) => `
      <div class="modal-list-item">
        <div><strong>🏖️ ${escapeHtml(v.start)} ➔ ${escapeHtml(v.end)}</strong> — ${escapeHtml(v.name || 'Vacaciones')}</div>
        <button type="button" class="btn-edit-delete btn-del-vac" data-idx="${idx}">🗑️</button>
      </div>
    `).join('');

    el.modalBody.innerHTML = `
      <div class="modal-section-title">💼 Patrón Semanal Habitual (Teletrabajo / Presencial)</div>
      <p style="font-size:0.75rem; color:var(--text-muted); margin:0 0 8px 0;">
        Toca cada día para alternar tu rutina habitual (Oficina 🚗, Casa 🏠, Remoto 💻 o Alterno 🔄):
      </p>
      <div class="work-pattern-row" id="modalWorkPatternRow">
        ${renderPatternButtonsHtml()}
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; gap:8px;">
        <button id="btnSaveWorkPattern" class="btn-edit-save" type="button" style="font-size:0.8rem;">💾 Guardar Patrón</button>
        <button id="btnModalApplyCal" class="btn-edit-cancel" type="button" style="font-size:0.8rem;">📆 Reaplicar a Semana Actual</button>
      </div>

      <div class="modal-section-title" style="margin-top:10px;">Añadir Día Festivo</div>
      <div class="modal-form-row">
        <input id="calHolDate" class="edit-input" style="flex:0 0 155px;" type="date">
        <input id="calHolName" class="edit-input" style="flex:1;" type="text" placeholder="Nombre del festivo">
        <button id="btnAddHol" class="btn-edit-save" type="button">➕ Festivo</button>
      </div>
      <div class="modal-list" style="max-height:120px;">${holHtml || '<div class="empty-state" style="padding:10px;">Sin festivos registrados.</div>'}</div>

      <div class="modal-section-title" style="margin-top:10px;">Añadir Periodo de Vacaciones</div>
      <div class="modal-form-row">
        <input id="calVacStart" class="edit-input" style="flex:1;" type="date" title="Inicio">
        <input id="calVacEnd" class="edit-input" style="flex:1;" type="date" title="Fin">
        <input id="calVacName" class="edit-input" style="flex:1;" type="text" placeholder="Motivo / Nombre">
        <button id="btnAddVac" class="btn-edit-save" type="button">➕ Vacaciones</button>
      </div>
      <div class="modal-list" style="max-height:120px;">${vacHtml || '<div class="empty-state" style="padding:10px;">Sin vacaciones registradas.</div>'}</div>
    `;

    // Interacción del patrón semanal
    const patternRow = document.getElementById('modalWorkPatternRow');
    if (patternRow) {
      patternRow.querySelectorAll('.work-pattern-day-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dayKey = btn.dataset.day;
          const curLoc = wpDefaults[dayKey] || 'office';
          const curIdx = cycleLocs.indexOf(curLoc);
          const nextLoc = cycleLocs[(curIdx + 1) % cycleLocs.length];
          wpDefaults[dayKey] = nextLoc;
          const nextInfo = locInfo[nextLoc] || locInfo.office;
          btn.querySelector('.work-pattern-day-emoji').textContent = nextInfo.emoji;
          btn.querySelector('.work-pattern-day-loc').textContent = nextInfo.name;
        });
      });
    }

    const btnSavePattern = document.getElementById('btnSaveWorkPattern');
    if (btnSavePattern) {
      btnSavePattern.addEventListener('click', async () => {
        btnSavePattern.disabled = true;
        try {
          const r = await fetch('/api/calendar/pattern', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              defaults: wpDefaults,
              alternating_day: wp.alternating_day || 'friday',
              even_week: wp.even_week || 'home',
              odd_week: wp.odd_week || 'office'
            })
          });
          if (r.ok) {
            showToast('Patrón de trabajo semanal guardado', 'success');
            await runApplyCalendar();
          }
        } catch (err) {
          showToast('Error guardando patrón', 'error');
        } finally {
          btnSavePattern.disabled = false;
        }
      });
    }

    document.getElementById('btnAddHol').addEventListener('click', async () => {
      const d = document.getElementById('calHolDate').value;
      const n = document.getElementById('calHolName').value.trim();
      if (!d) return;
      const r = await fetch('/api/calendar/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vault: state.currentVault, date: d, name: n || 'Festivo' })
      });
      if (r.ok) {
        openWorkCalendarModal();
        showToast('Festivo añadido al calendario', 'success');
      }
    });

    document.getElementById('btnAddVac').addEventListener('click', async () => {
      const s = document.getElementById('calVacStart').value;
      const e = document.getElementById('calVacEnd').value;
      const n = document.getElementById('calVacName').value.trim();
      if (!s || !e) return;
      const r = await fetch('/api/calendar/vacations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vault: state.currentVault, start: s, end: e, name: n || 'Vacaciones' })
      });
      if (r.ok) {
        openWorkCalendarModal();
        showToast('Vacaciones registradas', 'success');
      }
    });

    el.modalBody.querySelectorAll('.btn-del-hol').forEach((b) => {
      b.addEventListener('click', async () => {
        await fetch(`/api/calendar/holidays/${b.dataset.idx}?vault=${encodeURIComponent(state.currentVault || '')}`, { method: 'DELETE' });
        openWorkCalendarModal();
      });
    });

    el.modalBody.querySelectorAll('.btn-del-vac').forEach((b) => {
      b.addEventListener('click', async () => {
        await fetch(`/api/calendar/vacations/${b.dataset.idx}?vault=${encodeURIComponent(state.currentVault || '')}`, { method: 'DELETE' });
        openWorkCalendarModal();
      });
    });

    document.getElementById('btnModalApplyCal').addEventListener('click', async () => {
      await runApplyCalendar();
      closeModal();
    });
  } catch (err) {
    el.modalBody.innerHTML = `<div class="empty-state">Error cargando el calendario laboral.</div>`;
  }
}

function toggleAllCollapsibleSections() {
  const sections = Array.from(document.querySelectorAll('.collapsible-section'));
  const anyExpanded = sections.some((s) => !s.classList.contains('collapsed'));
  sections.forEach((sec) => {
    const sectionId = sec.dataset.section;
    const btn = sec.querySelector('.section-header-btn');
    if (anyExpanded) {
      sec.classList.add('collapsed');
      if (btn) btn.setAttribute('aria-expanded', 'false');
      if (sectionId) localStorage.setItem(`brackets_section_collapsed_${sectionId}`, 'true');
    } else {
      sec.classList.remove('collapsed');
      if (btn) btn.setAttribute('aria-expanded', 'true');
      if (sectionId) localStorage.setItem(`brackets_section_collapsed_${sectionId}`, 'false');
    }
  });
}

// ---------------------------------------------------------------------------
// Temporizador Pomodoro Flotante con Modo Focus (Difuminado de Fondo)
// ---------------------------------------------------------------------------
const pomoState = {
  totalSeconds: 25 * 60,
  remainingSeconds: 25 * 60,
  running: false,
  intervalId: null,
  blurActive: false
};

function updatePomodoroTaskOptions(data) {
  if (!el.pomoTaskSelect || !data) return;
  const prevVal = el.pomoTaskSelect.value;
  const tasks = [...(data.today_tasks || []), ...(data.week_tasks || [])].filter((t) => !t.is_done);
  el.pomoTaskSelect.innerHTML = `<option value="">🎯 Sin tarea específica seleccionada</option>`;
  tasks.forEach((t) => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = `${t.premoji || '📋'} ${t.title}`;
    el.pomoTaskSelect.appendChild(opt);
  });
  if (prevVal) el.pomoTaskSelect.value = prevVal;
}

function formatPomoTime(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function togglePomodoroWidget(forceShow = null) {
  if (!el.pomodoroWidget) return;
  const isHidden = el.pomodoroWidget.style.display === 'none';
  const nextShow = forceShow !== null ? forceShow : isHidden;
  el.pomodoroWidget.style.display = nextShow ? 'block' : 'none';
  if (!nextShow && el.pomodoroBackdrop) {
    el.pomodoroBackdrop.style.display = 'none';
    pomoState.blurActive = false;
    if (el.btnPomoBlurToggle) el.btnPomoBlurToggle.classList.remove('active');
  }
}

function setupPomodoroWidget() {
  if (!el.pomodoroWidget) return;

  const renderTime = () => {
    if (el.pomoTimeDisplay) {
      el.pomoTimeDisplay.textContent = formatPomoTime(pomoState.remainingSeconds);
    }
  };

  const stopTimer = () => {
    if (pomoState.intervalId) {
      clearInterval(pomoState.intervalId);
      pomoState.intervalId = null;
    }
    pomoState.running = false;
    if (el.btnPomoStartPause) el.btnPomoStartPause.textContent = '▶ Iniciar';
  };

  if (el.btnPomoStartPause) {
    el.btnPomoStartPause.addEventListener('click', () => {
      if (pomoState.running) {
        stopTimer();
      } else {
        pomoState.running = true;
        el.btnPomoStartPause.textContent = '⏸ Pausar';
        pomoState.intervalId = setInterval(() => {
          if (pomoState.remainingSeconds > 0) {
            pomoState.remainingSeconds -= 1;
            renderTime();
          } else {
            stopTimer();
            playAllDoneSound();
            triggerCelebrationEffect();
            showToast('🍅 ¡Sesión Pomodoro completada!', 'success');
          }
        }, 1000);
      }
    });
  }

  if (el.btnPomoReset) {
    el.btnPomoReset.addEventListener('click', () => {
      stopTimer();
      pomoState.remainingSeconds = pomoState.totalSeconds;
      renderTime();
    });
  }

  el.pomodoroWidget.querySelectorAll('.btn-pomo-mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      el.pomodoroWidget.querySelectorAll('.btn-pomo-mode').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const mins = parseInt(btn.dataset.minutes, 10) || 25;
      stopTimer();
      pomoState.totalSeconds = mins * 60;
      pomoState.remainingSeconds = pomoState.totalSeconds;
      renderTime();
    });
  });

  if (el.btnPomoBlurToggle) {
    el.btnPomoBlurToggle.addEventListener('click', () => {
      pomoState.blurActive = !pomoState.blurActive;
      el.btnPomoBlurToggle.classList.toggle('active', pomoState.blurActive);
      if (el.pomodoroBackdrop) {
        el.pomodoroBackdrop.style.display = pomoState.blurActive ? 'block' : 'none';
      }
    });
  }

  if (el.btnPomoMinimize) {
    el.btnPomoMinimize.addEventListener('click', () => {
      el.pomodoroWidget.classList.toggle('minimized');
    });
  }

  if (el.btnPomoClose) {
    el.btnPomoClose.addEventListener('click', () => {
      stopTimer();
      togglePomodoroWidget(false);
    });
  }
}



// ---------------------------------------------------------------------------
// Integración UI Multi-Vault Híbrido (Local Disk + GitHub REST API v3)
// ---------------------------------------------------------------------------
function closeAllTopMenuDropdowns() {
  if (typeof closeHamburgerMenu === 'function') {
    closeHamburgerMenu();
  }
}

function updateStorageModeBadge() {
  const btn = document.getElementById('btnGitHubConfig');
  if (!btn) return;
  const gh = window.BracketsGitHub;
  const isGh = gh && gh.ConfigStore.isGitHubVault(state.currentVault);
  const hasToken = gh && gh.ConfigStore.hasToken();

  if (isGh) {
    btn.classList.add('is-github');
    btn.textContent = hasToken ? '☁️ GitHub API' : '🔑 Configurar PAT';
    btn.title = 'Modo activo: GitHub REST API v3 (Clic para gestionar Token PAT y Repositorios)';
  } else {
    btn.classList.remove('is-github');
    btn.textContent = '💻 Local · ☁️ GitHub';
    btn.title = 'Modo activo: Servidor Local PC (Clic para configurar GitHub API y Vaults Remotos)';
  }
}

// Sobrescribir loadVaults para agrupar Vaults Locales y Vaults Remotos de GitHub
async function loadVaults() {
  try {
    const res = await fetch('/api/vaults');
    const data = await res.json();
    if (!el.vaultSelect) return;
    el.vaultSelect.innerHTML = '';

    const vaults = data.vaults || [];
    const localVaults = vaults.filter((v) => v.storage_mode !== 'github');
    const githubVaults = vaults.filter((v) => v.storage_mode === 'github');

    function formatVaultOptionLabel(vault, defaultIcon) {
      let raw = (vault.label || vault.name || '').replace(/\s*\((GitHub|Local)\)\s*/gi, '').trim();
      if (!raw.startsWith('☁️') && !raw.startsWith('💻') && !raw.startsWith('🌱') && !raw.startsWith('💼')) {
        raw = `${defaultIcon} ${raw}`;
      }
      return raw;
    }

    if (localVaults.length > 0) {
      const localGroup = document.createElement('optgroup');
      localGroup.label = '💻 Vaults Locales (PC)';
      localVaults.forEach((v) => {
        const opt = document.createElement('option');
        opt.value = v.name;
        opt.textContent = formatVaultOptionLabel(v, v.vault_type === 'personal' ? '🌱' : '💼');
        localGroup.appendChild(opt);
      });
      el.vaultSelect.appendChild(localGroup);
    }

    if (githubVaults.length > 0) {
      const ghGroup = document.createElement('optgroup');
      ghGroup.label = '☁️ Vaults en GitHub (API v3)';
      githubVaults.forEach((v) => {
        const opt = document.createElement('option');
        opt.value = v.name;
        opt.textContent = formatVaultOptionLabel(v, '☁️');
        ghGroup.appendChild(opt);
      });
      el.vaultSelect.appendChild(ghGroup);
    }

    if (vaults.length > 0) {
      const preferred =
        data.default_vault && vaults.some((v) => v.name === data.default_vault)
          ? data.default_vault
          : vaults[0].name;
      state.currentVault = preferred;
      el.vaultSelect.value = preferred;
      updateStorageModeBadge();
    }
  } catch (err) {
    console.error('Error cargando vaults:', err);
  }
}

// Extender renderHamburgerMenu para garantizar que siempre exista acceso a Configuración GitHub
const _baseRenderHamburgerMenu = renderHamburgerMenu;
renderHamburgerMenu = function (groups) {
  const enrichedGroups = Array.isArray(groups) ? JSON.parse(JSON.stringify(groups)) : [];
  const hasGhItem = enrichedGroups.some((g) =>
    (g.items || []).some((it) => it.command === 'github_settings')
  );
  if (!hasGhItem) {
    let toolsGroup = enrichedGroups.find((g) => g.id === 'tools' || (g.label && g.label.includes('Herramientas')));
    if (!toolsGroup) {
      toolsGroup = { id: 'tools', label: '🛠️ Herramientas y Nube', items: [] };
      enrichedGroups.push(toolsGroup);
    }
    toolsGroup.items = toolsGroup.items || [];
    toolsGroup.items.push({
      id: 'github_settings',
      label: '☁️ Configurar GitHub API / Vaults Remotos',
      command: 'github_settings'
    });
  }
  _baseRenderHamburgerMenu(enrichedGroups);
};

const _baseExecuteMenuCommand = executeMenuCommand;
executeMenuCommand = async function (command) {
  if (command === 'github_settings') {
    return openGitHubSettingsModal();
  }
  if (command === 'pomodoro_focus') {
    return togglePomodoroWidget(true);
  }
  return _baseExecuteMenuCommand(command);
};

function openGitHubSettingsModal() {
  const gh = window.BracketsGitHub;
  if (!gh) {
    showToast('El módulo GitHub Adapter no está cargado.', 'error');
    return;
  }

  const renderModalContent = (editingVault = null) => {
    const cfg = gh.ConfigStore.getConfig();
    const hasToken = Boolean(cfg.github_token);
    const vaults = cfg.remote_vaults || [];

    const repoCardsHtml = vaults
      .map((v) => {
        const isCurrent = state.currentVault === v.id;
        return `
          <div class="gh-repo-card ${isCurrent ? 'active-vault' : ''}" data-vault-id="${escapeHtml(v.id)}">
            <div class="gh-repo-header">
              <div>
                <div class="gh-repo-title">${escapeHtml(v.name)} ${isCurrent ? '<span class="gh-status-pill ok">Activo</span>' : ''}</div>
                <div class="gh-repo-meta">${escapeHtml(v.owner)}/${escapeHtml(v.repo)} • rama: <strong>${escapeHtml(v.branch || 'main')}</strong>${v.base_path ? ` • ruta: /${escapeHtml(v.base_path)}` : ''} • ${v.days_per_week || 7}d</div>
              </div>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button type="button" class="btn-edit-save btn-gh-activate" data-id="${escapeHtml(v.id)}" style="padding:4px 8px; font-size:0.75rem;">🚀 Usar Vault</button>
                <button type="button" class="btn-week-action btn-gh-verify" data-id="${escapeHtml(v.id)}" style="padding:4px 8px; font-size:0.75rem;">🧪 Probar</button>
                <button type="button" class="btn-week-action btn-gh-edit" data-id="${escapeHtml(v.id)}" style="padding:4px 8px; font-size:0.75rem;">✏️</button>
                <button type="button" class="btn-week-action btn-gh-delete" data-id="${escapeHtml(v.id)}" style="padding:4px 8px; font-size:0.75rem; color:#f87171;">🗑️</button>
              </div>
            </div>
            <div id="ghVerifyStatus-${escapeHtml(v.id)}" style="font-size:0.76rem; color:var(--text-muted); display:none;"></div>
          </div>
        `;
      })
      .join('');

    const formTitle = editingVault ? `✏️ Editando: ${editingVault.name}` : '➕ Añadir / Actualizar Repositorio de Notas';
    const vName = editingVault ? editingVault.name : '';
    const vOwner = editingVault ? editingVault.owner : 'Brackets-Core';
    const vRepo = editingVault ? editingVault.repo : '';
    const vBranch = editingVault ? editingVault.branch : 'main';
    const vPath = editingVault ? editingVault.base_path : '';
    const vType = editingVault ? editingVault.vault_type : 'personal';

    openModal(
      '☁️ Conexión GitHub REST API v3 & Multi-Vault',
      `
      <div class="modal-section-title">1. Personal Access Token (PAT) de GitHub</div>
      <p style="font-size:0.8rem; color:var(--text-muted); margin-top:-4px;">
        El token se almacena exclusivamente en el <code>localStorage</code> de tu navegador/móvil y se utiliza para leer y escribir tus bitácoras <code>.md</code> directamente contra <code>api.github.com</code> (requiere permiso <strong>Contents: Read & Write</strong>).
      </p>
      <div class="modal-form-row">
        <input id="inputGhToken" class="edit-input" type="password" style="flex:1;" placeholder="github_pat_... o ghp_..." value="${escapeHtml(cfg.github_token)}" autocomplete="off">
        <button id="btnToggleGhTokenVis" type="button" class="btn-week-action" title="Mostrar/Ocultar Token">👁️</button>
        <button id="btnSaveGhToken" type="button" class="btn-edit-save">💾 Guardar Token</button>
      </div>
      <div style="font-size:0.76rem;">
        Estado del Token: ${hasToken ? '<span class="gh-status-pill ok">✓ Token configurado en este dispositivo</span>' : '<span class="gh-status-pill warn">⚠ Sin token configurado (solo modo local disponible)</span>'}
      </div>

      <hr style="border:none; border-top:1px solid var(--border); margin:6px 0;">

      <div class="modal-section-title">2. Repositorios Privados de Notas (Multi-Vault)</div>
      <div class="modal-list" style="max-height:220px;">
        ${repoCardsHtml || '<div class="empty-state">No hay repositorios remotos configurados.</div>'}
      </div>

      <hr style="border:none; border-top:1px solid var(--border); margin:6px 0;">

      <div class="modal-section-title">${escapeHtml(formTitle)}</div>
      <div class="modal-form-row">
        <input id="inputGhVaultName" class="edit-input" style="flex:1; min-width:140px;" type="text" placeholder="Nombre en UI (ej: ☁️ Personal)" value="${escapeHtml(vName)}">
        <select id="inputGhVaultType" class="edit-input" style="width:175px;">
          <option value="personal" ${vType === 'personal' ? 'selected' : ''}>🌱 Personal (7 días L-D)</option>
          <option value="work" ${vType === 'work' ? 'selected' : ''}>💼 Trabajo (5 días L-V)</option>
        </select>
      </div>
      <div class="modal-form-row">
        <input id="inputGhOwner" class="edit-input" style="flex:1; min-width:120px;" type="text" placeholder="Owner / Org (ej: Brackets-Core)" value="${escapeHtml(vOwner)}">
        <input id="inputGhRepo" class="edit-input" style="flex:1; min-width:130px;" type="text" placeholder="Repositorio (ej: MyPersonalNotes)" value="${escapeHtml(vRepo)}">
      </div>
      <div class="modal-form-row">
        <input id="inputGhBranch" class="edit-input" style="width:120px;" type="text" placeholder="Rama (main)" value="${escapeHtml(vBranch)}">
        <input id="inputGhBasePath" class="edit-input" style="flex:1;" type="text" placeholder="Ruta base opcional (vacío = raíz del repo)" value="${escapeHtml(vPath)}">
        <button id="btnSaveGhVault" type="button" class="btn-edit-save">Guardar Repo</button>
      </div>
    `
    );

    const inputToken = document.getElementById('inputGhToken');
    const btnVis = document.getElementById('btnToggleGhTokenVis');
    const btnSaveToken = document.getElementById('btnSaveGhToken');

    if (btnVis && inputToken) {
      btnVis.addEventListener('click', () => {
        inputToken.type = inputToken.type === 'password' ? 'text' : 'password';
      });
    }

    if (btnSaveToken && inputToken) {
      btnSaveToken.addEventListener('click', async () => {
        gh.ConfigStore.setToken(inputToken.value.trim());
        gh.RestClient.clearCache();
        updateStorageModeBadge();
        showToast('Token PAT guardado en este dispositivo', 'success');
        renderModalContent();
        if (gh.ConfigStore.isGitHubVault(state.currentVault)) {
          await loadHub();
        }
      });
    }

    // Botones de cada repositorio
    el.modalBody.querySelectorAll('.btn-gh-activate').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (inputToken && inputToken.value.trim() !== gh.ConfigStore.getToken()) {
          gh.ConfigStore.setToken(inputToken.value.trim());
        }
        const targetId = btn.dataset.id;
        state.currentVault = targetId;
        state.activeYear = null;
        state.activeWeekNumber = null;
        state.activeDayNumber = null;
        gh.ConfigStore.setPreferredVault(targetId);
        await loadVaults();
        if (el.vaultSelect) el.vaultSelect.value = targetId;
        updateStorageModeBadge();
        closeModal();
        await loadHub();
        showToast(`Conectado a ${targetId}`, 'success');
      });
    });

    el.modalBody.querySelectorAll('.btn-gh-verify').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetId = btn.dataset.id;
        const vaultObj = gh.ConfigStore.getVaultById(targetId);
        const statusEl = document.getElementById(`ghVerifyStatus-${targetId}`);
        if (!vaultObj || !statusEl) return;
        const tokenToTest = inputToken ? inputToken.value.trim() : gh.ConfigStore.getToken();
        statusEl.style.display = 'block';
        statusEl.textContent = '⏳ Verificando acceso en api.github.com...';
        try {
          const info = await gh.RestClient.verifyRepoAccess(vaultObj, tokenToTest);
          const weeks = await gh.VaultEngine.listAvailableWeeks(vaultObj);
          statusEl.innerHTML = `<span style="color:#4ade80;">✅ Conexión OK: <strong>${escapeHtml(info.full_name)}</strong> (${info.private ? 'Privado 🔒' : 'Público'}) • ${weeks.length} bitácora(s) encontrada(s)</span>`;
        } catch (err) {
          statusEl.innerHTML = `<span style="color:#f87171;">❌ Error: ${escapeHtml(err.message)}</span>`;
        }
      });
    });

    el.modalBody.querySelectorAll('.btn-gh-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vObj = gh.ConfigStore.getVaultById(btn.dataset.id);
        if (vObj) renderModalContent(vObj);
      });
    });

    el.modalBody.querySelectorAll('.btn-gh-delete').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetId = btn.dataset.id;
        gh.ConfigStore.removeRemoteVault(targetId);
        await loadVaults();
        renderModalContent();
        showToast('Repositorio eliminado de la lista', 'info');
      });
    });

    const btnSaveVault = document.getElementById('btnSaveGhVault');
    if (btnSaveVault) {
      btnSaveVault.addEventListener('click', async () => {
        const owner = (document.getElementById('inputGhOwner')?.value || '').trim();
        const repo = (document.getElementById('inputGhRepo')?.value || '').trim();
        const name = (document.getElementById('inputGhVaultName')?.value || '').trim() || `☁️ ${repo} (GitHub)`;
        const branch = (document.getElementById('inputGhBranch')?.value || 'main').trim();
        const basePath = (document.getElementById('inputGhBasePath')?.value || '').trim();
        const vaultType = document.getElementById('inputGhVaultType')?.value || 'personal';

        if (!owner || !repo) {
          showToast('Indica al menos el Owner y el nombre del Repositorio', 'error');
          return;
        }

        gh.ConfigStore.upsertRemoteVault({
          id: editingVault ? editingVault.id : `gh:${repo}`,
          name,
          owner,
          repo,
          branch,
          base_path: basePath,
          vault_type: vaultType,
          days_per_week: vaultType === 'personal' ? 7 : 5
        });

        await loadVaults();
        renderModalContent();
        showToast(`Repositorio ${owner}/${repo} guardado`, 'success');
      });
    }
  };

  renderModalContent();
}

window.openGitHubSettingsModal = openGitHubSettingsModal;

document.addEventListener('DOMContentLoaded', () => {
  const btnGh = document.getElementById('btnGitHubConfig');
  if (btnGh) {
    btnGh.addEventListener('click', openGitHubSettingsModal);
  }
  if (el.vaultSelect) {
    el.vaultSelect.addEventListener('change', () => {
      updateStorageModeBadge();
    });
  }
});

// ---------------------------------------------------------------------------
// Floating Action Button (FAB) + Speed Dial Menu
// ---------------------------------------------------------------------------
function closeFabMenu() {
  if (el.fabContainer) el.fabContainer.classList.remove('open');
  if (el.fabMenu) el.fabMenu.style.display = 'none';
  if (el.fabBackdrop) el.fabBackdrop.style.display = 'none';
  if (el.btnFabMain) el.btnFabMain.setAttribute('aria-expanded', 'false');
}

function setupFabMenu() {
  if (!el.btnFabMain || !el.fabMenu) return;

  el.btnFabMain.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = el.fabContainer && el.fabContainer.classList.contains('open');
    if (isOpen) {
      closeFabMenu();
    } else {
      if (el.fabContainer) el.fabContainer.classList.add('open');
      el.fabMenu.style.display = 'flex';
      if (el.fabBackdrop) el.fabBackdrop.style.display = 'block';
      el.btnFabMain.setAttribute('aria-expanded', 'true');
    }
  });

  if (el.fabBackdrop) {
    el.fabBackdrop.addEventListener('click', closeFabMenu);
  }

  el.fabMenu.querySelectorAll('.fab-menu-item').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const action = btn.dataset.fabAction;
      closeFabMenu();
      openFabQuickCreateModal(action);
    });
  });

  document.querySelectorAll('.btn-section-quick-add').forEach((addBtn) => {
    addBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const action = addBtn.dataset.quickAdd;
      if (action) {
        closeFabMenu();
        openFabQuickCreateModal(action);
      }
    });
    addBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.stopPropagation();
        e.preventDefault();
        const action = addBtn.dataset.quickAdd;
        if (action) {
          closeFabMenu();
          openFabQuickCreateModal(action);
        }
      }
    });
  });
}

function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function fetchVaultProjectsList() {
  if (state.hubData && Array.isArray(state.hubData.projects) && state.hubData.projects.length > 0) {
    return state.hubData.projects;
  }
  try {
    const res = await fetch(`/api/projects?vault=${encodeURIComponent(state.currentVault || '')}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.projects) ? data.projects : [];
  } catch (err) {
    return [];
  }
}

function isProjectSelectable(project, selectedProjectId = null) {
  if (!project || !project.id || project.id === 'POR_ASIGNAR') return false;
  if (selectedProjectId && project.id === selectedProjectId) return true;
  const st = (project.status || 'active').toLowerCase();
  return st === 'active';
}

function buildProjectOnlyOptionsHtml(projects, selectedProjectId = null) {
  let html = '<option value="">📁 Proyecto (opcional o #[TAG])</option>';
  (projects || []).forEach((p) => {
    if (!isProjectSelectable(p, selectedProjectId)) return;
    const label = p.name && p.name !== p.id ? `${p.id} — ${p.name}` : p.id;
    const sel = selectedProjectId && selectedProjectId === p.id ? 'selected' : '';
    html += `<option value="${escapeHtml(p.id)}" ${sel}>📁 ${escapeHtml(label)}</option>`;
  });
  html += '<option value="__new_project__">➕ Crear nuevo proyecto...</option>';
  return html;
}

function buildAssociationOptionsHtml(topics, projects, selectedTopicId = null, selectedProjectId = null) {
  let html = '<option value="">🔗 Topic o Proyecto (opcional)</option>';

  const topicList = Array.isArray(topics) ? topics : [];
  if (topicList.length > 0) {
    html += '<optgroup label="🎯 Topics de la semana">';
    topicList.forEach((t) => {
      if (!t || !t.id) return;
      const projSuffix = t.project_id ? ` [${t.project_id}]` : '';
      const sel = selectedTopicId && selectedTopicId === t.id ? 'selected' : '';
      html += `<option value="topic:${escapeHtml(t.id)}" ${sel}>🎯 ${escapeHtml(t.title)}${escapeHtml(projSuffix)}</option>`;
    });
    html += '</optgroup>';
  }

  const projList = (Array.isArray(projects) ? projects : []).filter((p) => isProjectSelectable(p, selectedProjectId));
  if (projList.length > 0) {
    html += '<optgroup label="📁 Proyectos activos">';
    projList.forEach((p) => {
      const label = p.name && p.name !== p.id ? `${p.id} — ${p.name}` : p.id;
      const sel = !selectedTopicId && selectedProjectId && selectedProjectId === p.id ? 'selected' : '';
      html += `<option value="project:${escapeHtml(p.id)}" ${sel}>📁 ${escapeHtml(label)}</option>`;
    });
    html += '</optgroup>';
  }

  html += '<option value="__new_project__">➕ Crear nuevo proyecto...</option>';
  return html;
}

function attachQuickProjectCreate(selectEl, mode = 'assoc') {
  if (!selectEl || selectEl._quickProjAttached) return;
  selectEl._quickProjAttached = true;
  let lastValidVal = selectEl.value || '';

  selectEl.addEventListener('change', async () => {
    if (selectEl.value !== '__new_project__') {
      lastValidVal = selectEl.value;
      return;
    }

    const rawName = window.prompt('Nombre o código del nuevo proyecto (ej: AWS_EVENT):');
    const trimmed = (rawName || '').trim();
    if (!trimmed) {
      selectEl.value = lastValidVal;
      return;
    }

    const projId = trimmed.toUpperCase().replace(/[^A-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || trimmed.toUpperCase();
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vault: state.currentVault, id: projId, name: trimmed })
      });
      if (res.ok) {
        if (state.hubData && Array.isArray(state.hubData.projects)) {
          if (!state.hubData.projects.some((p) => p.id === projId)) {
            state.hubData.projects.push({ id: projId, name: trimmed });
          }
        }
        const optVal = mode === 'assoc' ? `project:${projId}` : projId;
        const label = trimmed !== projId ? `${projId} — ${trimmed}` : projId;
        const opt = document.createElement('option');
        opt.value = optVal;
        opt.textContent = `📁 ${label}`;
        const newOpt = selectEl.querySelector('option[value="__new_project__"]');
        if (newOpt) selectEl.insertBefore(opt, newOpt);
        else selectEl.appendChild(opt);
        selectEl.value = optVal;
        lastValidVal = optVal;
        showToast(`Proyecto ${projId} creado`, 'success');
      } else {
        selectEl.value = lastValidVal;
        showToast('No se pudo crear el proyecto', 'error');
      }
    } catch (err) {
      selectEl.value = lastValidVal;
      showToast('Error al crear proyecto', 'error');
    }
  });
}

function parseAssociationValue(val) {
  if (!val) return { topic_id: null, project_id: null };
  if (val.startsWith('topic:')) return { topic_id: val.slice(6), project_id: null };
  if (val.startsWith('project:')) return { topic_id: null, project_id: val.slice(8) };
  return { topic_id: null, project_id: null };
}

function buildTtlOptionsHtml(currentTtl = null) {
  const valStr = currentTtl === null || currentTtl === undefined ? '' : String(currentTtl);
  return `
    <option value="" ${valStr === '' ? 'selected' : ''}>⏳ Caduca: 2 semanas (defecto)</option>
    <option value="0" ${valStr === '0' ? 'selected' : ''}>♾️ Sin caducidad (siempre se traslada)</option>
    <option value="1" ${valStr === '1' ? 'selected' : ''}>⏳ 1 semana</option>
    <option value="3" ${valStr === '3' ? 'selected' : ''}>⏳ 3 semanas</option>
    <option value="4" ${valStr === '4' ? 'selected' : ''}>⏳ 4 semanas</option>
  `;
}

function parseTtlValue(val) {
  if (val === '' || val === null || val === undefined) return null;
  const parsed = parseInt(val, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

async function openFabQuickCreateModal(actionType) {
  if (actionType === 'today_task' || actionType === 'week_task') {
    const isWeek = actionType === 'week_task';
    const days = (state.hubData && state.hubData.days) ? state.hubData.days : [];
    const defaultDay = state.activeDayNumber || (state.hubData && state.hubData.active_day ? state.hubData.active_day.day_number : null);

    let targetOpts = `<option value="week" ${isWeek ? 'selected' : ''}>⏳ Tarea de Semana (Sin día fijo)</option>`;
    days.forEach((d) => {
      const isSel = !isWeek && (d.day_number === defaultDay);
      targetOpts += `<option value="day:${d.day_number}" ${isSel ? 'selected' : ''}>${d.location_emoji || '📅'} Día ${d.day_number} (${d.weekday_name || ''})</option>`;
    });

    const projects = await fetchVaultProjectsList();
    const topics = (state.hubData && Array.isArray(state.hubData.topics)) ? state.hubData.topics : [];
    const assocOpts = buildAssociationOptionsHtml(topics, projects);
    const ttlOpts = buildTtlOptionsHtml(null);

    openModal(isWeek ? '⏳ Nueva Tarea de la Semana' : '📋 Nueva Tarea de Hoy', `
      <div class="edit-form-box">
        <input id="fabTaskTitle" class="edit-input" type="text" placeholder="Título... (ej: Reunión: Sync #[PROYECTO] o escribe [ )" autocomplete="off">
        <textarea id="fabTaskDesc" class="edit-textarea" rows="3" placeholder="Descripción (una o varias líneas, opcional)... (Ctrl+Enter para guardar)"></textarea>
        <div id="fabTaskSubtasksEditor" class="edit-subtasks-editor"></div>
        <div id="fabTaskInlineDefCreator" class="edit-subtasks-editor"></div>
        <div class="edit-actions-row">
          <div class="edit-actions-left">
            <select id="fabTaskTarget" class="edit-select">${targetOpts}</select>
            <select id="fabTaskAssoc" class="edit-select" title="Topic semanal o Proyecto">${assocOpts}</select>
            <select id="fabTaskTtl" class="edit-select" title="Caducidad en arrastre semanal">${ttlOpts}</select>
            <button id="fabTaskStatusBtn" type="button" class="btn-status-pill">Pendiente [ ]</button>
            <label id="fabTaskDateWrap" class="edit-date-wrap hidden">
              <span class="edit-date-label">Resuelta:</span>
              <input id="fabTaskCompletedAt" type="date" class="edit-input edit-date-input" value="${getTodayIsoDate()}">
            </label>
          </div>
          <div class="edit-actions-right">
            <button id="btnFabCancel" class="btn-edit-cancel" type="button">Cancelar</button>
            <button id="btnFabSaveTask" class="btn-edit-save" type="button">Crear Tarea ✓</button>
          </div>
        </div>
      </div>
    `);

    const titleInput = document.getElementById('fabTaskTitle');
    const descInput = document.getElementById('fabTaskDesc');
    const fabSubtasksEditor = createSubtasksEditor(document.getElementById('fabTaskSubtasksEditor'), []);
    const fabInlineDefCreator = createInlineDefCreator(document.getElementById('fabTaskInlineDefCreator'), titleInput);
    const targetSelect = document.getElementById('fabTaskTarget');
    const assocSelect = document.getElementById('fabTaskAssoc');
    attachQuickProjectCreate(assocSelect, 'assoc');
    const ttlSelect = document.getElementById('fabTaskTtl');
    const statusBtn = document.getElementById('fabTaskStatusBtn');
    const dateWrap = document.getElementById('fabTaskDateWrap');
    const completedAtInput = document.getElementById('fabTaskCompletedAt');
    const btnSave = document.getElementById('btnFabSaveTask');
    const btnCancel = document.getElementById('btnFabCancel');

    let isDone = false;
    statusBtn.addEventListener('click', () => {
      isDone = !isDone;
      statusBtn.textContent = isDone ? '✓ Hecha [x]' : 'Pendiente [ ]';
      statusBtn.classList.toggle('done', isDone);
      dateWrap.classList.toggle('hidden', !isDone);
    });

    attachDefinitionAutocomplete(titleInput);
    attachDefinitionAutocomplete(descInput);
    setTimeout(() => titleInput.focus(), 30);

    async function submitFabTask() {
      await fabInlineDefCreator.ensurePendingDefinition();
      const title = titleInput.value.trim();
      if (!title) {
        titleInput.focus();
        return;
      }
      const assoc = parseAssociationValue(assocSelect.value);
      btnSave.disabled = true;
      try {
        const res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            title,
            description: combineDescriptionAndSubtasks(descInput.value, fabSubtasksEditor.getLines()),
            target: targetSelect.value,
            topic_id: assoc.topic_id,
            project_id: assoc.project_id,
            rollover_ttl_weeks: parseTtlValue(ttlSelect.value),
            completed_at: isDone ? (completedAtInput.value || getTodayIsoDate()) : null,
            is_done: isDone,
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        if (res.ok) {
          closeModal();
          await loadHub();
          showToast('Tarea creada correctamente', 'success');
        }
      } catch (err) {
        showToast('Error al crear la tarea', 'error');
      } finally {
        btnSave.disabled = false;
      }
    }

    btnSave.addEventListener('click', submitFabTask);
    btnCancel.addEventListener('click', closeModal);
    titleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitFabTask();
      }
    });
    descInput.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitFabTask();
      }
    });
    return;
  }

  if (actionType === 'topic') {
    const projects = await fetchVaultProjectsList();
    const projOpts = buildProjectOnlyOptionsHtml(projects);

    openModal('🎯 Nuevo Topic de la Semana', `
      <div class="edit-form-box">
        <input id="fabTopicTitle" class="edit-input" type="text" placeholder="Título del topic... (ej: Refactorización Motor #[Core])" autocomplete="off">
        <div class="edit-actions-row">
          <div class="edit-actions-left">
            <select id="fabTopicProject" class="edit-select" title="Proyecto del topic">${projOpts}</select>
          </div>
          <div class="edit-actions-right">
            <button id="btnFabCancel" class="btn-edit-cancel" type="button">Cancelar</button>
            <button id="btnFabSaveTopic" class="btn-edit-save" type="button">Crear Topic ✓</button>
          </div>
        </div>
      </div>
    `);

    const titleInput = document.getElementById('fabTopicTitle');
    const projectSelect = document.getElementById('fabTopicProject');
    attachQuickProjectCreate(projectSelect, 'project');
    const btnSave = document.getElementById('btnFabSaveTopic');
    const btnCancel = document.getElementById('btnFabCancel');

    attachDefinitionAutocomplete(titleInput);
    setTimeout(() => titleInput.focus(), 30);

    async function submitFabTopic() {
      const title = titleInput.value.trim();
      if (!title) {
        titleInput.focus();
        return;
      }
      btnSave.disabled = true;
      try {
        const res = await fetch('/api/topics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            title,
            project_id: projectSelect.value || null,
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        if (res.ok) {
          closeModal();
          await loadHub();
          showToast('Topic creado', 'success');
        }
      } catch (err) {
        showToast('Error al crear el topic', 'error');
      } finally {
        btnSave.disabled = false;
      }
    }

    btnSave.addEventListener('click', submitFabTopic);
    btnCancel.addEventListener('click', closeModal);
    titleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitFabTopic();
      }
    });
    return;
  }

  if (actionType === 'note') {
    const projects = await fetchVaultProjectsList();
    const topics = (state.hubData && Array.isArray(state.hubData.topics)) ? state.hubData.topics : [];
    const assocOpts = buildAssociationOptionsHtml(topics, projects);

    openModal('📝 Nueva Nota de la Semana', `
      <div class="edit-form-box">
        <input id="fabNoteTitle" class="edit-input" type="text" placeholder="Título de la nota... (ej: Acuerdos Sprint #[Proyecto])" autocomplete="off">
        <textarea id="fabNoteContent" class="edit-textarea" rows="4" placeholder="Contenido / viñetas (una por línea)... (Ctrl+Enter para guardar)"></textarea>
        <div class="edit-actions-row">
          <div class="edit-actions-left">
            <select id="fabNoteAssoc" class="edit-select" title="Topic semanal o Proyecto">${assocOpts}</select>
          </div>
          <div class="edit-actions-right">
            <button id="btnFabCancel" class="btn-edit-cancel" type="button">Cancelar</button>
            <button id="btnFabSaveNote" class="btn-edit-save" type="button">Guardar Nota ✓</button>
          </div>
        </div>
      </div>
    `);

    const titleInput = document.getElementById('fabNoteTitle');
    const contentInput = document.getElementById('fabNoteContent');
    const assocSelect = document.getElementById('fabNoteAssoc');
    attachQuickProjectCreate(assocSelect, 'assoc');
    const btnSave = document.getElementById('btnFabSaveNote');
    const btnCancel = document.getElementById('btnFabCancel');

    attachDefinitionAutocomplete(titleInput);
    attachDefinitionAutocomplete(contentInput);
    setTimeout(() => titleInput.focus(), 30);

    async function submitFabNote() {
      const title = titleInput.value.trim() || 'Nota';
      const raw = contentInput.value.trim();
      const bullets = raw ? raw.split('\n').map(l => l.trim()).filter(l => l.length > 0) : [];
      if (!titleInput.value.trim() && bullets.length === 0) {
        titleInput.focus();
        return;
      }
      const assoc = parseAssociationValue(assocSelect.value);
      btnSave.disabled = true;
      try {
        const res = await fetch('/api/notes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            title,
            content: bullets,
            topic_id: assoc.topic_id,
            project_id: assoc.project_id,
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        if (res.ok) {
          closeModal();
          await loadHub();
          showToast('Nota guardada', 'success');
        }
      } catch (err) {
        showToast('Error al crear la nota', 'error');
      } finally {
        btnSave.disabled = false;
      }
    }

    btnSave.addEventListener('click', submitFabNote);
    btnCancel.addEventListener('click', closeModal);
    titleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        contentInput.focus();
      }
    });
    contentInput.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitFabNote();
      }
    });
    return;
  }

  if (actionType === 'definition') {
    openModal('🎫 Nueva Definición o Enlace', `
      <div class="edit-form-box">
        <input id="fabDefUrl" class="edit-input" type="text" placeholder="Pega aquí la URL de Jira o enlace (opcional)..." autocomplete="off">
        <input id="fabDefCode" class="edit-input" type="text" placeholder="Código o Ticket... (ej: [🎫ATLM-14036] o 📂DOCS)" autocomplete="off">
        <div class="edit-actions-row">
          <div class="edit-actions-left"></div>
          <div class="edit-actions-right">
            <button id="btnFabCancel" class="btn-edit-cancel" type="button">Cancelar</button>
            <button id="btnFabSaveDef" class="btn-edit-save" type="button">Guardar Enlace ✓</button>
          </div>
        </div>
      </div>
    `);

    const urlInput = document.getElementById('fabDefUrl');
    const codeInput = document.getElementById('fabDefCode');
    const btnSave = document.getElementById('btnFabSaveDef');
    const btnCancel = document.getElementById('btnFabCancel');

    setTimeout(() => urlInput.focus(), 30);

    const handleUrlDetect = () => {
      const urlVal = urlInput.value.trim();
      const ticket = extractJiraTicketFromUrl(urlVal);
      if (ticket) {
        const curCode = codeInput.value.trim();
        if (!curCode || curCode.startsWith('[🎫') || !curCode.includes('[')) {
          codeInput.value = `[🎫${ticket}]`;
        }
      }
    };
    urlInput.addEventListener('input', handleUrlDetect);
    urlInput.addEventListener('paste', () => setTimeout(handleUrlDetect, 50));

    const handleCodeDetect = () => {
      const codeVal = codeInput.value.trim();
      if (codeVal.startsWith('http://') || codeVal.startsWith('https://')) {
        const ticket = extractJiraTicketFromUrl(codeVal);
        if (ticket) {
          codeInput.value = `[🎫${ticket}]`;
          if (!urlInput.value.trim()) urlInput.value = codeVal;
        }
      }
    };
    codeInput.addEventListener('input', handleCodeDetect);
    codeInput.addEventListener('paste', () => setTimeout(handleCodeDetect, 50));

    async function submitFabDef() {
      let code = codeInput.value.trim();
      let url = urlInput.value.trim();

      if (!code && url) {
        const ticketFromUrl = extractJiraTicketFromUrl(url);
        if (ticketFromUrl) code = `[🎫${ticketFromUrl}]`;
      }
      if (code.startsWith('http://') || code.startsWith('https://')) {
        const ticketInCode = extractJiraTicketFromUrl(code);
        if (ticketInCode) {
          if (!url) url = code;
          code = `[🎫${ticketInCode}]`;
        }
      }

      if (!code) {
        codeInput.focus();
        return;
      }

      const cleanTicket = code.replace(/[\[\]🎫]/g, '').trim();
      if (/^[A-Za-z][A-Za-z0-9_]*-\d+$/i.test(cleanTicket)) {
        code = `[🎫${cleanTicket.toUpperCase()}]`;
      } else if (!code.startsWith('[')) {
        code = `[${code}]`;
      }

      btnSave.disabled = true;
      try {
        const res = await fetch('/api/definitions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            code,
            url: url || null,
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        if (res.ok) {
          closeModal();
          await loadHub();
          showToast(`Enlace ${code} guardado`, 'success');
        }
      } catch (err) {
        showToast('Error al guardar definición', 'error');
      } finally {
        btnSave.disabled = false;
      }
    }

    btnSave.addEventListener('click', submitFabDef);
    btnCancel.addEventListener('click', closeModal);
    urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitFabDef();
      }
    });
    codeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitFabDef();
      }
    });
  }
}
