/**
 * Brackets Web Hub — Visual Settings & Web Audio Celebration Helpers
 * Loaded before app.js as classic global helpers.
 */

const VISUAL_SETTINGS_KEY = 'brackets_visual_settings_v1';
const DEFAULT_VISUAL_SETTINGS = {
  sectionGap: 12,
  itemGap: 4,
  itemPadY: 3,
  sectionTitleSize: 17,
  sectionTitlePadY: 4,
  itemTitleSize: 14,
  tintIntensity: 7,
  festiveMode: true,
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
      festiveMode: typeof parsed.festiveMode === 'boolean' ? parsed.festiveMode : DEFAULT_VISUAL_SETTINGS.festiveMode,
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

  const festive = settings.festiveMode !== false;
  if (document.body) {
    document.body.classList.toggle('festive-mode', festive);
  }
  if (typeof syncSnowEffect === 'function') {
    syncSnowEffect(festive);
  }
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
  const festiveOn = current.festiveMode !== false;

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

          <div class="vs-setting-row">
            <div class="vs-setting-info">
              <div class="vs-setting-name">❄️ Modo Navidad</div>
              <div class="vs-setting-desc">Nieve suave en el fondo y gorro de Santa en el logo</div>
            </div>
            <button id="vsFestiveToggle" type="button" class="vs-toggle-btn ${festiveOn ? 'active' : ''}">
              ${festiveOn ? 'Activado' : 'Desactivado'}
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

  const vsFestiveBtn = document.getElementById('vsFestiveToggle');
  if (vsFestiveBtn) {
    vsFestiveBtn.addEventListener('click', () => {
      current.festiveMode = !(current.festiveMode !== false);
      vsFestiveBtn.classList.toggle('active', current.festiveMode);
      vsFestiveBtn.textContent = current.festiveMode ? 'Activado' : 'Desactivado';
      applyVisualSettings(current);
      saveVisualSettings(current);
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

// ---------------------------------------------------------------------------
// Efecto Nieve Ligero (Canvas 2D, pausa en segundo plano)
// ---------------------------------------------------------------------------
let _snowAnimId = null;
let _snowResizeBound = false;

function syncSnowEffect(enabled) {
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const existing = document.getElementById('bracketsSnowCanvas');

  if (!enabled || reducedMotion) {
    if (_snowAnimId) {
      cancelAnimationFrame(_snowAnimId);
      _snowAnimId = null;
    }
    if (existing) existing.remove();
    return;
  }

  if (existing && _snowAnimId) return;

  const canvas = existing || document.createElement('canvas');
  canvas.id = 'bracketsSnowCanvas';
  canvas.className = 'brackets-snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  if (!existing && document.body) {
    document.body.insertBefore(canvas, document.body.firstChild);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const resizeCanvas = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resizeCanvas();
  if (!_snowResizeBound) {
    _snowResizeBound = true;
    window.addEventListener('resize', () => {
      const c = document.getElementById('bracketsSnowCanvas');
      if (c) {
        c.width = window.innerWidth;
        c.height = window.innerHeight;
      }
    });
  }

  const count = window.innerWidth < 640 ? 20 : 32;
  const flakes = Array.from({ length: count }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 0.9 + Math.random() * 1.7,
    speedY: 0.25 + Math.random() * 0.50,
    drift: Math.random() * Math.PI * 2,
    driftSpeed: 0.007 + Math.random() * 0.012,
    alpha: 0.14 + Math.random() * 0.26
  }));

  const tick = () => {
    if (!document.getElementById('bracketsSnowCanvas')) {
      _snowAnimId = null;
      return;
    }
    if (!document.hidden) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const isLight = document.documentElement.getAttribute('data-theme') === 'light' ||
        (document.body && document.body.classList.contains('light-mode'));

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speedY;
        f.drift += f.driftSpeed;
        f.x += Math.sin(f.drift) * 0.35;

        if (f.y > canvas.height + 6) {
          f.y = -6;
          f.x = Math.random() * canvas.width;
        }
        if (f.x > canvas.width + 6) f.x = -6;
        else if (f.x < -6) f.x = canvas.width + 6;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = isLight
          ? `rgba(100, 116, 139, ${(f.alpha * 0.42).toFixed(2)})`
          : `rgba(255, 255, 255, ${f.alpha.toFixed(2)})`;
        ctx.fill();
      }
    }
    _snowAnimId = requestAnimationFrame(tick);
  };

  _snowAnimId = requestAnimationFrame(tick);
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
