/**
 * Brackets Web Hub — Adaptador Híbrido GitHub REST API v3 & Multi-Vault
 * =====================================================================
 * Permite operar la PWA de forma 100% serverless desde el móvil o navegador
 * leyendo y escribiendo archivos .md y YAML directamente contra repositorios
 * privados de GitHub (/repos/{owner}/{repo}/contents/{path}), mientras mantiene
 * intacto el funcionamiento local en PC cuando se usa el servidor Python.
 */

(function (global) {
  'use strict';

  const STORAGE_KEY_CONFIG = 'brackets_github_config_v1';
  const STORAGE_KEY_ACTIVE_VAULT = 'brackets_preferred_vault_v1';
  const STORAGE_KEY_TASK_TIME = 'brackets_gh_task_time_v1';

  function loadTaskTimeMap() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return {};
      const raw = localStorage.getItem(STORAGE_KEY_TASK_TIME);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveTaskTimeMap(timeMap) {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return;
      localStorage.setItem(STORAGE_KEY_TASK_TIME, JSON.stringify(timeMap || {}));
    } catch (_) {}
  }

  function getTaskTimeMinutes(vaultId, taskId) {
    const vid = typeof vaultId === 'object' && vaultId ? vaultId.id : vaultId;
    if (!vid || !taskId) return 0;
    const map = loadTaskTimeMap();
    const val = Number(map[`${vid}:${taskId}`]);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }

  function incrementTaskTimeMinutes(vaultId, taskId, minutes) {
    const map = loadTaskTimeMap();
    const key = `${vaultId}:${taskId}`;
    const prev = Number(map[key]);
    const next = (Number.isFinite(prev) && prev > 0 ? prev : 0) + minutes;
    map[key] = next;
    saveTaskTimeMap(map);
    return next;
  }

  const STORAGE_KEY_TOPIC_LINKS = 'brackets_gh_topic_links_v1';

  function loadTopicLinksMap() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return {};
      const raw = localStorage.getItem(STORAGE_KEY_TOPIC_LINKS);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveTopicLinksMap(map) {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return;
      localStorage.setItem(STORAGE_KEY_TOPIC_LINKS, JSON.stringify(map || {}));
    } catch (_) {}
  }

  function getTopicLinkId(vaultId, kind, title) {
    const vid = typeof vaultId === 'object' && vaultId ? vaultId.id : vaultId;
    const normTitle = String(title || '').trim().toLowerCase();
    if (!vid || !normTitle) return null;
    const map = loadTopicLinksMap();
    return map[`${vid}:${kind}:${normTitle}`] || null;
  }

  function setTopicLinkId(vaultId, kind, title, topicId) {
    const vid = typeof vaultId === 'object' && vaultId ? vaultId.id : vaultId;
    const normTitle = String(title || '').trim().toLowerCase();
    if (!vid || !normTitle) return;
    const map = loadTopicLinksMap();
    const key = `${vid}:${kind}:${normTitle}`;
    if (topicId) map[key] = topicId;
    else delete map[key];
    saveTopicLinksMap(map);
  }

  // Catálogo base de tipos de tarea y premojis (compatible con task_types.yaml)
  const DEFAULT_TASK_TYPES = [
    { key: 'meeting', label: 'Reunión', premoji: '🫱🏼‍🫲🏽', prefixes: ['reunión:', 'reunion:', 'meeting:'], aliases: ['🤝', '🫱🏼‍🫲🏽'] },
    { key: 'habit', label: 'Hábito', premoji: '🌱', prefixes: ['hábito:', 'habito:', 'habit:'], aliases: ['🌱'] },
    { key: 'bug', label: 'Bug / Incidencia', premoji: '🐛', prefixes: ['bug:', 'fix:'], aliases: ['🐛'] },
    { key: 'call', label: 'Llamada', premoji: '📞', prefixes: ['llamada:', 'call:'], aliases: ['📞', '☎️'] },
    { key: 'urgent', label: 'Urgente', premoji: '🔥', prefixes: ['urgente:', 'urgent:'], aliases: ['🔥', '🚨'] },
    { key: 'health', label: 'Salud', premoji: '💪', prefixes: ['salud:', 'entreno:', 'gym:'], aliases: ['💪', '🏃'] },
    { key: 'errand', label: 'Recado', premoji: '🛒', prefixes: ['recado:', 'compra:', 'compras:'], aliases: ['🛒'] },
    { key: 'finance', label: 'Finanzas', premoji: '💰', prefixes: ['finanzas:', 'pago:', 'gasto:'], aliases: ['💰'] },
    { key: 'event', label: 'Evento', premoji: '🎟️', prefixes: ['evento:', 'event:'], aliases: ['🎟️', '🎪'] }
  ];

  // Menú declarativo por defecto cuando se opera en modo GitHub directo
  const DEFAULT_WEB_TOP_MENU = [
    {
      id: 'bitacoras',
      label: '📅 Bitácoras',
      items: [
        { id: 'next_weekly', label: '➕ Nueva Bitácora Semanal (arrastrar pendientes)', command: 'next_weekly' },
        { id: 'switch_week', label: '🗓️ Cambiar / Navegar Semana', command: 'switch_week' },
        { id: 'add_extra_day', label: '🛠️ Añadir Día Extra / Intervención', command: 'add_extra_day' }
      ]
    },
    {
      id: 'sync_recurring',
      label: '🔄 Sync y Recurrentes',
      items: [
        { id: 'sync_current_week', label: '🔄 Refrescar Semana desde GitHub', command: 'sync_current_week' },
        { id: 'apply_recurring', label: '⚡ Inyectar Tareas Recurrentes en esta Semana', command: 'apply_recurring' },
        { id: 'manage_recurring', label: '🔁 Gestionar Tareas Recurrentes y Reuniones', command: 'manage_recurring' },
        { id: 'apply_calendar', label: '📆 Reaplicar Calendario Laboral a esta Semana', command: 'apply_calendar' }
      ]
    },
    {
      id: 'projects_backlog',
      label: '📁 Proyectos y Backlog',
      items: [
        { id: 'projects_overview', label: '📊 Estado Global de Proyectos y Métricas', command: 'projects_overview' },
        { id: 'backlog_manager', label: '🗂️ Gestionar Backlog (Sin fecha asignada)', command: 'backlog_manager' },
        { id: 'ideas_manager', label: '💡 Gestionar Ideas ([🧩GENERAL]🧠Ideas.md)', command: 'ideas_manager' },
        { id: 'schedule_week_to_today', label: '➡️ Agendar Tarea Semanal a Día Activo', command: 'schedule_week_to_today' }
      ]
    },
    {
      id: 'tools',
      label: '🛠️ Herramientas y GitHub',
      items: [
        { id: 'pomodoro_focus', label: '🍅 Temporizador Pomodoro (Modo Focus)', command: 'pomodoro_focus' },
        { id: 'work_calendar', label: '🏖️ Calendario Laboral (Festivos / Vacaciones)', command: 'work_calendar' },
        { id: 'github_settings', label: '☁️ Configurar GitHub API / Vaults Remotos', command: 'github_settings' }
      ]
    }
  ];

  // Feature flags por defecto cuando data/config.yaml no está presente o no los define
  const DEFAULT_FEATURE_FLAGS = {
    bitacoras_enabled: true,
    weight: true,
    location: true,
    pomodoro: true
  };

  // ===========================================================================
  // 1. Codificación / Decodificación Base64 UTF-8 Segura
  // ===========================================================================
  function utf8ToBase64(str) {
    const text = String(str ?? '');
    if (typeof TextEncoder !== 'undefined') {
      const bytes = new TextEncoder().encode(text);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
      }
      return global.btoa(binary);
    }
    return global.btoa(unescape(encodeURIComponent(text)));
  }

  function base64ToUtf8(b64) {
    const clean = String(b64 ?? '').replace(/\s+/g, '');
    if (!clean) return '';
    const binary = global.atob(clean);
    if (typeof TextDecoder !== 'undefined') {
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder('utf-8').decode(bytes);
    }
    return decodeURIComponent(escape(binary));
  }

  // ===========================================================================
  // 2. Gestor de Configuración Multi-Vault y Personal Access Token (PAT)
  // ===========================================================================
  const DEFAULT_REMOTE_VAULTS = [
    {
      id: 'gh:MyPersonalNotes',
      name: '☁️ MyPersonalNotes',
      owner: 'Brackets-Core',
      repo: 'MyPersonalNotes',
      branch: 'main',
      base_path: '',
      vault_type: 'personal',
      days_per_week: 7,
      description: 'Notas, hábitos y planificación personal (7 días) vía GitHub API'
    },
    {
      id: 'gh:MyJobNotes',
      name: '☁️ MyJobNotes',
      owner: 'Brackets-Core',
      repo: 'MyJobNotes',
      branch: 'master',
      base_path: '',
      vault_type: 'work',
      days_per_week: 5,
      description: 'Bitácoras y proyectos de trabajo vía GitHub API'
    }
  ];

  const GitHubConfigStore = {
    getConfig() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_CONFIG);
        if (!raw) {
          return {
            github_token: '',
            remote_vaults: JSON.parse(JSON.stringify(DEFAULT_REMOTE_VAULTS))
          };
        }
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.remote_vaults) || parsed.remote_vaults.length === 0) {
          parsed.remote_vaults = JSON.parse(JSON.stringify(DEFAULT_REMOTE_VAULTS));
        }
        const cleanedVaults = parsed.remote_vaults.map((rv) => ({
          ...rv,
          name: (rv.name || '').replace(/\s*\((GitHub|Local)\)\s*/gi, '').trim()
        }));
        return {
          github_token: (parsed.github_token || '').trim(),
          remote_vaults: cleanedVaults
        };
      } catch (e) {
        return {
          github_token: '',
          remote_vaults: JSON.parse(JSON.stringify(DEFAULT_REMOTE_VAULTS))
        };
      }
    },

    saveConfig(cfg) {
      const normalized = {
        github_token: (cfg.github_token || '').trim(),
        remote_vaults: Array.isArray(cfg.remote_vaults) ? cfg.remote_vaults : DEFAULT_REMOTE_VAULTS
      };
      localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(normalized));
      return normalized;
    },

    getToken() {
      return this.getConfig().github_token;
    },

    setToken(token) {
      const cfg = this.getConfig();
      cfg.github_token = (token || '').trim();
      return this.saveConfig(cfg);
    },

    hasToken() {
      return Boolean(this.getToken());
    },

    getRemoteVaults() {
      return this.getConfig().remote_vaults;
    },

    getVaultById(vaultId) {
      if (!vaultId) return null;
      const vaults = this.getRemoteVaults();
      return vaults.find((v) => v.id === vaultId || `gh:${v.id}` === vaultId) || null;
    },

    isGitHubVault(vaultId) {
      if (!vaultId) return false;
      return String(vaultId).startsWith('gh:') || Boolean(this.getVaultById(vaultId));
    },

    upsertRemoteVault(vaultObj) {
      const cfg = this.getConfig();
      const rawId = (vaultObj.id || `${vaultObj.repo || 'vault'}`).replace(/^gh:/, '').trim();
      const id = `gh:${rawId}`;
      const entry = {
        id,
        name: (vaultObj.name || `☁️ ${vaultObj.repo}`).trim(),
        owner: (vaultObj.owner || '').trim(),
        repo: (vaultObj.repo || '').trim(),
        branch: (vaultObj.branch || 'main').trim(),
        base_path: (vaultObj.base_path || '').replace(/^\/+|\/+$/g, '').trim(),
        vault_type: vaultObj.vault_type || 'personal',
        days_per_week: Number(vaultObj.days_per_week) || (vaultObj.vault_type === 'work' ? 5 : 7),
        description: vaultObj.description || `Repositorio ${vaultObj.owner}/${vaultObj.repo} (${vaultObj.branch || 'main'})`
      };
      const idx = cfg.remote_vaults.findIndex((v) => v.id === id);
      if (idx >= 0) {
        cfg.remote_vaults[idx] = entry;
      } else {
        cfg.remote_vaults.push(entry);
      }
      this.saveConfig(cfg);
      return entry;
    },

    removeRemoteVault(vaultId) {
      const cfg = this.getConfig();
      cfg.remote_vaults = cfg.remote_vaults.filter((v) => v.id !== vaultId);
      this.saveConfig(cfg);
    },

    getPreferredVault() {
      return localStorage.getItem(STORAGE_KEY_ACTIVE_VAULT) || null;
    },

    setPreferredVault(vaultId) {
      if (vaultId) {
        localStorage.setItem(STORAGE_KEY_ACTIVE_VAULT, vaultId);
      }
    }
  };

  // ===========================================================================
  // 3. Cliente REST API v3 de GitHub con Control de SHA y Caché
  // ===========================================================================
  const originalFetch = global.fetch.bind(global);

  const GitHubRestClient = {
    FILE_CACHE_TTL_MS: 20000,
    shaCache: new Map(),
    _fileCache: new Map(),
    _inFlight: new Map(),

    get fileCache() {
      return this._fileCache;
    },

    _cacheKey(vault, relPath) {
      const cleanPath = this._resolvePath(vault, relPath);
      return `${vault.owner}/${vault.repo}@${vault.branch || 'main'}:${cleanPath}`;
    },

    _resolvePath(vault, relPath) {
      const base = (vault.base_path || '').replace(/^\/+|\/+$/g, '');
      const rel = String(relPath || '').replace(/^\/+|\/+$/g, '');
      if (!base) return rel;
      if (!rel) return base;
      return `${base}/${rel}`;
    },

    _encodeUriPath(fullPath) {
      if (!fullPath) return '';
      return fullPath
        .split('/')
        .filter(Boolean)
        .map((seg) => encodeURIComponent(seg))
        .join('/');
    },

    clearCache() {
      this._fileCache.clear();
      this._inFlight.clear();
    },

    invalidateFileCache(vault, relPath) {
      const key = this._cacheKey(vault, relPath);
      this._fileCache.delete(key);
      this._inFlight.delete(key);
    },

    async request(path, options = {}, tokenOverride = null) {
      const token = (tokenOverride !== null ? tokenOverride : GitHubConfigStore.getToken()).trim();
      if (!token) {
        const err = new Error('No hay Personal Access Token (PAT) de GitHub configurado.');
        err.code = 'NO_GITHUB_TOKEN';
        throw err;
      }

      const url = path.startsWith('https://') ? path : `https://api.github.com${path}`;
      const headers = Object.assign(
        {
          Accept: 'application/vnd.github.v3+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28'
        },
        options.headers || {}
      );

      if (options.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }

      const res = await originalFetch(url, Object.assign({}, options, { headers, cache: 'no-store' }));
      if (res.status === 404) {
        const err = new Error(`Recurso no encontrado en GitHub (404): ${path}`);
        err.status = 404;
        throw err;
      }
      if (res.status === 409) {
        const err = new Error('Conflicto de versión (SHA) en GitHub (409). El archivo cambió remotamente; sincroniza para obtener la última versión.');
        err.status = 409;
        throw err;
      }
      if (!res.ok) {
        let detail = '';
        try {
          const errJson = await res.json();
          detail = errJson.message || '';
        } catch (_) {}
        const err = new Error(`GitHub API Error (${res.status}): ${detail || res.statusText}`);
        err.status = res.status;
        throw err;
      }

      if (res.status === 204) return null;
      return await res.json();
    },

    async verifyRepoAccess(vault, tokenOverride = null) {
      const data = await this.request(
        `/repos/${encodeURIComponent(vault.owner)}/${encodeURIComponent(vault.repo)}`,
        { method: 'GET' },
        tokenOverride
      );
      return {
        full_name: data.full_name,
        private: data.private,
        default_branch: data.default_branch,
        permissions: data.permissions || {}
      };
    },

    async listContents(vault, relDir = '') {
      const fullDir = this._resolvePath(vault, relDir);
      const encodedPath = this._encodeUriPath(fullDir);
      const branch = encodeURIComponent(vault.branch || 'main');
      const contentsPath = encodedPath ? `/contents/${encodedPath}` : '/contents';
      const endpoint = `/repos/${encodeURIComponent(vault.owner)}/${encodeURIComponent(vault.repo)}${contentsPath}?ref=${branch}`;
      try {
        const items = await this.request(endpoint, { method: 'GET' });
        return Array.isArray(items) ? items : [items];
      } catch (err) {
        if (err.status === 404) return [];
        throw err;
      }
    },

    async getFile(vault, relPath, options = {}) {
      const key = this._cacheKey(vault, relPath);
      const forceRefresh = typeof options === 'boolean'
        ? options
        : (options.forceRefresh === true || options.useCache === false);

      if (!forceRefresh) {
        const cached = this._fileCache.get(key);
        if (cached && (Date.now() - cached.ts) < this.FILE_CACHE_TTL_MS) {
          return cached.value;
        }
        if (cached) {
          this._fileCache.delete(key);
        }
        if (this._inFlight.has(key)) {
          return await this._inFlight.get(key);
        }
      }

      const fullPath = this._resolvePath(vault, relPath);
      const encodedPath = this._encodeUriPath(fullPath);
      const branch = encodeURIComponent(vault.branch || 'main');
      const endpoint = `/repos/${encodeURIComponent(vault.owner)}/${encodeURIComponent(vault.repo)}/contents/${encodedPath}?ref=${branch}`;

      const fetchPromise = (async () => {
        const data = await this.request(endpoint, { method: 'GET' });
        const content = base64ToUtf8(data.content || '');
        const result = {
          content,
          sha: data.sha,
          path: data.path,
          name: data.name
        };
        this.shaCache.set(key, data.sha);
        this._fileCache.set(key, { value: result, ts: Date.now() });
        return result;
      })();

      if (!forceRefresh) {
        this._inFlight.set(key, fetchPromise);
      }

      try {
        return await fetchPromise;
      } finally {
        if (this._inFlight.get(key) === fetchPromise) {
          this._inFlight.delete(key);
        }
      }
    },

    async putFile(vault, relPath, contentStr, commitMessage = 'Update from Brackets Web Hub', explicitSha = null) {
      const key = this._cacheKey(vault, relPath);
      const fullPath = this._resolvePath(vault, relPath);
      const encodedPath = this._encodeUriPath(fullPath);
      const endpoint = `/repos/${encodeURIComponent(vault.owner)}/${encodeURIComponent(vault.repo)}/contents/${encodedPath}`;

      let sha = explicitSha || this.shaCache.get(key) || null;
      if (!sha) {
        try {
          const existing = await this.getFile(vault, relPath, { forceRefresh: true });
          sha = existing.sha;
        } catch (err) {
          if (err.status !== 404) throw err;
        }
      }

      const payload = {
        message: commitMessage,
        content: utf8ToBase64(contentStr),
        branch: vault.branch || 'main'
      };
      if (sha) {
        payload.sha = sha;
      }

      let resData;
      try {
        resData = await this.request(endpoint, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
      } catch (err) {
        // Si hubo desajuste de SHA en caché, refrescar SHA una vez y reintentar
        if (err.status === 409) {
          this._fileCache.delete(key);
          this._inFlight.delete(key);
          const latest = await this.getFile(vault, relPath, { forceRefresh: true });
          payload.sha = latest.sha;
          resData = await this.request(endpoint, {
            method: 'PUT',
            body: JSON.stringify(payload)
          });
        } else {
          throw err;
        }
      }

      const newSha = resData && resData.content ? resData.content.sha : null;
      this._inFlight.delete(key);
      if (newSha) {
        this.shaCache.set(key, newSha);
        this._fileCache.set(key, {
          value: {
            content: contentStr,
            sha: newSha,
            path: fullPath,
            name: fullPath.split('/').pop()
          },
          ts: Date.now()
        });
      } else {
        this._fileCache.delete(key);
      }
      return {
        sha: newSha,
        commit: resData && resData.commit ? resData.commit.sha : null
      };
    },

    async deleteFile(vault, relPath, commitMessage = 'Delete from Brackets Web Hub', explicitSha = null) {
      const key = this._cacheKey(vault, relPath);
      const fullPath = this._resolvePath(vault, relPath);
      const encodedPath = this._encodeUriPath(fullPath);
      const endpoint = `/repos/${encodeURIComponent(vault.owner)}/${encodeURIComponent(vault.repo)}/contents/${encodedPath}`;

      let sha = explicitSha || this.shaCache.get(key) || null;
      if (!sha) {
        const existing = await this.getFile(vault, relPath, { forceRefresh: true });
        sha = existing.sha;
      }

      const payload = {
        message: commitMessage,
        sha,
        branch: vault.branch || 'main'
      };

      const resData = await this.request(endpoint, {
        method: 'DELETE',
        body: JSON.stringify(payload)
      });

      this._fileCache.delete(key);
      this._inFlight.delete(key);
      this.shaCache.delete(key);

      return {
        deleted: true,
        path: fullPath,
        commit: resData && resData.commit ? resData.commit.sha : null
      };
    }
  };

  // ===========================================================================
  // 4. Utilidades de Fecha ISO 8601 y Nombres de Archivo [YYYY][MM]WeekXX.md
  // ===========================================================================
  const WEEKDAY_LETTERS = { 1: 'L', 2: 'M', 3: 'X', 4: 'J', 5: 'V', 6: 'S', 7: 'D' };
  const WEEKDAY_NAMES = {
    1: 'Lunes',
    2: 'Martes',
    3: 'Miércoles',
    4: 'Jueves',
    5: 'Viernes',
    6: 'Sábado',
    7: 'Domingo'
  };
  const WEEKDAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

  function getIsoWeekInfo(dateObj = new Date()) {
    const d = new Date(Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNumber = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return {
      year: d.getUTCFullYear(),
      week_number: weekNumber,
      iso_weekday: dayNum
    };
  }

  function getDateFromIsoWeek(year, weekNumber, isoDay = 1) {
    const simple = new Date(Date.UTC(year, 0, 1 + (weekNumber - 1) * 7));
    const dow = simple.getUTCDay() || 7;
    const isoWeekStart = new Date(simple);
    if (dow <= 4) {
      isoWeekStart.setUTCDate(simple.getUTCDate() - dow + 1);
    } else {
      isoWeekStart.setUTCDate(simple.getUTCDate() + 8 - dow);
    }
    const target = new Date(isoWeekStart);
    target.setUTCDate(isoWeekStart.getUTCDate() + (isoDay - 1));
    return target;
  }

  function formatWeekFilename(year, month, weekNumber) {
    const mm = String(month).padStart(2, '0');
    const ww = String(weekNumber).padStart(2, '0');
    return `[${year}][${mm}]Week${ww}.md`;
  }

  function parseWeekFilename(filename) {
    const m = String(filename || '').match(/^\[(\d{4})\]\[(\d{2})\]Week(\d{1,2})\.md$/i);
    if (!m) return null;
    const year = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    const week_number = parseInt(m[3], 10);
    return {
      year,
      month,
      week_number,
      key: `${year}-W${String(week_number).padStart(2, '0')}`,
      file: filename
    };
  }

  function syncTaskFlags(task) {
    task.is_done = task.status === 'done';
    task.is_cancelled = task.status === 'cancelled';
    return task;
  }

  function isInterventionDay(day) {
    if (!day) return false;
    if (day.location_emoji === '🛠️') return true;
    const note = (day.location_note || '').toLowerCase();
    return note.includes('intervención') || note.includes('intervencion') || note.includes('guardia');
  }

  function sortTasksPendingFirst(tasksArray) {
    if (!Array.isArray(tasksArray)) return;
    const rank = (t) => {
      if (!t) return 3;
      if (t.status === 'pending' && !t.is_done && !t.is_cancelled) return 0;
      if (t.status === 'done' || t.is_done) return 1;
      if (t.status === 'cancelled' || t.is_cancelled) return 2;
      return 3;
    };
    tasksArray.sort((a, b) => rank(a) - rank(b));
  }

  function rolloverDayTasksInWeekState(weekState, currentDayNumber, recurringTitlesSet = new Set()) {
    if (!weekState || !Array.isArray(weekState.days)) return 0;
    const currIdx = weekState.days.findIndex((d) => d.day_number === currentDayNumber);
    if (currIdx <= 0) return 0;

    const currentDay = weekState.days[currIdx];
    if (isInterventionDay(currentDay)) return 0;

    let rolledCount = 0;
    for (let i = 0; i < currIdx; i++) {
      const prevDay = weekState.days[i];
      if (isInterventionDay(prevDay) || !Array.isArray(prevDay.tasks)) continue;

      const remaining = [];
      for (const task of prevDay.tasks) {
        const isPending = task.status === 'pending' && !task.is_done && !task.is_cancelled;
        const isMeeting = task.task_type === 'meeting';
        const isRecurring = Boolean(task.recurring_id) || recurringTitlesSet.has((task.title || '').trim().toLowerCase());

        if (isPending && !isMeeting && !isRecurring) {
          task.day_number = currentDay.day_number;
          task.is_week_task = false;
          const dup = currentDay.tasks.some(
            (existing) => existing.title.trim().toLowerCase() === task.title.trim().toLowerCase() && (existing.project_id || null) === (task.project_id || null)
          );
          if (!dup) {
            currentDay.tasks.push(task);
          }
          rolledCount++;
        } else {
          remaining.push(task);
        }
      }
      prevDay.tasks = remaining;
      prevDay.task_count = prevDay.tasks.length;
    }

    if (rolledCount > 0) {
      sortTasksPendingFirst(currentDay.tasks);
      currentDay.task_count = currentDay.tasks.length;
    }
    return rolledCount;
  }


  // ===========================================================================
  // 4b. Soporte para task_types.yaml, work_calendar.yaml y Ubicación Diaria
  // ===========================================================================
  function unquoteYamlValue(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (trimmed.length >= 2 && trimmed[0] === '"' && trimmed[trimmed.length - 1] === '"') {
      return trimmed.slice(1, -1).replace(/\\"/g, '"');
    }
    if (trimmed.length >= 2 && trimmed[0] === "'" && trimmed[trimmed.length - 1] === "'") {
      return trimmed.slice(1, -1).replace(/''/g, "'");
    }
    return trimmed.replace(/\s+#.*$/, '').trim();
  }

  function parseInlineYamlArray(raw) {
    const s = String(raw || '').trim();
    if (!s.startsWith('[') || !s.endsWith(']')) return [];
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    const items = [];
    let cur = '';
    let quote = null;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (quote) {
        if (ch === '\\' && quote === '"' && i + 1 < inner.length) {
          cur += ch + inner[++i];
        } else if (ch === quote) {
          cur += ch;
          quote = null;
        } else {
          cur += ch;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        cur += ch;
      } else if (ch === ',') {
        const v = unquoteYamlValue(cur);
        if (v) items.push(v);
        cur = '';
      } else {
        cur += ch;
      }
    }
    const last = unquoteYamlValue(cur);
    if (last) items.push(last);
    return items;
  }

  function parseTaskTypesYaml(yamlText) {
    if (!yamlText) return [];
    const lines = String(yamlText).split(/\r?\n/);
    const result = [];
    let current = null;
    let currentListField = null; // 'prefixes' | 'aliases' | null
    let itemIndent = -1;

    const finalizeCurrent = () => {
      if (!current || !current.key) return;
      if (current.premoji && !current.aliases.includes(current.premoji)) {
        current.aliases.unshift(current.premoji);
      }
      result.push(current);
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = rawLine.search(/\S/);

      if (indent === 0 && !trimmed.startsWith('-')) {
        continue;
      }

      const newEntryMatch = trimmed.match(/^-\s+(key|name):\s*(.*)$/);
      if (newEntryMatch) {
        finalizeCurrent();
        const keyVal = unquoteYamlValue(newEntryMatch[2]);
        current = {
          key: keyVal,
          label: keyVal,
          premoji: '',
          prefixes: [],
          aliases: []
        };
        currentListField = null;
        itemIndent = indent;
        continue;
      }

      if (!current) continue;

      if (currentListField && trimmed.startsWith('- ') && indent > itemIndent) {
        const itemVal = unquoteYamlValue(trimmed.slice(2));
        if (itemVal) {
          current[currentListField].push(
            currentListField === 'prefixes' ? itemVal.toLowerCase() : itemVal
          );
        }
        continue;
      }

      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 0) {
        const field = trimmed.slice(0, colonIdx).trim();
        const rest = trimmed.slice(colonIdx + 1).trim();
        currentListField = null;

        if (field === 'key' || field === 'name') {
          const v = unquoteYamlValue(rest);
          if (v) {
            current.key = v;
            if (!current.label) current.label = v;
          }
        } else if (field === 'label') {
          current.label = unquoteYamlValue(rest) || current.key;
        } else if (field === 'premoji') {
          current.premoji = unquoteYamlValue(rest);
        } else if (field === 'text_prefixes' || field === 'prefixes') {
          if (rest.startsWith('[')) {
            current.prefixes = parseInlineYamlArray(rest).map((p) => p.toLowerCase());
          } else if (!rest) {
            currentListField = 'prefixes';
          }
        } else if (field === 'emoji_aliases' || field === 'aliases') {
          if (rest.startsWith('[')) {
            current.aliases = parseInlineYamlArray(rest);
          } else if (!rest) {
            currentListField = 'aliases';
          }
        }
      }
    }
    finalizeCurrent();
    return result;
  }

  function mergeTaskTypes(yamlTypes) {
    const mergedMap = new Map();
    for (const t of DEFAULT_TASK_TYPES) {
      mergedMap.set(t.key, {
        key: t.key,
        label: t.label || t.key,
        premoji: t.premoji || '',
        prefixes: [...(t.prefixes || [])],
        aliases: [...(t.aliases || [])]
      });
    }
    if (Array.isArray(yamlTypes)) {
      for (const yt of yamlTypes) {
        if (!yt || !yt.key) continue;
        const existing = mergedMap.get(yt.key);
        const premoji = yt.premoji !== undefined ? yt.premoji : (existing ? existing.premoji : '');
        const prefixes = Array.isArray(yt.prefixes) && yt.prefixes.length > 0
          ? [...yt.prefixes]
          : (existing ? [...existing.prefixes] : []);
        const aliases = Array.isArray(yt.aliases) && yt.aliases.length > 0
          ? [...yt.aliases]
          : (existing ? [...existing.aliases] : []);
        if (premoji && !aliases.includes(premoji)) {
          aliases.unshift(premoji);
        }
        mergedMap.set(yt.key, {
          key: yt.key,
          label: yt.label || (existing ? existing.label : yt.key),
          premoji,
          prefixes,
          aliases
        });
      }
    }
    return Array.from(mergedMap.values());
  }

  function stripYamlCommentAndUnquote(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (s[0] === '"' || s[0] === "'") {
      const quote = s[0];
      let out = '';
      for (let i = 1; i < s.length; i++) {
        const ch = s[i];
        if (quote === '"' && ch === '\\' && i + 1 < s.length) {
          const next = s[i + 1];
          if (next === '"' || next === '\\') {
            out += next;
            i++;
            continue;
          }
        }
        if (quote === "'" && ch === "'" && s[i + 1] === "'") {
          out += "'";
          i++;
          continue;
        }
        if (ch === quote) {
          return out;
        }
        out += ch;
      }
      return out;
    }
    return s.replace(/\s+#.*$/, '').trim();
  }

  function parseYamlBoolean(raw) {
    const val = stripYamlCommentAndUnquote(raw).toLowerCase();
    if (val === 'true' || val === 'yes' || val === 'on') return true;
    if (val === 'false' || val === 'no' || val === 'off') return false;
    return null;
  }

  function parseFeatureFlagsYaml(yamlText) {
    const flags = Object.assign({}, DEFAULT_FEATURE_FLAGS);
    if (!yamlText || typeof yamlText !== 'string') {
      return flags;
    }

    const lines = yamlText.split(/\r?\n/);
    let inFeatureFlags = false;
    let sectionIndent = 0;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = rawLine.search(/\S/);

      if (inFeatureFlags && indent <= sectionIndent && !trimmed.startsWith('-')) {
        inFeatureFlags = false;
      }

      if (!inFeatureFlags) {
        const secMatch = trimmed.match(/^['"]?feature_flags['"]?\s*:\s*(.*)$/);
        if (secMatch && indent === 0) {
          const rest = stripYamlCommentAndUnquote(secMatch[1]);
          if (rest.startsWith('{') && rest.endsWith('}')) {
            const inner = rest.slice(1, -1).trim();
            if (inner) {
              inner.split(',').forEach((pair) => {
                const cIdx = pair.indexOf(':');
                if (cIdx > 0) {
                  const k = stripYamlCommentAndUnquote(pair.slice(0, cIdx));
                  const b = parseYamlBoolean(pair.slice(cIdx + 1));
                  if (k && b !== null) flags[k] = b;
                }
              });
            }
            return flags;
          }
          inFeatureFlags = true;
          sectionIndent = indent;
        }
        continue;
      }

      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 0 && !trimmed.startsWith('-')) {
        const key = stripYamlCommentAndUnquote(trimmed.slice(0, colonIdx));
        const boolVal = parseYamlBoolean(trimmed.slice(colonIdx + 1));
        if (key && boolVal !== null) {
          flags[key] = boolVal;
        }
      }
    }

    return flags;
  }

  function parseMenuConfigYaml(yamlText) {
    if (!yamlText || typeof yamlText !== 'string') {
      return null;
    }

    const lines = yamlText.split(/\r?\n/);
    const groups = [];
    let inWebTopMenu = false;
    let webTopMenuIndent = -1;
    let inGroups = false;
    let groupsKeyIndent = -1;
    let groupIndent = -1;
    let inItems = false;
    let itemsKeyIndent = -1;
    let itemIndent = -1;
    let currentGroup = null;
    let currentItem = null;

    const applyField = (target, lineStr) => {
      const colonIdx = lineStr.indexOf(':');
      if (colonIdx <= 0) return false;
      const key = stripYamlCommentAndUnquote(lineStr.slice(0, colonIdx));
      const val = stripYamlCommentAndUnquote(lineStr.slice(colonIdx + 1));
      if (key) {
        target[key] = val;
      }
      return true;
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = rawLine.search(/\S/);

      if (!inWebTopMenu) {
        if (/^['"]?web_top_menu['"]?\s*:/.test(trimmed)) {
          inWebTopMenu = true;
          webTopMenuIndent = indent;
        }
        continue;
      }

      if (indent <= webTopMenuIndent && !trimmed.startsWith('-')) {
        break;
      }

      if (!inGroups) {
        const grpMatch = trimmed.match(/^['"]?groups['"]?\s*:\s*(.*)$/);
        if (grpMatch) {
          const rest = stripYamlCommentAndUnquote(grpMatch[1]);
          if (rest === '[]') return null;
          inGroups = true;
          groupsKeyIndent = indent;
        }
        continue;
      }

      if (indent <= groupsKeyIndent && !trimmed.startsWith('-')) {
        break;
      }

      if (trimmed === '-' || trimmed.startsWith('- ')) {
        const rest = trimmed === '-' ? '' : trimmed.slice(2).trim();
        if (!inItems || (groupIndent !== -1 && indent <= groupIndent)) {
          inItems = false;
          itemsKeyIndent = -1;
          itemIndent = -1;
          currentItem = null;
          if (groupIndent === -1) groupIndent = indent;
          currentGroup = { id: '', label: '', items: [] };
          groups.push(currentGroup);
          if (rest) {
            applyField(currentGroup, rest);
          }
        } else if (currentGroup) {
          if (itemIndent === -1) itemIndent = indent;
          currentItem = { id: '', label: '', command: '' };
          currentGroup.items.push(currentItem);
          if (rest) {
            applyField(currentItem, rest);
          }
        }
        continue;
      }

      if (!currentGroup) continue;

      if (inItems && currentItem && itemIndent !== -1 && indent > itemIndent) {
        applyField(currentItem, trimmed);
        continue;
      }

      if (indent > groupIndent) {
        const itemsMatch = trimmed.match(/^['"]?items['"]?\s*:\s*(.*)$/);
        if (itemsMatch) {
          const rest = stripYamlCommentAndUnquote(itemsMatch[1]);
          currentItem = null;
          itemIndent = -1;
          if (rest === '[]') {
            inItems = false;
            currentGroup.items = [];
          } else {
            inItems = true;
            itemsKeyIndent = indent;
          }
          continue;
        }
        if (!inItems || (itemsKeyIndent !== -1 && indent <= itemsKeyIndent)) {
          inItems = false;
          applyField(currentGroup, trimmed);
        }
      }
    }

    const normalized = groups
      .filter((g) => g && (g.id || g.label))
      .map((g) => ({
        id: g.id || g.label,
        label: g.label || g.id,
        items: (Array.isArray(g.items) ? g.items : [])
          .filter((it) => it && (it.id || it.label || it.command))
          .map((it) => ({
            id: it.id || it.command || it.label,
            label: it.label || it.id || it.command,
            command: it.command || it.id || ''
          }))
      }));

    return normalized.length > 0 ? normalized : null;
  }

  function buildConsolidatedMarkdown(title, subtitle, entryIcon, entries) {
    const parts = [title, '', subtitle, ''];
    for (const entry of entries) {
      const body = String(entry.content || '').trim();
      parts.push('---', '');
      parts.push(`## ${entryIcon} ${entry.name}`);
      parts.push('');
      if (body) {
        parts.push(body);
        parts.push('');
      }
    }
    return parts.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function getDefaultWorkCalendar(vaultType) {
    return {
      locations: { home: '🏠', office: '🚗', remote: '💻', off: '🏖️' },
      location_options: null,
      work_pattern: {
        alternating_day: 'friday',
        even_week: 'office',
        odd_week: 'home',
        defaults: {
          monday: 'office',
          tuesday: 'office',
          wednesday: 'home',
          thursday: 'home',
          friday: 'alternating',
          saturday: 'off',
          sunday: 'off'
        }
      },
      calendar: {
        holidays: [],
        closures: [],
        intensive_workdays: [],
        vacations: []
      }
    };
  }

  function parseWorkCalendarYaml(yamlText) {
    if (!yamlText) return null;
    const config = getDefaultWorkCalendar('work');
    const lines = yamlText.split(/\r?\n/);
    let section = null;
    let subSection = null;
    let currentItem = null;

    for (let rawLine of lines) {
      if (!rawLine.trim() || rawLine.trim().startsWith('#')) continue;
      const indent = rawLine.search(/\S/);
      const line = rawLine.trim();

      if (indent === 0 && line.includes(':')) {
        section = line.split(':')[0].trim().replace(/^['"]|['"]$/g, '');
        subSection = null;
        currentItem = null;
        continue;
      }

      if (section === 'locations' && indent >= 2 && line.includes(':')) {
        const idx = line.indexOf(':');
        const k = unquoteYamlValue(line.slice(0, idx));
        const v = unquoteYamlValue(line.slice(idx + 1));
        if (k && v) config.locations[k] = v;
        continue;
      }

      if (section === 'location_options') {
        if (!Array.isArray(config.location_options)) {
          config.location_options = [];
        }
        if (line.startsWith('- ')) {
          const rest = line.slice(2).trim();
          currentItem = {};
          config.location_options.push(currentItem);
          if (rest.startsWith('{') && rest.endsWith('}')) {
            const inner = rest.slice(1, -1);
            inner.split(',').forEach((pair) => {
              const cIdx = pair.indexOf(':');
              if (cIdx > 0) {
                const k = unquoteYamlValue(pair.slice(0, cIdx));
                const v = unquoteYamlValue(pair.slice(cIdx + 1));
                if (k) currentItem[k] = v;
              }
            });
          } else if (rest.includes(':')) {
            const idx = rest.indexOf(':');
            const k = unquoteYamlValue(rest.slice(0, idx));
            const v = unquoteYamlValue(rest.slice(idx + 1));
            if (k) currentItem[k] = v;
          }
        } else if (currentItem && line.includes(':')) {
          const idx = line.indexOf(':');
          const k = unquoteYamlValue(line.slice(0, idx));
          const v = unquoteYamlValue(line.slice(idx + 1));
          if (k) currentItem[k] = v;
        }
        continue;
      }

      if (section === 'work_pattern') {
        if (indent === 2 && line.startsWith('defaults:')) {
          subSection = 'defaults';
          continue;
        }
        if (indent === 2 && line.includes(':')) {
          const idx = line.indexOf(':');
          const k = line.slice(0, idx).trim().replace(/^['"]|['"]$/g, '');
          const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
          config.work_pattern[k] = v;
          continue;
        }
        if (subSection === 'defaults' && indent >= 4 && line.includes(':')) {
          const idx = line.indexOf(':');
          const k = line.slice(0, idx).trim().replace(/^['"]|['"]$/g, '');
          const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
          config.work_pattern.defaults[k] = v;
          continue;
        }
      }

      if (section === 'calendar') {
        if (indent === 2 && !line.startsWith('- ') && line.includes(':')) {
          subSection = line.split(':')[0].trim().replace(/^['"]|['"]$/g, '');
          currentItem = null;
          if (!config.calendar[subSection]) config.calendar[subSection] = [];
          continue;
        }
        if (subSection) {
          if (line.startsWith('- ')) {
            currentItem = {};
            config.calendar[subSection].push(currentItem);
            const rest = line.slice(2).trim();
            if (rest.includes(':')) {
              const idx = rest.indexOf(':');
              const k = rest.slice(0, idx).trim().replace(/^['"]|['"]$/g, '');
              const v = rest.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
              currentItem[k] = v;
            }
          } else if (currentItem && line.includes(':')) {
            const idx = line.indexOf(':');
            const k = line.slice(0, idx).trim().replace(/^['"]|['"]$/g, '');
            const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
            currentItem[k] = v;
          }
        }
      }
    }

    if (Array.isArray(config.location_options)) {
      config.location_options = config.location_options
        .filter((opt) => opt && opt.emoji)
        .map((opt) => ({
          emoji: opt.emoji,
          label: opt.label || opt.name || opt.key || opt.emoji
        }));
      if (config.location_options.length === 0) {
        config.location_options = null;
      }
    }
    return config;
  }

  function serializeWorkCalendarYaml(cal) {
    let out = 'version: 1\n';
    out += 'locations:\n';
    const locs = cal.locations || { home: '🏠', office: '🚗', remote: '💻', off: '🏖️' };
    for (const [k, v] of Object.entries(locs)) {
      out += `  ${k === 'off' ? "'off'" : k}: "${v}"\n`;
    }
    if (Array.isArray(cal.location_options) && cal.location_options.length > 0) {
      out += 'location_options:\n';
      for (const opt of cal.location_options) {
        if (!opt || !opt.emoji) continue;
        out += `  - emoji: "${String(opt.emoji).replace(/"/g, '\\"')}"\n`;
        out += `    label: "${String(opt.label || opt.emoji).replace(/"/g, '\\"')}"\n`;
      }
    }
    out += 'work_pattern:\n';
    const wp = cal.work_pattern || {};
    if (wp.alternating_day) out += `  alternating_day: ${wp.alternating_day}\n`;
    if (wp.even_week) out += `  even_week: ${wp.even_week}\n`;
    if (wp.odd_week) out += `  odd_week: ${wp.odd_week}\n`;
    out += '  defaults:\n';
    const defs = wp.defaults || {
      monday: 'office',
      tuesday: 'office',
      wednesday: 'home',
      thursday: 'home',
      friday: 'alternating',
      saturday: 'off',
      sunday: 'off'
    };
    for (const [day, val] of Object.entries(defs)) {
      out += `    ${day}: ${val}\n`;
    }
    const cObj = cal.calendar || cal;
    out += 'calendar:\n';
    out += '  holidays:\n';
    for (const h of (cObj.holidays || [])) {
      out += `  - date: '${h.date}'\n    name: "${(h.name || 'Festivo').replace(/"/g, '\\"')}"\n`;
    }
    out += '  vacations:\n';
    for (const v of (cObj.vacations || [])) {
      out += `  - start: '${v.start}'\n    end: '${v.end}'\n    name: "${(v.name || 'Vacaciones').replace(/"/g, '\\"')}"\n`;
    }
    out += '  closures:\n';
    for (const c of (cObj.closures || [])) {
      out += `  - date: '${c.date}'\n    name: "${(c.name || 'Cierre').replace(/"/g, '\\"')}"\n`;
    }
    out += '  intensive_workdays:\n';
    for (const i of (cObj.intensive_workdays || [])) {
      out += `  - date: '${i.date}'\n    name: "${(i.name || 'Jornada Intensiva').replace(/"/g, '\\"')}"\n`;
    }
    return out;
  }

  function parsePeopleYaml(yamlText) {
    if (!yamlText) return [];
    const lines = yamlText.split(/\r?\n/);
    const people = [];
    let current = null;

    for (let rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      if (trimmed.startsWith('- id:')) {
        if (current && current.handle) people.push(current);
        current = {
          id: trimmed.replace(/^- id:\s*/, '').trim().replace(/^['"]|['"]$/g, ''),
          handle: '',
          name: '',
          created_at: '',
          status: 'active'
        };
        continue;
      }

      if (!current) continue;
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 0) {
        const key = trimmed.slice(0, colonIdx).trim();
        const val = trimmed.slice(colonIdx + 1).trim().replace(/^['"]|['"]$/g, '');
        if (key === 'handle') current.handle = val;
        else if (key === 'name') current.name = val;
        else if (key === 'created_at') current.created_at = val;
        else if (key === 'status') current.status = val;
      }
    }
    if (current && current.handle) people.push(current);
    return people;
  }

  function serializePeopleYaml(peopleList) {
    let out = 'people:\n';
    for (const p of peopleList) {
      out += `- id: ${p.id}\n`;
      out += `  handle: '${(p.handle || '').replace(/'/g, "''")}'\n`;
      out += `  name: "${(p.name || '').replace(/"/g, '\\"')}"\n`;
      if (p.created_at) out += `  created_at: '${p.created_at}'\n`;
      out += `  status: ${p.status || 'active'}\n`;
    }
    return out;
  }

  function parseRecurringTasksYaml(yamlText) {
    if (!yamlText) return [];
    const lines = yamlText.split(/\r?\n/);
    const tasks = [];
    let current = null;
    let inDaysOfWeek = false;

    for (let rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      if (trimmed.startsWith('- id:')) {
        if (current) tasks.push(current);
        current = {
          id: trimmed.replace(/^- id:\s*/, '').trim().replace(/^['"]|['"]$/g, ''),
          title: '',
          recurrence_type: 'weekly_days',
          days_of_week: [],
          interval_weeks: 1,
          base_week: 1,
          day_of_week: 0,
          project_id: null,
          active: true,
          task_type: 'task'
        };
        inDaysOfWeek = false;
        continue;
      }

      if (!current) continue;

      if (trimmed.startsWith('days_of_week:')) {
        inDaysOfWeek = true;
        const rest = trimmed.replace('days_of_week:', '').trim();
        if (rest.startsWith('[') && rest.endsWith(']')) {
          current.days_of_week = rest.slice(1, -1).split(',').map((s) => Number(s.trim())).filter((n) => !isNaN(n));
          inDaysOfWeek = false;
        }
        continue;
      }

      if (inDaysOfWeek) {
        if (trimmed.startsWith('- ') && !trimmed.includes(':')) {
          const val = Number(trimmed.replace('- ', '').trim());
          if (!isNaN(val)) current.days_of_week.push(val);
          continue;
        } else {
          inDaysOfWeek = false;
        }
      }

      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 0) {
        const key = trimmed.slice(0, colonIdx).trim();
        let val = trimmed.slice(colonIdx + 1).trim().replace(/^['"]|['"]$/g, '');
        if (key === 'title') current.title = val;
        else if (key === 'recurrence_type') current.recurrence_type = val;
        else if (key === 'task_type') current.task_type = val;
        else if (key === 'project_id') current.project_id = val === 'null' ? null : val;
        else if (key === 'active') current.active = (val === 'true');
        else if (key === 'interval_weeks') current.interval_weeks = Number(val) || 1;
        else if (key === 'base_week') current.base_week = Number(val) || 1;
        else if (key === 'day_of_week') current.day_of_week = Number(val) || 0;
      }
    }
    if (current) tasks.push(current);
    return tasks;
  }

  function serializeRecurringTasksYaml(tasks) {
    let out = 'recurring_tasks:\n';
    for (const t of tasks) {
      out += `- id: ${t.id}\n`;
      out += `  title: "${(t.title || '').replace(/"/g, '\\"')}"\n`;
      out += `  recurrence_type: ${t.recurrence_type || 'weekly_days'}\n`;
      out += '  days_of_week:\n';
      for (const d of (t.days_of_week || [])) {
        out += `  - ${d}\n`;
      }
      out += `  interval_weeks: ${t.interval_weeks || 1}\n`;
      out += `  base_week: ${t.base_week || 1}\n`;
      out += `  day_of_week: ${t.day_of_week || 0}\n`;
      out += `  project_id: ${t.project_id ? `"${t.project_id}"` : 'null'}\n`;
      out += `  active: ${t.active ? 'true' : 'false'}\n`;
      out += `  task_type: ${t.task_type || 'task'}\n`;
    }
    return out;
  }

  function resolveDayLocation(dateObj, weekNumber, calendar, vaultType) {
    if (vaultType === 'personal') {
      return { emoji: '🌱', note: null };
    }
    const cal = calendar || getDefaultWorkCalendar('work');
    const locations = cal.locations || { home: '🏠', office: '🚗', remote: '💻', off: '🏖️' };
    const offEmoji = locations['off'] || locations.off || '🏖️';

    // Formatear YYYY-MM-DD
    const y = dateObj.getUTCFullYear();
    const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getUTCDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${d}`;

    // 1. Festivos
    const holidays = (cal.calendar && cal.calendar.holidays) || [];
    const holiday = holidays.find((h) => h.date === dateStr);
    if (holiday) return { emoji: offEmoji, note: holiday.name };

    // 2. Cierres de sede central
    const closures = (cal.calendar && cal.calendar.closures) || [];
    const closure = closures.find((c) => c.date === dateStr);
    if (closure) return { emoji: offEmoji, note: closure.name };

    // 3. Vacaciones
    const vacations = (cal.calendar && cal.calendar.vacations) || [];
    const vacation = vacations.find((v) => v.start <= dateStr && dateStr <= v.end);
    if (vacation) return { emoji: offEmoji, note: vacation.name };

    // 4. Patrón laboral habitual
    const jsDay = dateObj.getUTCDay();
    const isoIdx = jsDay === 0 ? 6 : jsDay - 1; // 0=Lunes ... 6=Domingo
    const dayKey = WEEKDAY_KEYS[isoIdx] || 'monday';

    const wp = cal.work_pattern || {};
    const defaults = wp.defaults || {
      monday: 'office',
      tuesday: 'office',
      wednesday: 'home',
      thursday: 'home',
      friday: 'alternating',
      saturday: 'off',
      sunday: 'off'
    };

    let locKey = defaults[dayKey] || 'office';
    if (locKey === 'alternating' && dayKey === (wp.alternating_day || 'friday')) {
      const isEven = (weekNumber % 2 === 0);
      locKey = isEven ? (wp.even_week || 'office') : (wp.odd_week || 'home');
    }

    const emoji = locations[locKey] || (locKey === 'home' ? '🏠' : '🚗');

    // 5. Jornada Intensiva (agrega nota)
    const intensives = (cal.calendar && cal.calendar.intensive_workdays) || [];
    const intensive = intensives.find((i) => i.date === dateStr);
    const note = intensive ? intensive.name : null;

    return { emoji, note };
  }

  // ===========================================================================
  // 5. Codec Markdown + Frontmatter YAML de Bitácoras (Compatible 100% con Motor)
  // ===========================================================================
  const BitacoraMarkdownCodec = {
    detectTaskTypeAndCleanTitle(rawText, taskTypes = null) {
      let text = String(rawText || '').trim();
      let detectedType = 'task';
      let premoji = '';
      const catalog = Array.isArray(taskTypes) && taskTypes.length > 0 ? taskTypes : DEFAULT_TASK_TYPES;

      for (const t of catalog) {
        if (!t || !t.key || t.key === 'task') continue;
        const aliases = Array.isArray(t.aliases) ? t.aliases : [];
        const emojiList = t.premoji && !aliases.includes(t.premoji) ? [t.premoji, ...aliases] : aliases;
        for (const emoji of emojiList) {
          if (emoji && text.startsWith(emoji)) {
            detectedType = t.key;
            premoji = t.premoji || emoji;
            text = text.slice(emoji.length).trim();
            break;
          }
        }
        if (detectedType !== 'task') break;

        const lower = text.toLowerCase();
        const prefixes = Array.isArray(t.prefixes) ? t.prefixes : [];
        for (const pref of prefixes) {
          const cleanPref = String(pref || '').toLowerCase();
          if (cleanPref && lower.startsWith(cleanPref)) {
            detectedType = t.key;
            premoji = t.premoji || '';
            text = text.slice(cleanPref.length).trim();
            break;
          }
        }
        if (detectedType !== 'task') break;
      }

      return { task_type: detectedType, premoji, clean_title: text };
    },

    parseProjectTag(rawText) {
      let clean = String(rawText || '').trim();
      const mHash = clean.match(/#\[([A-Za-z0-9_-]+)\]/);
      if (mHash) {
        const projId = mHash[1].trim();
        clean = (clean.slice(0, mHash.index) + clean.slice(mHash.index + mHash[0].length)).replace(/\s{2,}/g, ' ').trim();
        return { project_id: projId, clean_title: clean };
      }
      const mLead = clean.match(/^\[([A-Za-z0-9_-]+)\]\s*(.*)$/);
      if (mLead && mLead[1].length > 1 && !/[🎫🦒🤖📺📂📁🔗📊🛠️]/u.test(mLead[1])) {
        return { project_id: mLead[1].trim(), clean_title: mLead[2].trim() };
      }
      return { project_id: null, clean_title: clean };
    },

    extractFrontmatter(markdown) {
      const text = String(markdown || '');
      const m = text.match(/^(---\r?\n[\s\S]*?\r?\n---\r?\n?)/);
      if (m) {
        return {
          frontmatter: m[1],
          body: text.slice(m[1].length)
        };
      }
      return { frontmatter: '', body: text };
    },

    parseWeekMarkdown(markdown, year, weekNumber, vault, taskTypes = null) {
      const { frontmatter, body } = this.extractFrontmatter(markdown);
      const lines = body.split(/\r?\n/);

      let weight = null;
      let currentSection = null;
      let currentDayNum = null;

      const topics = [];
      const weekTasks = [];
      const notes = [];
      const daysMap = new Map();
      const daysOrder = [];
      const definitions = [];

      let currentNote = null;
      let lastTaskObj = null;
      let taskCounter = 1;

      const makeTask = (rawLineText, isDoneCheckbox) => {
        let text = rawLineText.trim();
        let status = isDoneCheckbox ? 'done' : 'pending';
        if (text.includes('~~')) {
          const stripped = text.replace(/~~/g, '').replace(/^\s*\[[ xX]?\]\s*/, '').trim();
          if (stripped) {
            status = 'cancelled';
            text = stripped;
          }
        }
        const { task_type, premoji, clean_title: afterType } = this.detectTaskTypeAndCleanTitle(text, taskTypes);
        const { project_id, clean_title } = this.parseProjectTag(afterType);
        const id = `TSK-GH-${String(taskCounter++).padStart(4, '0')}`;
        return syncTaskFlags({
          id,
          title: clean_title,
          status,
          task_type,
          premoji,
          project_id,
          description: null
        });
      };

      const flushNote = () => {
        if (currentNote && (currentNote.title || currentNote.content.length > 0)) {
          notes.push(currentNote);
        }
        currentNote = null;
      };

      for (const line of lines) {
        const stripped = line.trim();

        // Encabezado H1 (# 🗓️Week 40 75.5)
        if (stripped.startsWith('# ')) {
          const wMatch = stripped.match(/Week\s+\d+\s+([0-9]+(?:[.,][0-9]+)?)/i);
          if (wMatch) {
            weight = parseFloat(wMatch[1].replace(',', '.'));
          }
          continue;
        }

        // Línea explícita de peso (**Peso:** 75.5 kg) si no vino en H1
        if (weight === null && /^\*\*Peso:\*\*/i.test(stripped)) {
          const pMatch = stripped.match(/^\*\*Peso:\*\*\s*([0-9]+(?:[.,][0-9]+)?)/i);
          if (pMatch) {
            weight = parseFloat(pMatch[1].replace(',', '.'));
          }
          continue;
        }

        // Encabezado H2
        if (stripped.startsWith('## ')) {
          flushNote();
          lastTaskObj = null;
          const header = stripped.slice(3).trim();
          if (header.includes('Topics') || header.includes('🎯')) {
            currentSection = 'topics';
            currentDayNum = null;
          } else if (header.includes('Week Tasks') || header.includes('Weekly Tasks') || header.includes('📋') || header.includes('Tareas')) {
            currentSection = 'week_tasks';
            currentDayNum = null;
          } else if (header.includes('Notes') || header.includes('📝')) {
            currentSection = 'notes';
            currentDayNum = null;
          } else if (header.includes('Definicion') || header.includes('🔗')) {
            currentSection = 'definitions';
            currentDayNum = null;
          } else {
            const dMatch = header.match(/\b(\d{1,2})\b/);
            if (dMatch) {
              currentSection = 'day';
              currentDayNum = parseInt(dMatch[1], 10);
              const emojiMatch = header.match(/^([^\w\s\d()]+?)\s*\b\d{1,2}\b/);
              const emoji = emojiMatch ? emojiMatch[1].trim() : '🏠';
              const noteMatch = header.match(/\(([^)]+)\)/);
              const locNote = noteMatch ? noteMatch[1].trim() : null;
              if (!daysMap.has(currentDayNum)) {
                daysOrder.push(currentDayNum);
                daysMap.set(currentDayNum, {
                  day_number: currentDayNum,
                  location_emoji: emoji,
                  location_note: locNote,
                  tasks: []
                });
              }
            } else {
              currentSection = null;
              currentDayNum = null;
            }
          }
          continue;
        }

        if (!stripped || stripped.startsWith('---') || stripped.startsWith('<!--')) {
          continue;
        }

        // Definiciones [🎫ID]: url
        const defMatch = line.match(/^\s*(\[[^\]\n]+\]):\s*(\S.*)$/);
        if (defMatch) {
          definitions.push({
            id: defMatch[1].trim(),
            url: defMatch[2].trim()
          });
          continue;
        }

        if (currentSection === 'topics') {
          const mItem = line.match(/^\s*-\s*(?:\[[ xX]\]\s*)?(.*)$/);
          if (mItem) {
            const rawTopic = mItem[1].trim();
            if (rawTopic && !rawTopic.startsWith('---')) {
              const { project_id, clean_title } = this.parseProjectTag(rawTopic);
              topics.push({
                id: `TOP-GH-${String(topics.length + 1).padStart(4, '0')}`,
                title: clean_title,
                project_id,
                status: 'active'
              });
            }
          }
        } else if (currentSection === 'week_tasks' || (currentSection === 'day' && currentDayNum !== null)) {
          const targetList = currentSection === 'week_tasks' ? weekTasks : daysMap.get(currentDayNum).tasks;
          const indentLen = line.search(/\S/);
          const isSubBullet =
            lastTaskObj &&
            indentLen >= Math.max(4, lastTaskObj.indent + 2) &&
            /^[-*]\s+/.test(stripped);
          if (isSubBullet) {
            const subText = stripped.replace(/^[-*]\s+/, '').trim();
            if (subText) {
              lastTaskObj.task.description = lastTaskObj.task.description
                ? `${lastTaskObj.task.description}\n${subText}`
                : subText;
            }
          } else {
            const mChk = line.match(/^(\s*)-\s*\[([ xX])\]\s*(.*)$/);
            if (mChk) {
              const tText = mChk[3].trim();
              if (tText) {
                const tObj = makeTask(tText, mChk[2].toLowerCase() === 'x');
                targetList.push(tObj);
                lastTaskObj = { task: tObj, indent: mChk[1].length };
              }
            }
          }
        } else if (currentSection === 'notes') {
          if (stripped.startsWith('### ') || stripped.startsWith('- ### ')) {
            flushNote();
            const rawH = stripped.startsWith('- ### ') ? stripped.slice(6).trim() : stripped.slice(4).trim();
            const { project_id, clean_title } = this.parseProjectTag(rawH);
            currentNote = {
              id: `NOTE-GH-${String(notes.length + 1).padStart(4, '0')}`,
              title: clean_title || 'Nota',
              project_id,
              content: []
            };
          } else if (stripped.startsWith('- ')) {
            const bullet = stripped.slice(2).trim();
            if (bullet) {
              if (!currentNote) {
                currentNote = {
                  id: `NOTE-GH-${String(notes.length + 1).padStart(4, '0')}`,
                  title: 'Notas Generales',
                  project_id: null,
                  content: []
                };
              }
              currentNote.content.push(bullet);
            }
          }
        }
      }
      flushNote();

      // Enriquecer días con letras L,M,X,J,V,S,D
      const isoDayMap = {};
      for (let isoD = 1; isoD <= 7; isoD++) {
        const dt = getDateFromIsoWeek(year, weekNumber, isoD);
        isoDayMap[dt.getUTCDate()] = isoD;
      }

      const firstDayDate = getDateFromIsoWeek(year, weekNumber, 1);
      const days = daysOrder.map((dNum, idx) => {
        const dObj = daysMap.get(dNum);
        const isoIdx = isoDayMap[dNum] || ((idx % 7) + 1);
        return {
          day_number: dObj.day_number,
          weekday_letter: WEEKDAY_LETTERS[isoIdx] || 'L',
          weekday_name: WEEKDAY_NAMES[isoIdx] || 'Día',
          location_emoji: dObj.location_emoji || '🏠',
          location_note: dObj.location_note || null,
          task_count: dObj.tasks.length,
          tasks: dObj.tasks
        };
      });

      return {
        frontmatter,
        year,
        week_number: weekNumber,
        month: firstDayDate.getUTCMonth() + 1,
        weight,
        days,
        week_tasks: weekTasks,
        topics,
        notes,
        definitions
      };
    },

    renderWeekMarkdown(stateObj) {
      const lines = [];
      const weightSuffix = stateObj.weight ? ` ${stateObj.weight}` : '';
      lines.push(`# 🗓️Week ${stateObj.week_number}${weightSuffix}\n`);

      // 1. Topics
      lines.push('## 🎯Topics');
      if (stateObj.topics && stateObj.topics.length > 0) {
        for (const top of stateObj.topics) {
          const projPrefix = top.project_id ? `[${top.project_id}] ` : '';
          lines.push(`  - ${projPrefix}${top.title}`);
        }
      } else {
        lines.push('  - ');
      }
      lines.push('  ---\n');

      const formatTask = (task) => {
        const premojiPart = task.premoji ? `${task.premoji} ` : '';
        const projPart = task.project_id ? ` #[${task.project_id}]` : '';
        const fullTitle = `${premojiPart}${task.title}${projPart}`.trim();
        let line = `  - [ ] ${fullTitle}`;
        if (task.status === 'done' || task.is_done) {
          line = `  - [x] ${fullTitle}`;
        } else if (task.status === 'cancelled' || task.is_cancelled) {
          line = `  - [ ] ~~${fullTitle}~~`;
        }
        if (task.description) {
          const descLines = String(task.description)
            .split(/\r?\n/)
            .map((d) => d.trim())
            .filter(Boolean)
            .map((d) => `    - ${d}`);
          if (descLines.length > 0) {
            return `${line}\n${descLines.join('\n')}`;
          }
        }
        return line;
      };

      // 2. Week Tasks
      lines.push('## 📋Week Tasks');
      if (stateObj.week_tasks && stateObj.week_tasks.length > 0) {
        for (const t of stateObj.week_tasks) {
          lines.push(formatTask(t));
        }
      } else {
        lines.push('  - [ ] ');
      }
      lines.push('  ---\n');

      // 3. Notes
      lines.push('## 📝Notes');
      if (stateObj.notes && stateObj.notes.length > 0) {
        for (const n of stateObj.notes) {
          const projPrefix = n.project_id ? `[${n.project_id}] ` : '';
          lines.push(`- ### ${projPrefix}${n.title || 'Nota'}`);
          for (const b of n.content || []) {
            lines.push(`  - ${b}`);
          }
        }
      } else {
        lines.push('  - ');
      }
      lines.push('  ---\n');

      // 4. Days
      for (const day of stateObj.days || []) {
        const noteSuffix = day.location_note ? ` (${day.location_note})` : '';
        lines.push(`## ${day.location_emoji || '🏠'}${day.day_number}${noteSuffix}`);
        if (day.tasks && day.tasks.length > 0) {
          for (const t of day.tasks) {
            lines.push(formatTask(t));
          }
        } else {
          lines.push('  - ');
        }
        lines.push('');
      }

      // 5. Definiciones
      lines.push('## Definiciones');
      lines.push('<!-- Definiciones -->');
      for (const d of stateObj.definitions || []) {
        const idFormatted = d.id.startsWith('[') ? d.id : `[${d.id}]`;
        lines.push(`${idFormatted}: ${d.url}`);
      }

      const body = lines.join('\n').trim() + '\n';
      return (stateObj.frontmatter || '') + body;
    },

    createEmptyWeekState(year, weekNumber, vault, calendarConfig) {
      const daysCount = Number(vault.days_per_week) || (vault.vault_type === 'personal' ? 7 : 5);
      const firstDay = getDateFromIsoWeek(year, weekNumber, 1);
      const days = [];
      for (let i = 0; i < daysCount; i++) {
        const dt = getDateFromIsoWeek(year, weekNumber, i + 1);
        const { emoji, note } = resolveDayLocation(dt, weekNumber, calendarConfig, vault.vault_type);
        days.push({
          day_number: dt.getUTCDate(),
          weekday_letter: WEEKDAY_LETTERS[i + 1] || 'L',
          weekday_name: WEEKDAY_NAMES[i + 1] || 'Día',
          location_emoji: emoji || (vault.vault_type === 'personal' ? '🌱' : '🏠'),
          location_note: note || null,
          task_count: 0,
          tasks: []
        });
      }
      return {
        frontmatter: '',
        year,
        week_number: weekNumber,
        month: firstDay.getUTCMonth() + 1,
        weight: null,
        days,
        week_tasks: [],
        topics: [],
        notes: [],
        definitions: []
      };
    }
  };

  // ===========================================================================
  // 5b. Helpers de Proyectos, Backlog, Ideas y Renderizado de Páginas [Main.md]
  // ===========================================================================
  const IDEAS_FILE = '[🧩GENERAL]🧠Ideas.md';
  const BACKLOG_FILE = '[📋PROJECTS]✅BackLog.md';

  function normProj(projectId) {
    const s = String(projectId || '').trim().toUpperCase();
    return s || 'GENERAL';
  }

  function normalizeProjectStatus(raw) {
    const s = String(raw || 'active').trim().toLowerCase();
    if (s === 'resolved' || s === 'resuelto' || s === 'completed' || s === 'done') return 'resolved';
    if (s === 'inactive' || s === 'inactivo' || s === 'paused' || s === 'archived') return 'inactive';
    return 'active';
  }

  function getProjectPageFilename(projectId) {
    return `[📋PROJECTS][${String(projectId || '').trim().toUpperCase()}]Main.md`;
  }

  function parseProjectsYaml(yamlContent) {
    const projects = [];
    const byId = new Map();
    let cur = null;

    String(yamlContent || '').split(/\r?\n/).forEach((line) => {
      const idM = line.match(/^\s*-\s*id:\s*['"]?([A-Za-z0-9_-]+)['"]?/);
      if (idM) {
        const rawId = idM[1].trim();
        if (rawId === 'POR_ASIGNAR') {
          cur = null;
          return;
        }
        const normId = rawId.toUpperCase();
        if (!byId.has(normId)) {
          cur = { id: normId, name: normId, description: null, status: 'active' };
          byId.set(normId, cur);
          projects.push(cur);
        } else {
          cur = byId.get(normId);
        }
        return;
      }
      if (!cur) return;

      const nameM = line.match(/^\s+name:\s*['"]?(.*?)['"]?\s*$/);
      if (nameM) {
        const val = nameM[1].trim();
        if (val && val !== 'null' && val !== '~') {
          cur.name = val;
        }
        return;
      }

      const descM = line.match(/^\s+description:\s*(.+?)\s*$/);
      if (descM) {
        let val = descM[1].trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        cur.description = (!val || val === 'null' || val === '~') ? null : val;
        return;
      }

      const stM = line.match(/^\s+status:\s*['"]?([A-Za-z_-]+)['"]?\s*$/);
      if (stM) {
        cur.status = normalizeProjectStatus(stM[1]);
      }
    });

    return projects;
  }

  function parseIdeasMarkdown(mdText) {
    const ideas = [];
    let curProj = 'GENERAL';
    String(mdText || '').split(/\r?\n/).forEach((l, idx) => {
      const s = l.trim();
      if (s.startsWith('## ')) {
        curProj = s.replace(/^##\s*📁?\s*/, '').trim() || 'GENERAL';
        return;
      }
      const m = l.match(/^(\s*)-\s*\[([ xX])\]\s*(.*)$/);
      if (m && m[3].trim()) {
        const rawTitle = m[3].trim();
        const isChecked = m[2].toLowerCase() === 'x';
        let status = 'evaluating';
        let cleanTitle = rawTitle;
        if (isChecked) {
          status = 'accepted';
          cleanTitle = rawTitle.replace(/^~~(.*)~~$/, '$1').trim();
        } else if (/^~~.+~~$/.test(rawTitle)) {
          status = 'discarded';
          cleanTitle = rawTitle.replace(/~~/g, '').trim();
        }
        ideas.push({
          id: `IDEA-${ideas.length + 1}`,
          lineIndex: idx,
          indent: m[1] || '',
          title: cleanTitle,
          status,
          project_id: curProj,
          content: []
        });
      }
    });
    return ideas;
  }

  function parseBacklogMarkdown(mdText) {
    const items = [];
    let curProj = 'GENERAL';
    String(mdText || '').split(/\r?\n/).forEach((line, idx) => {
      const s = line.trim();
      if (s.startsWith('## ')) {
        curProj = s.replace(/^##\s*📁?\s*/, '').trim() || 'GENERAL';
        return;
      }
      const m = s.match(/^-\s*\[\s\]\s*(.*)$/);
      if (m && m[1].trim()) {
        items.push({
          id: `BL-${idx + 1}`,
          lineIndex: idx,
          title: m[1].trim(),
          project_id: curProj,
          premoji: '📋',
          status: 'pending'
        });
      }
    });
    return items;
  }

  function collectProjectDefinitions(definitions, projectObj, topics, tasks, notes, ideas) {
    const corpus = [];
    if (projectObj && projectObj.name) corpus.push(projectObj.name);
    if (projectObj && projectObj.description) corpus.push(projectObj.description);
    for (const top of topics || []) {
      if (top && top.title) corpus.push(top.title);
    }
    for (const t of tasks || []) {
      if (t && t.title) corpus.push(t.title);
      if (t && t.description) corpus.push(t.description);
    }
    for (const n of notes || []) {
      if (n && n.title) corpus.push(n.title);
      if (n && Array.isArray(n.content)) {
        for (const line of n.content) {
          if (line) corpus.push(line);
        }
      }
    }
    for (const idea of ideas || []) {
      if (idea && idea.title) corpus.push(idea.title);
      if (idea && Array.isArray(idea.content)) {
        for (const line of idea.content) {
          if (line) corpus.push(line);
        }
      }
    }

    const fullText = corpus.join(' ');
    const matched = [];
    for (const d of definitions || []) {
      if (!d || !d.id) continue;
      const cleanKey = d.id.replace(/[\[\]🎫]/g, '').trim();
      if (fullText.includes(d.id) || (cleanKey && fullText.includes(cleanKey))) {
        matched.push({
          id: d.id,
          url: d.url,
          title: d.title || null,
          type: d.type || 'link'
        });
      }
    }
    return matched;
  }

  function extractProjectDocumentationBody(existingContent) {
    if (!existingContent) return '';
    const lines = String(existingContent).split(/\r?\n/);
    let inDoc = false;
    const bodyLines = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (/^##\s+(?:📖\s*)?Documentaci[oó]n\s*$/i.test(trimmed)) {
        inDoc = true;
        continue;
      }
      if (inDoc && /^##\s+/.test(trimmed)) {
        break;
      }
      if (inDoc) {
        bodyLines.push(line);
      }
    }
    return bodyLines.join('\n').trim();
  }

  function renderProjectPageMarkdown(projectObj, detail, existingContent = '') {
    const proj = projectObj || {};
    const projId = String(proj.id || '').trim().toUpperCase() || 'GENERAL';
    const projName = proj.name || projId;
    const projStatus = proj.status || 'active';
    const stats = (detail && detail.stats) || {};
    const topics = (detail && Array.isArray(detail.topics)) ? detail.topics : [];
    const activeTasks = (detail && Array.isArray(detail.active_tasks)) ? detail.active_tasks : [];
    const backlogTasks = (detail && Array.isArray(detail.backlog_tasks)) ? detail.backlog_tasks : [];
    const notes = (detail && Array.isArray(detail.notes)) ? detail.notes : [];
    const completedTasks = (detail && Array.isArray(detail.completed_tasks)) ? detail.completed_tasks : [];

    const lines = [];
    lines.push(`# 📁 ${projId} — ${projName}`);
    lines.push(`> Estado: ${projStatus}`);
    if (proj.description) {
      const descText = String(proj.description).replace(/\r?\n/g, ' ').trim();
      if (descText) {
        lines.push(`> Descripción: ${descText}`);
      }
    }
    lines.push(
      `> Progreso: ${stats.completion_rate ?? 0}% (${stats.done_tasks ?? 0}/${stats.total_tasks ?? 0}) | Backlog: ${stats.backlog_tasks ?? backlogTasks.length} | 🍅 ${stats.total_pomodoro_minutes || 0} min`
    );
    lines.push('');

    const formatTask = (t) => {
      const isDone = t.status === 'done' || t.is_done;
      const isCancelled = t.status === 'cancelled' || t.is_cancelled;
      const checkbox = isDone ? '[x]' : '[ ]';
      const premojiPart = t.premoji ? `${t.premoji} ` : '';
      const rawTitle = `${premojiPart}${t.title || ''}`.trim();
      const bodyTitle = isCancelled ? `~~${rawTitle}~~` : rawTitle;
      const mins = Number(t.time_spent_minutes || 0);
      const timePart = mins > 0 ? ` *(🍅 ${mins} min)*` : '';
      let line = `- ${checkbox} ${bodyTitle}${timePart}`;
      if (t.description) {
        const descLines = String(t.description)
          .split(/\r?\n/)
          .map((d) => d.trim())
          .filter(Boolean)
          .map((d) => `  - ${d}`);
        if (descLines.length > 0) {
          line += `\n${descLines.join('\n')}`;
        }
      }
      return line;
    };

    lines.push('## 🎯 Topics');
    if (topics.length > 0) {
      for (const top of topics) {
        lines.push(`- ${top.title || ''}`);
      }
    } else {
      lines.push('_Sin topics activos._');
    }
    lines.push('');

    lines.push('## ⏳ Tareas en Curso');
    if (activeTasks.length > 0) {
      for (const t of activeTasks) {
        lines.push(formatTask(t));
      }
    } else {
      lines.push('_Sin tareas en curso._');
    }
    lines.push('');

    lines.push('## 🗂️ Backlog');
    if (backlogTasks.length > 0) {
      for (const t of backlogTasks) {
        lines.push(formatTask(t));
      }
    } else {
      lines.push('_Sin tareas en backlog._');
    }
    lines.push('');

    lines.push('## 📝 Notas');
    if (notes.length > 0) {
      for (const n of notes) {
        lines.push(`### ${n.title || 'Nota'}`);
        for (const b of n.content || []) {
          lines.push(`- ${b}`);
        }
      }
    } else {
      lines.push('_Sin notas registradas._');
    }
    lines.push('');

    lines.push('## ✅ Histórico Completadas');
    if (completedTasks.length > 0) {
      for (const t of completedTasks) {
        lines.push(formatTask(t));
      }
    } else {
      lines.push('_Sin tareas completadas._');
    }
    lines.push('');

    const preservedDoc = extractProjectDocumentationBody(existingContent);
    if (preservedDoc) {
      lines.push('## 📖 Documentación');
      lines.push('');
      lines.push(preservedDoc);
      lines.push('');
    } else {
      lines.push('## 📖 Documentación');
      lines.push('');
      lines.push('<!-- Documentación técnica y notas permanentes del proyecto (preservada al sincronizar) -->');
      lines.push('');
    }

    return lines.join('\n').trim() + '\n';
  }

  // ===========================================================================
  // 6. Motor de Operaciones de Vault sobre GitHub API (GitHubVaultEngine)
  // ===========================================================================
  const GitHubVaultEngine = {
    activeWeekCache: new Map(),
    calendarCache: new Map(),
    peopleCache: new Map(),
    taskTypesCache: new Map(),

    async getTaskTypes(vault) {
      let yamlTypes = [];
      let sha = null;
      try {
        const fileData = await GitHubRestClient.getFile(vault, 'data/task_types.yaml');
        if (fileData && fileData.content) {
          sha = fileData.sha || null;
          const cached = this.taskTypesCache.get(vault.id);
          if (cached && sha && cached.sha === sha) {
            return cached.types;
          }
          yamlTypes = parseTaskTypesYaml(fileData.content);
        }
      } catch (_) {}
      const merged = mergeTaskTypes(yamlTypes);
      this.taskTypesCache.set(vault.id, { sha, types: merged });
      return merged;
    },

    async getPeople(vault) {
      if (this.peopleCache.has(vault.id)) {
        return this.peopleCache.get(vault.id);
      }
      let list = [];
      try {
        const fileData = await GitHubRestClient.getFile(vault, 'data/tables/people.yaml');
        if (fileData && fileData.content) {
          list = parsePeopleYaml(fileData.content);
        }
      } catch (_) {}
      this.peopleCache.set(vault.id, list);
      return list;
    },

    async savePeople(vault, peopleList) {
      const yamlStr = serializePeopleYaml(peopleList);
      await GitHubRestClient.putFile(vault, 'data/tables/people.yaml', yamlStr, 'chore(people): update people.yaml');
      this.peopleCache.set(vault.id, peopleList);
    },

    async autoRegisterPeopleInText(vault, ...texts) {
      const combined = texts.filter(Boolean).join(' ');
      if (!combined || !combined.includes('@')) return;
      const re = /(?:^|[\s(\[])@([A-Za-zÁÉÍÓÚáéíóúñÑ0-9_-]+)/g;
      const foundHandles = new Set();
      let m;
      while ((m = re.exec(combined)) !== null) {
        if (m[1]) foundHandles.add('@' + m[1]);
      }
      if (foundHandles.size === 0) return;

      const list = await this.getPeople(vault);
      const existingLower = new Set(list.map((p) => (p.handle || '').toLowerCase()));
      let changed = false;
      const todayStr = new Date().toISOString().slice(0, 10);

      for (const handle of foundHandles) {
        if (!existingLower.has(handle.toLowerCase())) {
          const cleanRaw = handle.slice(1);
          const formattedName = cleanRaw.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ');
          const nextNum = list.length + 1;
          list.push({
            id: `PER-${String(nextNum).padStart(4, '0')}`,
            handle,
            name: formattedName,
            created_at: todayStr,
            status: 'active'
          });
          existingLower.add(handle.toLowerCase());
          changed = true;
        }
      }
      if (changed) {
        try {
          await this.savePeople(vault, list);
        } catch (err) {
          console.warn('No se pudo guardar people.yaml en GitHub:', err);
        }
      }
    },

    async getWorkCalendar(vault) {
      if (this.calendarCache.has(vault.id)) {
        return this.calendarCache.get(vault.id);
      }
      let cal = null;
      try {
        const fileData = await GitHubRestClient.getFile(vault, 'data/work_calendar.yaml');
        if (fileData && fileData.content) {
          cal = parseWorkCalendarYaml(fileData.content);
        }
      } catch (_) {}
      if (!cal) {
        cal = getDefaultWorkCalendar(vault.vault_type);
      }
      this.calendarCache.set(vault.id, cal);
      return cal;
    },

    async saveWorkCalendar(vault, calConfig) {
      const yamlStr = serializeWorkCalendarYaml(calConfig);
      await GitHubRestClient.putFile(vault, 'data/work_calendar.yaml', yamlStr, 'chore(calendar): update work_calendar.yaml');
      this.calendarCache.set(vault.id, calConfig);
    },

    async getRecurringTasks(vault) {
      try {
        const fileData = await GitHubRestClient.getFile(vault, 'data/tables/recurring_tasks.yaml');
        return parseRecurringTasksYaml(fileData.content);
      } catch (err) {
        if (err.status === 404) return [];
        throw err;
      }
    },

    async saveRecurringTasks(vault, tasks) {
      const yamlStr = serializeRecurringTasksYaml(tasks);
      await GitHubRestClient.putFile(vault, 'data/tables/recurring_tasks.yaml', yamlStr, 'chore(recurring): update recurring_tasks.yaml');
    },

    injectRecurringTaskIntoWeekState(weekState, r, taskTypes = null) {
      if (!r.active) return 0;
      let count = 0;
      const isMatchWeek = (r.recurrence_type !== 'interval_weeks') ||
        ((weekState.week_number - (Number(r.base_week) || 1)) % (Number(r.interval_weeks) || 1) === 0);

      if (!isMatchWeek) return 0;

      const catalog = Array.isArray(taskTypes) && taskTypes.length > 0 ? taskTypes : DEFAULT_TASK_TYPES;
      const resolvePremoji = (tType) => {
        const spec = catalog.find((t) => t.key === tType);
        return spec ? (spec.premoji || '') : '';
      };

      if (r.recurrence_type === 'week_tasks') {
        const exists = weekState.week_tasks.some((t) => t.title.toLowerCase() === r.title.toLowerCase());
        if (!exists) {
          const tType = r.task_type || 'task';
          weekState.week_tasks.push(syncTaskFlags({
            id: `TSK-GH-${Date.now().toString().slice(-4)}${Math.floor(Math.random() * 100)}`,
            title: r.title,
            status: 'pending',
            task_type: tType,
            premoji: resolvePremoji(tType),
            project_id: r.project_id || null,
            is_week_task: true,
            day_number: null
          }));
          count++;
        }
      } else if (r.recurrence_type === 'weekly_days' || r.recurrence_type === 'interval_weeks') {
        const daysToInject = r.recurrence_type === 'interval_weeks'
          ? [Number(r.day_of_week) || 0]
          : (Array.isArray(r.days_of_week) ? r.days_of_week : []);

        for (const weekdayIdx of daysToInject) {
          if (weekdayIdx >= 0 && weekdayIdx < weekState.days.length) {
            const targetDay = weekState.days[weekdayIdx];
            const exists = targetDay.tasks.some((t) => t.title.toLowerCase() === r.title.toLowerCase());
            if (!exists) {
              const tType = r.task_type || 'meeting';
              targetDay.tasks.push(syncTaskFlags({
                id: `TSK-GH-${Date.now().toString().slice(-4)}${Math.floor(Math.random() * 100)}`,
                title: r.title,
                status: 'pending',
                task_type: tType,
                premoji: resolvePremoji(tType),
                project_id: r.project_id || null,
                is_week_task: false,
                day_number: targetDay.day_number
              }));
              count++;
            }
          }
        }
      }
      return count;
    },

    async ensureScaffolding(vault) {
      const defaultCalYaml = serializeWorkCalendarYaml(getDefaultWorkCalendar(vault.vault_type));
      const defaultTaskTypesYaml = `task_types:
  - key: meeting
    label: Reunión
    premoji: "🫱🏼‍🫲🏽"
    text_prefixes: ["reunión:", "reunion:"]
    emoji_aliases: ["🤝"]
  - key: task
    label: Tarea
    premoji: ""
  - key: event
    label: Evento
    premoji: "🎟️"
    text_prefixes: ["evento:", "event:"]
    emoji_aliases: ["🎟️", "🎪"]
  - key: bug
    label: Bug / Incidencia
    premoji: "🐛"
    text_prefixes: ["bug:", "fix:"]
  - key: call
    label: Llamada
    premoji: "📞"
    text_prefixes: ["call:", "llamada:"]
  - key: spike
    label: Spike / Investigación
    premoji: "🔬"
    text_prefixes: ["spike:"]
`;
      const filesToCheck = [
        { path: 'data/config.yaml', content: `vault_type: ${vault.vault_type || 'work'}\nname: "${vault.repo || 'MyVault'}"\nversion: 1\n` },
        { path: 'data/work_calendar.yaml', content: defaultCalYaml },
        { path: 'data/task_types.yaml', content: defaultTaskTypesYaml },
        { path: 'data/tables/recurring_tasks.yaml', content: 'recurring_tasks: []\n' },
        { path: 'data/tables/tasks.yaml', content: 'tasks: []\n' },
        { path: 'data/tables/people.yaml', content: 'people: []\n' }
      ];

      // Comprobar existencia en paralelo y crear solo los faltantes secuencialmente (evita 409 de Git)
      const checks = await Promise.allSettled(
        filesToCheck.map((item) => GitHubRestClient.getFile(vault, item.path))
      );
      for (let i = 0; i < filesToCheck.length; i++) {
        if (checks[i].status === 'rejected' && checks[i].reason && checks[i].reason.status === 404) {
          await GitHubRestClient.putFile(vault, filesToCheck[i].path, filesToCheck[i].content, `chore: initialize ${filesToCheck[i].path}`);
        }
      }
    },

    async listAvailableWeeks(vault) {
      const items = await GitHubRestClient.listContents(vault, '');
      const weeks = [];
      for (const item of items) {
        if (item.type === 'file') {
          const parsed = parseWeekFilename(item.name);
          if (parsed) {
            GitHubRestClient.shaCache.set(GitHubRestClient._cacheKey(vault, item.name), item.sha);
            weeks.push(parsed);
          }
        }
      }
      weeks.sort((a, b) => (b.year !== a.year ? b.year - a.year : b.week_number - a.week_number));
      return weeks;
    },

    async loadOrCreateWeek(vault, year = null, weekNumber = null, preloadedTaskTypes = null) {
      const [weeks, taskTypes] = await Promise.all([
        this.listAvailableWeeks(vault),
        preloadedTaskTypes ? Promise.resolve(preloadedTaskTypes) : this.getTaskTypes(vault)
      ]);
      if (weeks.length === 0) {
        await this.ensureScaffolding(vault);
      }
      const nowIso = getIsoWeekInfo(new Date());

      let targetYear = year ? Number(year) : null;
      let targetWeek = weekNumber ? Number(weekNumber) : null;
      let targetFile = null;

      if (targetYear && targetWeek) {
        const found = weeks.find((w) => w.year === targetYear && w.week_number === targetWeek);
        if (found) targetFile = found.file;
      } else if (weeks.length > 0) {
        targetYear = weeks[0].year;
        targetWeek = weeks[0].week_number;
        targetFile = weeks[0].file;
      } else {
        targetYear = nowIso.year;
        targetWeek = nowIso.week_number;
      }

      if (!targetFile) {
        const firstDay = getDateFromIsoWeek(targetYear, targetWeek, 1);
        targetFile = formatWeekFilename(targetYear, firstDay.getUTCMonth() + 1, targetWeek);
      }

      let parsedWeek;
      try {
        const fileData = await GitHubRestClient.getFile(vault, targetFile);
        parsedWeek = BitacoraMarkdownCodec.parseWeekMarkdown(fileData.content, targetYear, targetWeek, vault, taskTypes);
      } catch (err) {
        if (err.status === 404) {
          const [calRes, recRes] = await Promise.allSettled([
            this.getWorkCalendar(vault),
            this.getRecurringTasks(vault)
          ]);
          const calConfig = calRes.status === 'fulfilled' ? calRes.value : getDefaultWorkCalendar(vault.vault_type);
          parsedWeek = BitacoraMarkdownCodec.createEmptyWeekState(targetYear, targetWeek, vault, calConfig);
          const recList = recRes.status === 'fulfilled' && Array.isArray(recRes.value) ? recRes.value : [];
          for (const r of recList) {
            if (r.active) this.injectRecurringTaskIntoWeekState(parsedWeek, r, taskTypes);
          }
          const initialMd = BitacoraMarkdownCodec.renderWeekMarkdown(parsedWeek);
          await GitHubRestClient.putFile(vault, targetFile, initialMd, `chore: create bitacora ${targetFile}`);
          const existsInList = weeks.some((w) => w.year === targetYear && w.week_number === targetWeek);
          if (!existsInList) {
            weeks.unshift({
              year: targetYear,
              month: parsedWeek.month,
              week_number: targetWeek,
              key: `${targetYear}-W${String(targetWeek).padStart(2, '0')}`,
              file: targetFile
            });
          }
        } else {
          throw err;
        }
      }

      parsedWeek.file = targetFile;
      parsedWeek.available_weeks = weeks;
      this.activeWeekCache.set(vault.id, parsedWeek);
      return parsedWeek;
    },

    async saveWeekState(vault, weekState, commitMsg) {
      const md = BitacoraMarkdownCodec.renderWeekMarkdown(weekState);
      await GitHubRestClient.putFile(vault, weekState.file, md, commitMsg);
      this.activeWeekCache.set(vault.id, weekState);
    },

    async getHubData(vault, { dayNumber = null, year = null, weekNumber = null } = {}) {
      // Paralelizar todas las lecturas independientes de GitHub REST (caché + deduplicación en vuelo)
      const [
        weekRes,
        taskTypesRes,
        peopleRes,
        projectsRes,
        recurringRes,
        calendarRes,
        configRes,
        menuConfigRes
      ] = await Promise.allSettled([
        this.loadOrCreateWeek(vault, year, weekNumber),
        this.getTaskTypes(vault),
        this.getPeople(vault),
        GitHubRestClient.getFile(vault, 'data/tables/projects.yaml'),
        this.getRecurringTasks(vault),
        this.getWorkCalendar(vault),
        GitHubRestClient.getFile(vault, 'data/config.yaml'),
        GitHubRestClient.getFile(vault, 'data/menu_config.yaml')
      ]);

      if (weekRes.status === 'rejected') {
        throw weekRes.reason;
      }

      const weekState = weekRes.value;
      const taskTypes = taskTypesRes.status === 'fulfilled' && Array.isArray(taskTypesRes.value)
        ? taskTypesRes.value
        : mergeTaskTypes([]);
      const savedPeople = peopleRes.status === 'fulfilled' && Array.isArray(peopleRes.value)
        ? peopleRes.value
        : [];
      const projectsFile = projectsRes.status === 'fulfilled' ? projectsRes.value : null;
      const recList = recurringRes.status === 'fulfilled' && Array.isArray(recurringRes.value)
        ? recurringRes.value
        : [];
      const calConfig = calendarRes.status === 'fulfilled' ? calendarRes.value : null;
      const configFile = configRes.status === 'fulfilled' ? configRes.value : null;
      const menuConfigFile = menuConfigRes.status === 'fulfilled' ? menuConfigRes.value : null;
      const featureFlags = parseFeatureFlagsYaml(configFile && configFile.content ? configFile.content : '');
      const parsedMenu = (menuConfigFile && menuConfigFile.content)
        ? parseMenuConfigYaml(menuConfigFile.content)
        : null;
      const topMenu = Array.isArray(parsedMenu) && parsedMenu.length > 0
        ? parsedMenu
        : DEFAULT_WEB_TOP_MENU;

      const now = new Date();
      const nowIso = getIsoWeekInfo(now);
      const todayDate = now.getDate();

      // Arrastre automático día a día de tareas pendientes previas (paridad con Brackets CLI)
      const isCurrentWeek =
        (weekState.year === nowIso.year && weekState.week_number === nowIso.week_number) ||
        (year === null && weekNumber === null);

      if (isCurrentWeek && weekState.days.some((d) => d.day_number === todayDate)) {
        const recTitles = new Set();
        recList.forEach((r) => {
          if (r.active && r.title) recTitles.add(r.title.trim().toLowerCase());
        });

        const rolled = rolloverDayTasksInWeekState(weekState, todayDate, recTitles);
        if (rolled > 0) {
          try {
            await this.saveWeekState(
              vault,
              weekState,
              `chore(rollover): move ${rolled} pending task(s) to day ${todayDate}`
            );
          } catch (err) {
            console.warn('No se pudo persistir rollover diario en GitHub:', err);
          }
        }
      }

      let activeDay = null;
      if (dayNumber !== null && !Number.isNaN(Number(dayNumber))) {
        activeDay = weekState.days.find((d) => d.day_number === Number(dayNumber)) || null;
      }
      if (!activeDay) {
        activeDay = weekState.days.find((d) => d.day_number === todayDate) || weekState.days[0] || null;
      }

      const attachTaskMeta = (tasks) =>
        (Array.isArray(tasks) ? tasks : []).map((t) => ({
          ...t,
          topic_id: t.topic_id || getTopicLinkId(vault.id, 'task', t.title) || null,
          time_spent_minutes: getTaskTimeMinutes(vault.id, t.id)
        }));

      const daysData = weekState.days.map((d) => ({
        day_number: d.day_number,
        weekday_letter: d.weekday_letter,
        weekday_name: d.weekday_name,
        location_emoji: d.location_emoji,
        location_note: d.location_note,
        is_active: Boolean(activeDay && d.day_number === activeDay.day_number),
        is_today: d.day_number === todayDate,
        task_count: d.tasks.length,
        tasks: attachTaskMeta(d.tasks)
      }));

      const projSet = new Set(['GENERAL']);
      weekState.topics.forEach((t) => t.project_id && projSet.add(t.project_id));
      weekState.week_tasks.forEach((t) => t.project_id && projSet.add(t.project_id));
      weekState.days.forEach((d) => d.tasks.forEach((t) => t.project_id && projSet.add(t.project_id)));

      // Recopilar personas guardadas (people.yaml) + menciones en la semana actual
      const peopleMap = new Map();
      savedPeople.forEach((p) => {
        if (p.handle && p.status !== 'inactive') {
          peopleMap.set(p.handle.toLowerCase(), {
            id: p.id,
            handle: p.handle,
            name: p.name || p.handle.replace(/^@/, '')
          });
        }
      });
      const scanMentionTexts = [
        ...weekState.topics.map((t) => t.title),
        ...weekState.week_tasks.flatMap((t) => [t.title, t.description]),
        ...weekState.days.flatMap((d) => d.tasks.flatMap((t) => [t.title, t.description])),
        ...weekState.notes.flatMap((n) => [n.title, ...(n.content || [])])
      ];
      const mentionRe = /(?:^|[\s(\[])@([A-Za-zÁÉÍÓÚáéíóúñÑ0-9_-]+)/g;
      scanMentionTexts.forEach((txt) => {
        if (!txt || !txt.includes('@')) return;
        let m;
        while ((m = mentionRe.exec(txt)) !== null) {
          const handle = '@' + m[1];
          if (!peopleMap.has(handle.toLowerCase())) {
            peopleMap.set(handle.toLowerCase(), {
              id: null,
              handle,
              name: m[1].replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ')
            });
          }
        }
      });
      const peopleData = Array.from(peopleMap.values()).sort((a, b) => a.handle.localeCompare(b.handle));

      const projStatusMap = new Map();
      if (projectsFile && projectsFile.content) {
        let curId = null;
        projectsFile.content.split(/\r?\n/).forEach((l) => {
          const idM = l.match(/^\s*-\s*id:\s*['"]?([A-Za-z0-9_-]+)['"]?/);
          if (idM) {
            curId = idM[1].trim();
            if (curId !== 'POR_ASIGNAR' && !projStatusMap.has(curId)) {
              projStatusMap.set(curId, 'active');
            }
            return;
          }
          const stM = l.match(/^\s+status:\s*['"]?([A-Za-z_-]+)['"]?\s*$/);
          if (stM && curId && curId !== 'POR_ASIGNAR') {
            const rawSt = stM[1].trim().toLowerCase();
            const normSt = (rawSt === 'completed' || rawSt === 'resolved' || rawSt === 'done')
              ? 'resolved'
              : ((rawSt === 'inactive' || rawSt === 'paused' || rawSt === 'archived') ? 'inactive' : 'active');
            projStatusMap.set(curId, normSt);
          }
        });
      }
      const statusOrder = { active: 0, inactive: 1, resolved: 2 };
      const hubProjects = Array.from(projSet)
        .filter((code) => code && code !== 'POR_ASIGNAR')
        .map((code) => ({
          id: code,
          name: code,
          status: projStatusMap.get(code) || 'active'
        }))
        .sort((a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) || a.id.localeCompare(b.id));

      const locationOptions =
        calConfig && Array.isArray(calConfig.location_options) && calConfig.location_options.length > 0
          ? calConfig.location_options
          : null;

      const hydratedWeekTasks = attachTaskMeta(weekState.week_tasks);
      const hydratedAllTasks = [
        ...daysData.flatMap((d) => d.tasks),
        ...hydratedWeekTasks
      ];
      const hydratedNotes = (weekState.notes || []).map((n) => ({
        ...n,
        topic_id: n.topic_id || getTopicLinkId(vault.id, 'note', n.title) || null
      }));
      const topicsWithLinked = (weekState.topics || []).map((top) => ({
        ...top,
        tasks: hydratedAllTasks.filter((t) => t.topic_id === top.id),
        notes: hydratedNotes.filter((n) => n.topic_id === top.id)
      }));

      return {
        vault: {
          name: vault.name,
          path: `${vault.owner}/${vault.repo} (${vault.branch})`,
          storage_mode: 'github',
          id: vault.id
        },
        week: {
          year: weekState.year,
          week_number: weekState.week_number,
          month: weekState.month,
          weight: weekState.weight,
          file: weekState.file
        },
        active_day: activeDay
          ? {
              day_number: activeDay.day_number,
              location_emoji: activeDay.location_emoji,
              location_note: activeDay.location_note
            }
          : null,
        days: daysData,
        today_tasks: activeDay ? (daysData.find((d) => d.day_number === activeDay.day_number)?.tasks || []) : [],
        week_tasks: hydratedWeekTasks,
        notes: hydratedNotes,
        topics: topicsWithLinked,
        definitions: weekState.definitions,
        people: peopleData,
        task_types: taskTypes.map((t) => ({
          key: t.key,
          label: t.label || t.key,
          premoji: t.premoji || ''
        })),
        location_options: locationOptions,
        available_weeks: weekState.available_weeks || [],
        projects: hubProjects,
        feature_flags: featureFlags,
        top_menu: topMenu
      };
    },

    async _consolidateFiles(vault, {
      filePattern,
      validateOrder = null,
      emptyMessage,
      outputFile,
      title,
      subtitleBuilder,
      entryIcon,
      unitLabel,
      countKey,
      deleteSource = false,
      invalidateWeekCache = false
    }) {
      const items = await GitHubRestClient.listContents(vault, '');
      const matched = [];
      for (const item of items) {
        if (!item || (item.type && item.type !== 'file')) continue;
        const m = String(item.name || '').match(filePattern);
        if (!m) continue;
        const orderKey = parseInt(m[1], 10);
        if (validateOrder && !validateOrder(orderKey)) continue;
        if (item.sha) {
          GitHubRestClient.shaCache.set(GitHubRestClient._cacheKey(vault, item.name), item.sha);
        }
        matched.push({ name: item.name, sha: item.sha || null, orderKey });
      }

      if (matched.length === 0) {
        return { success: false, message: emptyMessage };
      }

      matched.sort((a, b) => a.orderKey - b.orderKey);
      const fetched = await Promise.all(
        matched.map(async (entry) => {
          const fileData = await GitHubRestClient.getFile(vault, entry.name);
          return {
            name: entry.name,
            orderKey: entry.orderKey,
            sha: (fileData && fileData.sha) || entry.sha || null,
            content: (fileData && fileData.content) || ''
          };
        })
      );

      const mergedMd = buildConsolidatedMarkdown(
        title,
        subtitleBuilder(fetched.length),
        entryIcon,
        fetched
      );

      await GitHubRestClient.putFile(
        vault,
        outputFile,
        mergedMd,
        `chore(consolidate): merge ${fetched.length} ${unitLabel} into ${outputFile}`
      );

      if (deleteSource) {
        for (const entry of fetched) {
          await GitHubRestClient.deleteFile(
            vault,
            entry.name,
            `chore(consolidate): delete ${entry.name} after consolidating ${outputFile}`,
            entry.sha || null
          );
        }
        if (invalidateWeekCache) {
          this.activeWeekCache.delete(vault.id);
        }
      }

      return {
        success: true,
        file: outputFile,
        [countKey]: fetched.length
      };
    },

    async consolidateMonth(vault, bodyObj = {}) {
      const now = new Date();
      const targetYear = bodyObj && bodyObj.year ? Number(bodyObj.year) : now.getFullYear();
      const targetMonth = bodyObj && bodyObj.month ? Number(bodyObj.month) : (now.getMonth() + 1);
      if (!Number.isInteger(targetYear) || !Number.isInteger(targetMonth) || targetMonth < 1 || targetMonth > 12) {
        const err = new Error('Año o mes inválido para consolidación mensual.');
        err.status = 400;
        throw err;
      }

      const mm = String(targetMonth).padStart(2, '0');
      return await this._consolidateFiles(vault, {
        filePattern: new RegExp(`^\\[${targetYear}\\]\\[${mm}\\]Week(\\d+)\\.md$`),
        emptyMessage: `No se encontraron bitácoras semanales para ${targetYear}-${mm}.`,
        outputFile: `[${targetYear}][${mm}].md`,
        title: `# Consolidado ${targetYear}-${mm}`,
        subtitleBuilder: (n) => `> Consolidado mensual (${n} semana(s))`,
        entryIcon: '📅',
        unitLabel: 'week(s)',
        countKey: 'weeks_merged',
        deleteSource: Boolean(bodyObj && bodyObj.delete_source),
        invalidateWeekCache: true
      });
    },

    async consolidateYear(vault, bodyObj = {}) {
      const now = new Date();
      const targetYear = bodyObj && bodyObj.year ? Number(bodyObj.year) : now.getFullYear();
      if (!Number.isInteger(targetYear)) {
        const err = new Error('Año inválido para consolidación anual.');
        err.status = 400;
        throw err;
      }

      return await this._consolidateFiles(vault, {
        filePattern: new RegExp(`^\\[${targetYear}\\]\\[(\\d{2})\\]\\.md$`),
        validateOrder: (m) => m >= 1 && m <= 12,
        emptyMessage: `No se encontraron consolidados mensuales ([${targetYear}][MM].md) para consolidar el año ${targetYear}.`,
        outputFile: `[${targetYear}].md`,
        title: `# Consolidado ${targetYear}`,
        subtitleBuilder: (n) => `> Consolidado anual (${n} mes(es))`,
        entryIcon: '🗓️',
        unitLabel: 'month(s)',
        countKey: 'months_merged',
        deleteSource: Boolean(bodyObj && bodyObj.delete_source),
        invalidateWeekCache: false
      });
    },

    findTaskInWeek(weekState, taskId) {
      const wIdx = weekState.week_tasks.findIndex((t) => t.id === taskId);
      if (wIdx >= 0) {
        return { list: weekState.week_tasks, index: wIdx, task: weekState.week_tasks[wIdx], day: null };
      }
      for (const d of weekState.days) {
        const dIdx = d.tasks.findIndex((t) => t.id === taskId);
        if (dIdx >= 0) {
          return { list: d.tasks, index: dIdx, task: d.tasks[dIdx], day: d };
        }
      }
      return null;
    },

    async getProjectsCatalog(vault) {
      try {
        const pf = await GitHubRestClient.getFile(vault, 'data/tables/projects.yaml');
        return parseProjectsYaml(pf.content);
      } catch (err) {
        if (err && err.status && err.status !== 404) throw err;
        return [];
      }
    },

    async getIdeasList(vault) {
      try {
        const f = await GitHubRestClient.getFile(vault, IDEAS_FILE);
        return parseIdeasMarkdown(f.content).map(({ id, title, status, project_id, content }) => ({
          id,
          title,
          status,
          project_id,
          content
        }));
      } catch (err) {
        if (err && err.status && err.status !== 404) throw err;
        return [];
      }
    },

    async getBacklogList(vault) {
      try {
        const f = await GitHubRestClient.getFile(vault, BACKLOG_FILE);
        return parseBacklogMarkdown(f.content);
      } catch (err) {
        if (err && err.status && err.status !== 404) throw err;
        return [];
      }
    },

    async getProjectDetail(vault, rawProjectId, context = {}) {
      const projectId = normProj(rawProjectId);
      const mdFile = getProjectPageFilename(projectId);

      const loadWeek = async () => {
        if (context.weekState) return context.weekState;
        const cached = this.activeWeekCache.get(vault.id);
        if (cached) return cached;
        return await this.loadOrCreateWeek(vault, null, null);
      };

      const loadMainOptional = async () => {
        if (context.skipMainRead) return null;
        try {
          return await GitHubRestClient.getFile(vault, mdFile);
        } catch (_) {
          return null;
        }
      };

      const [projectsList, weekState, backlogItems, allIdeas] = await Promise.all([
        context.projectsList ? Promise.resolve(context.projectsList) : this.getProjectsCatalog(vault),
        loadWeek(),
        context.backlogItems ? Promise.resolve(context.backlogItems) : this.getBacklogList(vault),
        context.allIdeas ? Promise.resolve(context.allIdeas) : this.getIdeasList(vault),
        loadMainOptional()
      ]);

      const projEntry = (projectsList || []).find((p) => normProj(p.id) === projectId);
      const projectObj = {
        id: projectId,
        name: (projEntry && projEntry.name) || projectId,
        description: (projEntry && projEntry.description) || null,
        status: (projEntry && projEntry.status) || 'active',
        md_file: mdFile
      };

      const attachTaskMeta = (t, extra = {}) => ({
        ...t,
        ...extra,
        time_spent_minutes: getTaskTimeMinutes(vault.id, t.id)
      });

      const weekTasks = (weekState.week_tasks || []).map((t) =>
        attachTaskMeta(t, { is_week_task: true, day_number: t.day_number ?? null })
      );
      const dayTasks = (weekState.days || []).flatMap((d) =>
        (d.tasks || []).map((t) =>
          attachTaskMeta(t, { is_week_task: false, day_number: d.day_number })
        )
      );

      const activeTasks = [];
      const completedTasks = [];
      for (const t of [...weekTasks, ...dayTasks]) {
        if (normProj(t.project_id) !== projectId) continue;
        if (t.status === 'done' || t.is_done || t.status === 'cancelled' || t.is_cancelled) {
          completedTasks.push(t);
        } else {
          activeTasks.push(t);
        }
      }

      const backlogTasks = (backlogItems || [])
        .filter((b) => normProj(b.project_id) === projectId)
        .map((b) => attachTaskMeta(b));

      const doneTasks = completedTasks.filter((t) => t.status === 'done' || t.is_done).length;
      const cancelledTasks = completedTasks.filter((t) => t.status === 'cancelled' || t.is_cancelled).length;
      const pendingTasks = activeTasks.length + backlogTasks.length;
      const totalTasks = activeTasks.length + backlogTasks.length + completedTasks.length;
      const activeTotal = totalTasks - cancelledTasks;
      const completionRate = activeTotal > 0 ? Math.round((doneTasks / activeTotal) * 1000) / 10 : 0;

      const allProjTasks = [...activeTasks, ...backlogTasks, ...completedTasks];
      const totalPomodoroMinutes = allProjTasks.reduce(
        (acc, t) => acc + (Number(t.time_spent_minutes) || 0),
        0
      );

      const topics = (weekState.topics || [])
        .filter((top) => normProj(top.project_id) === projectId)
        .map((top) => ({
          ...top,
          tasks: allProjTasks.filter((t) => (t.topic_id || getTopicLinkId(vault.id, 'task', t.title)) === top.id),
          notes: (weekState.notes || [])
            .map((n) => ({ ...n, topic_id: n.topic_id || getTopicLinkId(vault.id, 'note', n.title) || null }))
            .filter((n) => n.topic_id === top.id)
        }));
      const notes = (weekState.notes || [])
        .filter((n) => normProj(n.project_id) === projectId)
        .map((n) => ({ ...n, topic_id: n.topic_id || getTopicLinkId(vault.id, 'note', n.title) || null }));
      const ideas = (allIdeas || []).filter((idea) => normProj(idea.project_id) === projectId);
      const definitions = collectProjectDefinitions(
        weekState.definitions || [],
        projectObj,
        topics,
        allProjTasks,
        notes,
        ideas
      );

      return {
        project: projectObj,
        stats: {
          total_tasks: totalTasks,
          done_tasks: doneTasks,
          pending_tasks: pendingTasks,
          backlog_tasks: backlogTasks.length,
          completion_rate: completionRate,
          total_pomodoro_minutes: totalPomodoroMinutes
        },
        topics,
        active_tasks: activeTasks,
        backlog_tasks: backlogTasks,
        completed_tasks: completedTasks,
        notes,
        ideas,
        definitions
      };
    },

    async syncProjectPage(vault, rawProjectId, context = {}) {
      const cleanRaw = String(rawProjectId || '').trim();
      if (!cleanRaw) {
        const err = new Error('El ID del proyecto es obligatorio.');
        err.status = 400;
        throw err;
      }
      const projectId = normProj(cleanRaw);
      const mdFile = getProjectPageFilename(projectId);

      let existingContent = '';
      let existingSha = null;
      try {
        const existingFile = await GitHubRestClient.getFile(vault, mdFile);
        existingContent = existingFile.content || '';
        existingSha = existingFile.sha || null;
      } catch (err) {
        if (err && err.status && err.status !== 404) throw err;
      }

      const detail = await this.getProjectDetail(vault, projectId, {
        ...context,
        skipMainRead: true
      });
      const renderedMd = renderProjectPageMarkdown(detail.project, detail, existingContent);
      await GitHubRestClient.putFile(
        vault,
        mdFile,
        renderedMd,
        `chore(project): sync ${projectId} page`,
        existingSha
      );

      return {
        success: true,
        project_id: projectId,
        file: mdFile
      };
    },

    async syncAllProjectPages(vault, weekState = null) {
      const [projectsList, resolvedWeek, backlogItems, allIdeas] = await Promise.all([
        this.getProjectsCatalog(vault),
        weekState ? Promise.resolve(weekState) : (this.activeWeekCache.get(vault.id) || this.loadOrCreateWeek(vault, null, null)),
        this.getBacklogList(vault),
        this.getIdeasList(vault)
      ]);

      const sharedContext = {
        projectsList,
        weekState: resolvedWeek,
        backlogItems,
        allIdeas
      };

      const files = [];
      for (const proj of projectsList) {
        const res = await this.syncProjectPage(vault, proj.id, sharedContext);
        files.push(res.file);
      }

      return {
        success: true,
        total_projects: projectsList.length,
        files
      };
    },

    async handleApiRequest(vault, method, pathname, searchParams, bodyObj) {
      // 1. GET /api/hub
      if (method === 'GET' && pathname === '/api/hub') {
        const dayParam = searchParams.get('day');
        const yearParam = searchParams.get('year');
        const weekParam = searchParams.get('week');
        return await this.getHubData(vault, {
          dayNumber: dayParam ? Number(dayParam) : null,
          year: yearParam ? Number(yearParam) : null,
          weekNumber: weekParam ? Number(weekParam) : null
        });
      }

      // 2. POST /api/sync o /api/sync/all
      if (method === 'POST' && (pathname === '/api/sync' || pathname === '/api/sync/all')) {
        GitHubRestClient.clearCache();
        this.peopleCache.delete(vault.id);
        this.calendarCache.delete(vault.id);
        this.taskTypesCache.delete(vault.id);
        const yearParam = bodyObj && bodyObj.year ? Number(bodyObj.year) : null;
        const weekParam = bodyObj && (bodyObj.week || bodyObj.week_number) ? Number(bodyObj.week || bodyObj.week_number) : null;
        const refreshed = await this.loadOrCreateWeek(vault, yearParam, weekParam);
        return { status: 'ok', success: true, synced: 1, file: refreshed.file, mode: 'github' };
      }

      // 2b. POST /api/consolidate/month y POST /api/consolidate/year
      if (method === 'POST' && pathname === '/api/consolidate/month') {
        return await this.consolidateMonth(vault, bodyObj || {});
      }
      if (method === 'POST' && pathname === '/api/consolidate/year') {
        return await this.consolidateYear(vault, bodyObj || {});
      }

      // Obtener semana activa en memoria o cargarla
      const reqYear = bodyObj && bodyObj.year ? Number(bodyObj.year) : null;
      const reqWeek = bodyObj && (bodyObj.week || bodyObj.week_number) ? Number(bodyObj.week || bodyObj.week_number) : null;
      let weekState = this.activeWeekCache.get(vault.id);
      if (!weekState || (reqYear && reqWeek && (weekState.year !== reqYear || weekState.week_number !== reqWeek))) {
        weekState = await this.loadOrCreateWeek(vault, reqYear, reqWeek);
      }

      // 3. POST /api/tasks (Crear tarea)
      if (method === 'POST' && pathname === '/api/tasks') {
        const rawTitle = (bodyObj.title || '').trim();
        if (!rawTitle) throw new Error('El título de la tarea es obligatorio.');
        const taskTypes = await this.getTaskTypes(vault);
        const { task_type, premoji, clean_title: afterType } = BitacoraMarkdownCodec.detectTaskTypeAndCleanTitle(rawTitle, taskTypes);
        const { project_id, clean_title } = BitacoraMarkdownCodec.parseProjectTag(afterType);
        const initialStatus = bodyObj.is_done === true ? 'done' : (bodyObj.status || 'pending');
        const finalTaskType = bodyObj.task_type || task_type;
        const matchedSpec = taskTypes.find((t) => t.key === finalTaskType);
        const finalPremoji = premoji || (matchedSpec ? (matchedSpec.premoji || '') : '');
        const newTask = syncTaskFlags({
          id: `TSK-GH-${Date.now().toString().slice(-4)}`,
          title: clean_title,
          status: initialStatus,
          task_type: finalTaskType,
          premoji: finalPremoji,
          project_id: bodyObj.project_id || project_id || null,
          topic_id: bodyObj.topic_id || null,
          description: (bodyObj.description || '').trim() || null
        });
        if (newTask.topic_id) {
          setTopicLinkId(vault.id, 'task', newTask.title, newTask.topic_id);
        }

        const rawTarget = String(bodyObj.target || '');
        if (rawTarget === 'week') {
          weekState.week_tasks.push(newTask);
        } else {
          let targetDayNum = bodyObj.day_number ?? bodyObj.day ?? null;
          if (rawTarget.startsWith('day:')) {
            targetDayNum = Number(rawTarget.slice(4));
          } else if (/^\d+$/.test(rawTarget)) {
            targetDayNum = Number(rawTarget);
          }
          const targetDay =
            (targetDayNum !== null && weekState.days.find((d) => d.day_number === Number(targetDayNum))) ||
            weekState.days.find((d) => d.day_number === new Date().getDate()) ||
            weekState.days[0];
          if (targetDay) {
            targetDay.tasks.push(newTask);
            sortTasksPendingFirst(targetDay.tasks);
          } else {
            weekState.week_tasks.push(newTask);
          }
        }

        await this.saveWeekState(vault, weekState, `feat(task): add "${clean_title}"`);
        await this.autoRegisterPeopleInText(vault, clean_title, newTask.description);
        return { success: true, task: newTask };
      }

      // 4. Toggle Task: POST/PATCH /api/tasks/:id/toggle
      const mToggle = pathname.match(/^\/api\/tasks\/([^/]+)\/toggle$/);
      if (mToggle && (method === 'POST' || method === 'PATCH')) {
        const taskId = decodeURIComponent(mToggle[1]);
        const found = this.findTaskInWeek(weekState, taskId);
        if (!found) throw new Error(`Tarea ${taskId} no encontrada.`);
        found.task.status = found.task.status === 'done' ? 'pending' : 'done';
        syncTaskFlags(found.task);

        // Si era una tarea de la semana (sin día fijo) y se marca como resuelta, trasladarla automáticamente a hoy
        if (found.day === null && found.task.status === 'done') {
          found.list.splice(found.index, 1);
          found.task.is_week_task = false;
          const todayDate = new Date().getDate();
          let targetDay = weekState.days.find((d) => d.day_number === todayDate);
          if (!targetDay && weekState.days.length > 0) {
            targetDay = weekState.days[0];
          }
          if (targetDay) {
            found.task.day_number = targetDay.day_number;
            targetDay.tasks.push(found.task);
            sortTasksPendingFirst(targetDay.tasks);
          } else {
            weekState.week_tasks.push(found.task);
          }
        } else if (found.day) {
          sortTasksPendingFirst(found.day.tasks);
        }

        await this.saveWeekState(vault, weekState, `chore(task): toggle "${found.task.title}" -> ${found.task.status}`);
        return { success: true, new_status: found.task.status, task: found.task };
      }

      // 4b. Register Pomodoro minutes: POST /api/tasks/:id/pomodoro
      const mPomodoro = pathname.match(/^\/api\/tasks\/([^/]+)\/pomodoro$/);
      if (mPomodoro && method === 'POST') {
        const taskId = decodeURIComponent(mPomodoro[1]);
        const found = this.findTaskInWeek(weekState, taskId);
        if (!found) {
          const err = new Error(`Tarea ${taskId} no encontrada.`);
          err.status = 404;
          throw err;
        }
        const minutes = Number(bodyObj && bodyObj.minutes);
        if (!Number.isFinite(minutes) || minutes <= 0) {
          const err = new Error('Los minutos deben ser mayores que 0.');
          err.status = 400;
          throw err;
        }
        const time_spent_minutes = incrementTaskTimeMinutes(vault.id, taskId, minutes);
        return { success: true, task: { ...found.task, time_spent_minutes } };
      }

      // 5. Edit / Delete Task: PATCH/DELETE /api/tasks/:id
      const mTask = pathname.match(/^\/api\/tasks\/([^/]+)$/);
      if (mTask) {
        const taskId = decodeURIComponent(mTask[1]);
        const found = this.findTaskInWeek(weekState, taskId);
        if (!found) throw new Error(`Tarea ${taskId} no encontrada.`);

        if (method === 'DELETE') {
          found.list.splice(found.index, 1);
          await this.saveWeekState(vault, weekState, `chore(task): delete "${found.task.title}"`);
          return { success: true, deleted_id: taskId };
        }

        if (method === 'PATCH') {
          if (bodyObj.title !== undefined) {
            const taskTypes = await this.getTaskTypes(vault);
            const { task_type, premoji, clean_title: afterType } = BitacoraMarkdownCodec.detectTaskTypeAndCleanTitle(bodyObj.title, taskTypes);
            const { project_id, clean_title } = BitacoraMarkdownCodec.parseProjectTag(afterType);
            found.task.title = clean_title;
            if (task_type !== 'task') {
              found.task.task_type = task_type;
              found.task.premoji = premoji;
            }
            if (project_id) found.task.project_id = project_id;
          }
          if (bodyObj.status !== undefined) {
            found.task.status = bodyObj.status;
            syncTaskFlags(found.task);
            if (found.day) sortTasksPendingFirst(found.day.tasks);
          }
          if (bodyObj.description !== undefined) found.task.description = (bodyObj.description || '').trim() || null;
          if (bodyObj.topic_id !== undefined) {
            found.task.topic_id = bodyObj.topic_id || null;
            setTopicLinkId(vault.id, 'task', found.task.title, found.task.topic_id);
          }

          const target = bodyObj.target;
          if (target !== undefined || bodyObj.day_number !== undefined) {
            found.list.splice(found.index, 1);
            if (target === 'week' || bodyObj.day_number === 'week' || bodyObj.day_number === null) {
              found.task.is_week_task = true;
              found.task.day_number = null;
              weekState.week_tasks.push(found.task);
            } else if (target === 'today') {
              found.task.is_week_task = false;
              const todayDate = new Date().getDate();
              let destDay = weekState.days.find((d) => d.day_number === todayDate) || weekState.days[0];
              if (destDay) {
                found.task.day_number = destDay.day_number;
                destDay.tasks.push(found.task);
                sortTasksPendingFirst(destDay.tasks);
              } else {
                weekState.week_tasks.push(found.task);
              }
            } else {
              const dNum = target && String(target).startsWith('day:') ? Number(target.replace('day:', '')) : Number(bodyObj.day_number);
              const destDay = weekState.days.find((d) => d.day_number === dNum);
              if (destDay) {
                found.task.is_week_task = false;
                found.task.day_number = dNum;
                destDay.tasks.push(found.task);
                sortTasksPendingFirst(destDay.tasks);
              } else {
                weekState.week_tasks.push(found.task);
              }
            }
          }

          await this.saveWeekState(vault, weekState, `chore(task): update "${found.task.title}"`);
          await this.autoRegisterPeopleInText(vault, found.task.title, found.task.description);
          return { success: true, task: found.task };
        }
      }

      // 6. Cambiar ubicación del día: POST/PATCH /api/days/:day/location
      const mLoc = pathname.match(/^\/api\/days\/(\d+)\/location$/);
      if (mLoc && (method === 'POST' || method === 'PATCH')) {
        const dayNum = Number(mLoc[1]);
        const dayObj = weekState.days.find((d) => d.day_number === dayNum);
        if (!dayObj) throw new Error(`Día ${dayNum} no encontrado.`);
        dayObj.location_emoji = bodyObj.emoji || bodyObj.location_emoji || '🏠';
        if (bodyObj.location_note !== undefined) {
          dayObj.location_note = bodyObj.location_note || null;
        }
        await this.saveWeekState(vault, weekState, `chore(day): update location for day ${dayNum}`);
        return { success: true, day_number: dayNum, location_emoji: dayObj.location_emoji };
      }

      // 7. Topics CRUD: /api/topics
      if (pathname === '/api/topics' && method === 'POST') {
        const rawTitle = (bodyObj.title || '').trim();
        const { project_id, clean_title } = BitacoraMarkdownCodec.parseProjectTag(rawTitle);
        const newTop = {
          id: `TOP-GH-${Date.now().toString().slice(-4)}`,
          title: clean_title,
          project_id: bodyObj.project_id || project_id || null,
          status: 'active'
        };
        weekState.topics.push(newTop);
        await this.saveWeekState(vault, weekState, `feat(topic): add "${clean_title}"`);
        await this.autoRegisterPeopleInText(vault, clean_title);
        return { success: true, topic: newTop };
      }
      const mTopic = pathname.match(/^\/api\/topics\/([^/]+)$/);
      if (mTopic) {
        const topId = decodeURIComponent(mTopic[1]);
        const idx = weekState.topics.findIndex((t) => t.id === topId);
        if (idx < 0) throw new Error(`Topic ${topId} no encontrado.`);
        if (method === 'DELETE') {
          weekState.topics.splice(idx, 1);
          await this.saveWeekState(vault, weekState, `chore(topic): remove topic`);
          return { success: true };
        }
        if (method === 'PATCH') {
          const { project_id, clean_title } = BitacoraMarkdownCodec.parseProjectTag(bodyObj.title || weekState.topics[idx].title);
          weekState.topics[idx].title = clean_title;
          if (project_id || bodyObj.project_id) weekState.topics[idx].project_id = bodyObj.project_id || project_id;
          await this.saveWeekState(vault, weekState, `chore(topic): update "${clean_title}"`);
          await this.autoRegisterPeopleInText(vault, clean_title);
          return { success: true, topic: weekState.topics[idx] };
        }
      }

      // 8. Notes CRUD: /api/notes
      if (pathname === '/api/notes' && method === 'POST') {
        const { project_id, clean_title } = BitacoraMarkdownCodec.parseProjectTag(bodyObj.title || 'Nota');
        const bullets = Array.isArray(bodyObj.content)
          ? bodyObj.content
          : String(bodyObj.content || '')
              .split(/\r?\n/)
              .map((l) => l.trim().replace(/^[-*•]\s*/, ''))
              .filter(Boolean);
        const newNote = {
          id: `NOTE-GH-${Date.now().toString().slice(-4)}`,
          title: clean_title,
          project_id: bodyObj.project_id || project_id || null,
          topic_id: bodyObj.topic_id || null,
          content: bullets
        };
        if (newNote.topic_id) {
          setTopicLinkId(vault.id, 'note', newNote.title, newNote.topic_id);
        }
        weekState.notes.push(newNote);
        await this.saveWeekState(vault, weekState, `feat(note): add "${clean_title}"`);
        await this.autoRegisterPeopleInText(vault, clean_title, ...bullets);
        return { success: true, note: newNote };
      }
      const mNote = pathname.match(/^\/api\/notes\/([^/]+)$/);
      if (mNote) {
        const noteId = decodeURIComponent(mNote[1]);
        const idx = weekState.notes.findIndex((n) => n.id === noteId);
        if (idx < 0) throw new Error(`Nota ${noteId} no encontrada.`);
        if (method === 'DELETE') {
          weekState.notes.splice(idx, 1);
          await this.saveWeekState(vault, weekState, `chore(note): delete note`);
          return { success: true };
        }
        if (method === 'PATCH') {
          if (bodyObj.title !== undefined) {
            const { project_id, clean_title } = BitacoraMarkdownCodec.parseProjectTag(bodyObj.title);
            weekState.notes[idx].title = clean_title;
            if (project_id) weekState.notes[idx].project_id = project_id;
          }
          if (bodyObj.content !== undefined) {
            weekState.notes[idx].content = Array.isArray(bodyObj.content)
              ? bodyObj.content
              : String(bodyObj.content || '')
                  .split(/\r?\n/)
                  .map((l) => l.trim().replace(/^[-*•]\s*/, ''))
                  .filter(Boolean);
          }
          await this.saveWeekState(vault, weekState, `chore(note): update "${weekState.notes[idx].title}"`);
          await this.autoRegisterPeopleInText(vault, weekState.notes[idx].title, ...(weekState.notes[idx].content || []));
          return { success: true, note: weekState.notes[idx] };
        }
      }

      // 9. Definitions CRUD: /api/definitions
      if (pathname === '/api/definitions' && method === 'POST') {
        let code = (bodyObj.id || bodyObj.code || '').trim();
        let url = (bodyObj.url || '').trim();

        // Auto-extract Jira ticket si code está vacío o si code es una URL
        if (!code && url) {
          const m = url.match(/(?:browse\/|issues?\/|selectedIssue=|key=|^|[\/?#&])([A-Za-z][A-Za-z0-9_]*-\d+)(?:[/&#? ]|$)/i);
          if (m) code = m[1].toUpperCase();
        } else if (code.startsWith('http://') || code.startsWith('https://')) {
          const m = code.match(/(?:browse\/|issues?\/|selectedIssue=|key=|^|[\/?#&])([A-Za-z][A-Za-z0-9_]*-\d+)(?:[/&#? ]|$)/i);
          if (m) {
            if (!url) url = code;
            code = m[1].toUpperCase();
          }
        }

        const cleanTicket = code.replace(/[\[\]🎫]/g, '').trim();
        if (/^[A-Za-z][A-Za-z0-9_]*-\d+$/i.test(cleanTicket)) {
          code = `[🎫${cleanTicket.toUpperCase()}]`;
          if (!url) url = `https://jira.example.com/browse/${cleanTicket.toUpperCase()}`;
        } else if (!code.startsWith('[')) {
          code = `[${code}]`;
        }

        const existingIdx = weekState.definitions.findIndex((d) => d.id === code);
        if (existingIdx >= 0) weekState.definitions[existingIdx].url = url;
        else weekState.definitions.push({ id: code, url });
        await this.saveWeekState(vault, weekState, `feat(def): save definition ${code}`);
        return { success: true, definition: { id: code, url } };
      }
      const mDef = pathname.match(/^\/api\/definitions\/(.+)$/);
      if (mDef) {
        const defId = decodeURIComponent(mDef[1]);
        const idx = weekState.definitions.findIndex((d) => d.id === defId || d.id === `[${defId}]`);
        if (idx < 0) throw new Error(`Definición ${defId} no encontrada.`);
        if (method === 'DELETE') {
          weekState.definitions.splice(idx, 1);
          await this.saveWeekState(vault, weekState, `chore(def): remove ${defId}`);
          return { success: true };
        }
        if (method === 'PATCH') {
          if (bodyObj.id) weekState.definitions[idx].id = bodyObj.id.startsWith('[') ? bodyObj.id : `[${bodyObj.id}]`;
          if (bodyObj.url) weekState.definitions[idx].url = bodyObj.url;
          await this.saveWeekState(vault, weekState, `chore(def): update ${defId}`);
          return { success: true, definition: weekState.definitions[idx] };
        }
      }

      // 10. Reordenar elementos: POST /api/reorder
      if (pathname === '/api/reorder' && method === 'POST') {
        const ids = Array.isArray(bodyObj.ids) ? bodyObj.ids : (Array.isArray(bodyObj.ordered_ids) ? bodyObj.ordered_ids : []);
        const rType = bodyObj.type;
        const reorderArray = (arr) => {
          const map = new Map(arr.map((item) => [item.id, item]));
          const reordered = ids.map((id) => map.get(id)).filter(Boolean);
          arr.forEach((item) => {
            if (!ids.includes(item.id)) reordered.push(item);
          });
          return reordered;
        };
        if ((rType === 'today_tasks' || rType === 'day_tasks') && bodyObj.day_number !== undefined) {
          const d = weekState.days.find((day) => day.day_number === Number(bodyObj.day_number));
          if (d) d.tasks = reorderArray(d.tasks);
        } else if (rType === 'week_tasks') {
          weekState.week_tasks = reorderArray(weekState.week_tasks);
        } else if (rType === 'topics') {
          weekState.topics = reorderArray(weekState.topics);
        } else if (rType === 'notes') {
          weekState.notes = reorderArray(weekState.notes);
        } else if (rType === 'definitions') {
          weekState.definitions = reorderArray(weekState.definitions);
        }
        await this.saveWeekState(vault, weekState, `chore: reorder ${rType}`);
        return { success: true };
      }

      // 11. Semanas: GET /api/weeks, preview/delete semana, POST /api/weeks/next, POST /api/weeks/extra-day, POST/PATCH /api/weeks/weight
      if (pathname === '/api/weeks' && method === 'GET') {
        const weeks = await this.listAvailableWeeks(vault);
        return { weeks };
      }
      const mWeekPreview = pathname.match(/^\/api\/weeks\/(\d{4})\/(\d{1,2})\/delete-preview$/);
      if (mWeekPreview && method === 'GET') {
        const yVal = Number(mWeekPreview[1]);
        const wVal = Number(mWeekPreview[2]);
        const key = `${yVal}-W${String(wVal).padStart(2, '0')}`;
        const weeks = await this.listAvailableWeeks(vault);
        const found = weeks.find((w) => Number(w.year) === yVal && Number(w.week_number) === wVal);
        const yamlRel = `data/weeks/${key}.yaml`;
        let yamlExists = false;
        try {
          await GitHubRestClient.getFile(vault, yamlRel);
          yamlExists = true;
        } catch (_) {}
        return {
          year: yVal,
          week_number: wVal,
          key,
          yaml_exists: yamlExists,
          yaml_file: yamlExists ? yamlRel : null,
          md_exists: Boolean(found && found.file),
          md_file: found ? found.file : null,
          exclusive_task_ids: [],
          shared_task_ids: [],
          exclusive_topic_ids: [],
          shared_topic_ids: [],
          exclusive_note_ids: [],
          shared_note_ids: [],
          exclusive_total: 0,
          shared_total: 0
        };
      }
      const mWeekDel = pathname.match(/^\/api\/weeks\/(\d{4})\/(\d{1,2})$/);
      if (mWeekDel && method === 'DELETE') {
        const yVal = Number(mWeekDel[1]);
        const wVal = Number(mWeekDel[2]);
        const key = `${yVal}-W${String(wVal).padStart(2, '0')}`;
        const weeks = await this.listAvailableWeeks(vault);
        const found = weeks.find((w) => Number(w.year) === yVal && Number(w.week_number) === wVal);
        let deletedMd = false;
        let deletedYaml = false;
        if (found && found.file) {
          try {
            await GitHubRestClient.deleteFile(vault, found.file, `chore(week): delete ${found.file}`);
            deletedMd = true;
          } catch (_) {}
        }
        const yamlRel = `data/weeks/${key}.yaml`;
        try {
          await GitHubRestClient.deleteFile(vault, yamlRel, `chore(week): delete ${yamlRel}`);
          deletedYaml = true;
        } catch (_) {}
        if (!deletedMd && !deletedYaml) {
          const err = new Error(`Semana ${key} no encontrada`);
          err.status = 404;
          throw err;
        }
        return {
          success: true,
          year: yVal,
          week_number: wVal,
          key,
          deleted_yaml: deletedYaml,
          deleted_md: deletedMd,
          md_file: found ? found.file : null,
          removed_tasks: 0,
          removed_topics: 0,
          removed_notes: 0,
          preserved_shared_total: 0
        };
      }
      if (pathname === '/api/weeks/next' && method === 'POST') {
        const nextWeekNum = weekState.week_number >= 52 ? 1 : weekState.week_number + 1;
        const nextYear = weekState.week_number >= 52 ? weekState.year + 1 : weekState.year;
        const [calRes, recRes, typesRes] = await Promise.allSettled([
          this.getWorkCalendar(vault),
          this.getRecurringTasks(vault),
          this.getTaskTypes(vault)
        ]);
        const calConfig = calRes.status === 'fulfilled' ? calRes.value : getDefaultWorkCalendar(vault.vault_type);
        const recList = recRes.status === 'fulfilled' && Array.isArray(recRes.value) ? recRes.value : [];
        const taskTypes = typesRes.status === 'fulfilled' ? typesRes.value : null;
        const nextState = BitacoraMarkdownCodec.createEmptyWeekState(nextYear, nextWeekNum, vault, calConfig);
        let injectedRecCount = 0;
        const recTitles = new Set();
        for (const r of recList) {
          if (r.active) {
            if (r.title) recTitles.add(r.title.trim().toLowerCase());
            injectedRecCount += this.injectRecurringTaskIntoWeekState(nextState, r, taskTypes);
          }
        }
        nextState.topics = [...weekState.topics];
        const isRollable = (t) =>
          t.status === 'pending' &&
          t.task_type !== 'meeting' &&
          !t.recurring_id &&
          !recTitles.has((t.title || '').trim().toLowerCase());
        const pendingTasks = [
          ...weekState.week_tasks.filter(isRollable),
          ...weekState.days.flatMap((d) => d.tasks.filter(isRollable))
        ];
        nextState.week_tasks = pendingTasks;
        const nextFile = formatWeekFilename(nextYear, nextState.month, nextWeekNum);
        nextState.file = nextFile;
        await this.saveWeekState(vault, nextState, `feat(week): create ${nextFile} with rollover`);
        return {
          success: true,
          year: nextYear,
          week_number: nextWeekNum,
          file: nextFile,
          rolled_over_tasks: pendingTasks.length,
          injected_recurring: injectedRecCount
        };
      }
      if (pathname === '/api/weeks/extra-day' && method === 'POST') {
        const dNum = Number(bodyObj.day_number);
        const existing = weekState.days.find((d) => d.day_number === dNum);
        if (!existing) {
          weekState.days.push({
            day_number: dNum,
            weekday_letter: 'S',
            weekday_name: 'Día Extra',
            location_emoji: bodyObj.location_emoji || '🛠️',
            location_note: bodyObj.location_note || null,
            task_count: 0,
            tasks: []
          });
        }
        await this.saveWeekState(vault, weekState, `feat(day): add extra day ${dNum}`);
        return { success: true, day_number: dNum };
      }
      if (pathname === '/api/weeks/weight' && (method === 'POST' || method === 'PATCH')) {
        const rawWeight = bodyObj.weight;
        if (rawWeight === null || rawWeight === undefined || String(rawWeight).trim() === '') {
          weekState.weight = null;
        } else {
          const parsedWeight = parseFloat(String(rawWeight).replace(',', '.').trim());
          if (Number.isNaN(parsedWeight) || !Number.isFinite(parsedWeight)) {
            const err = new Error('El peso debe ser un valor numérico válido (ej: 81.5).');
            err.status = 400;
            throw err;
          }
          weekState.weight = parsedWeight;
        }
        const commitMsg = weekState.weight !== null
          ? `chore(week): set weight ${weekState.weight} kg`
          : 'chore(week): clear weight';
        await this.saveWeekState(vault, weekState, commitMsg);
        return {
          success: true,
          year: weekState.year,
          week_number: weekState.week_number,
          weight: weekState.weight
        };
      }

      // 12. Ideas: GET/POST /api/ideas, PATCH /api/ideas/:id
      if (pathname === '/api/ideas') {
        if (method === 'GET') {
          const ideas = await this.getIdeasList(vault);
          return { ideas };
        }
        if (method === 'POST') {
          let currentMd = '# 🧠Ideas\n\n## 📁 GENERAL\n';
          try {
            const f = await GitHubRestClient.getFile(vault, IDEAS_FILE);
            currentMd = f.content;
          } catch (_) {}
          const newLine = `- [ ] ${(bodyObj.title || '').trim()}\n`;
          const updatedMd = currentMd.trimEnd() + '\n' + newLine;
          await GitHubRestClient.putFile(vault, IDEAS_FILE, updatedMd, `feat(idea): add idea`);
          return { success: true, idea: { id: `IDEA-${Date.now()}`, title: bodyObj.title, status: 'evaluating' } };
        }
      }

      const mIdea = pathname.match(/^\/api\/ideas\/([^/]+)$/);
      if (mIdea && method === 'PATCH') {
        const ideaId = decodeURIComponent(mIdea[1]);
        let f;
        try {
          f = await GitHubRestClient.getFile(vault, IDEAS_FILE);
        } catch (err) {
          const notFound = new Error(`Idea ${ideaId} no encontrada.`);
          notFound.status = 404;
          throw notFound;
        }
        const parsedIdeas = parseIdeasMarkdown(f.content);
        const target = parsedIdeas.find((it) => it.id === ideaId);
        if (!target) {
          const notFound = new Error(`Idea ${ideaId} no encontrada.`);
          notFound.status = 404;
          throw notFound;
        }

        const rawStatus = String(bodyObj.status || '').trim().toLowerCase();
        let newStatus;
        if (rawStatus === 'accepted' || rawStatus === 'done' || rawStatus === 'x') {
          newStatus = 'accepted';
        } else if (rawStatus === 'discarded' || rawStatus === 'cancelled' || rawStatus === 'rejected') {
          newStatus = 'discarded';
        } else if (rawStatus === 'evaluating' || rawStatus === 'pending') {
          newStatus = 'evaluating';
        } else {
          // Si no se especifica estado, alternar [ ] <-> [x]
          newStatus = target.status === 'accepted' ? 'evaluating' : 'accepted';
        }

        const newTitle = bodyObj.title !== undefined && String(bodyObj.title).trim()
          ? String(bodyObj.title).trim()
          : target.title;

        let formattedLine;
        if (newStatus === 'accepted') {
          formattedLine = `${target.indent}- [x] ${newTitle}`;
        } else if (newStatus === 'discarded') {
          formattedLine = `${target.indent}- [ ] ~~${newTitle}~~`;
        } else {
          formattedLine = `${target.indent}- [ ] ${newTitle}`;
        }

        const lines = String(f.content || '').split(/\r?\n/);
        lines[target.lineIndex] = formattedLine;
        await GitHubRestClient.putFile(
          vault,
          IDEAS_FILE,
          lines.join('\n'),
          `chore(idea): set ${ideaId} status=${newStatus}`
        );

        return {
          success: true,
          idea: {
            id: target.id,
            title: newTitle,
            status: newStatus,
            project_id: target.project_id
          }
        };
      }

      // 12.5 Backlog: GET/POST /api/backlog, POST /api/backlog/schedule
      if (pathname === '/api/backlog' || pathname === '/api/backlog/schedule') {
        if (pathname === '/api/backlog' && method === 'GET') {
          const backlog_tasks = await this.getBacklogList(vault);
          return { backlog_tasks };
        }

        if (pathname === '/api/backlog' && method === 'POST') {
          let rawTitle = (bodyObj.title || '').trim();
          if (!rawTitle) return { success: false, error: 'El título es obligatorio' };
          let proj = (bodyObj.project_id || '').trim();
          const tagMatch = rawTitle.match(/#\[([A-Za-z0-9_-]+)\]/);
          if (tagMatch) {
            if (!proj) proj = tagMatch[1].trim();
            rawTitle = rawTitle.replace(tagMatch[0], '').trim();
          }
          proj = proj || 'GENERAL';

          let currentMd = '# ✅BackLog de Proyectos\n\n## 📁 GENERAL\n';
          try {
            const f = await GitHubRestClient.getFile(vault, BACKLOG_FILE);
            currentMd = f.content;
          } catch (_) {}

          const lines = currentMd.split(/\r?\n/);
          const headerRegex = new RegExp(`^##\\s*📁?\\s*${proj.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
          const headerIdx = lines.findIndex((l) => headerRegex.test(l.trim()));
          const newLine = `- [ ] ${rawTitle}`;

          if (headerIdx >= 0) {
            let insertAt = headerIdx + 1;
            while (insertAt < lines.length && !lines[insertAt].trim().startsWith('## ')) {
              insertAt++;
            }
            while (insertAt > headerIdx + 1 && !lines[insertAt - 1].trim()) {
              insertAt--;
            }
            lines.splice(insertAt, 0, newLine);
          } else {
            if (lines.length && lines[lines.length - 1].trim()) lines.push('');
            lines.push(`## 📁 ${proj}`, newLine);
          }

          await GitHubRestClient.putFile(vault, BACKLOG_FILE, lines.join('\n'), `feat(backlog): add "${rawTitle}" [${proj}]`);
          return { success: true, task: { id: `BL-${Date.now()}`, title: rawTitle, project_id: proj, status: 'pending' } };
        }

        if (pathname === '/api/backlog/schedule' && method === 'POST') {
          const f = await GitHubRestClient.getFile(vault, BACKLOG_FILE);
          const items = parseBacklogMarkdown(f.content);
          const targetItem = items.find((it) => it.id === bodyObj.task_id);
          if (!targetItem) return { success: false, error: 'Tarea de backlog no encontrada' };

          const lines = f.content.split(/\r?\n/);
          lines.splice(targetItem.lineIndex, 1);
          await GitHubRestClient.putFile(vault, BACKLOG_FILE, lines.join('\n'), `chore(backlog): schedule "${targetItem.title}"`);

          const newTask = {
            id: `T-${Date.now()}`,
            title: targetItem.title,
            project_id: targetItem.project_id === 'GENERAL' ? null : targetItem.project_id,
            status: 'pending',
            is_done: false,
            is_cancelled: false,
            is_pending: true,
            task_type: 'task',
            premoji: '',
            description: ''
          };
          if (bodyObj.target === 'week') {
            weekState.week_tasks.unshift(newTask);
          } else {
            const dNum = Number(bodyObj.day_number);
            const dayObj = weekState.days.find((d) => d.day_number === dNum) || weekState.days[0];
            if (dayObj) dayObj.tasks.unshift(newTask);
          }
          await this.saveWeekState(vault, weekState, `feat(task): schedule from backlog "${targetItem.title}"`);
          return { success: true };
        }
      }

      // 13. Proyectos Resumen, Detalle y Sync: /api/projects*
      if (pathname === '/api/projects' && method === 'GET') {
        const map = new Map();
        const catalog = await this.getProjectsCatalog(vault);
        for (const p of catalog) {
          map.set(p.id, {
            id: p.id,
            name: p.name,
            status: p.status,
            total_tasks: 0,
            done_tasks: 0,
            pending_tasks: 0,
            backlog_count: 0,
            notes_count: 0,
            progress_pct: 0
          });
        }

        const allTasks = [...weekState.week_tasks, ...weekState.days.flatMap((d) => d.tasks)];
        for (const t of allTasks) {
          const pid = normProj(t.project_id);
          if (pid === 'POR_ASIGNAR') continue;
          if (!map.has(pid)) {
            map.set(pid, { id: pid, name: pid, status: 'active', total_tasks: 0, done_tasks: 0, pending_tasks: 0, backlog_count: 0, notes_count: 0, progress_pct: 0 });
          }
          const entry = map.get(pid);
          entry.total_tasks++;
          if (t.status === 'done') entry.done_tasks++;
          else if (t.status === 'pending') entry.pending_tasks++;
        }
        map.forEach((v) => {
          v.progress_pct = v.total_tasks > 0 ? Math.round((v.done_tasks / v.total_tasks) * 100) : 0;
        });
        const order = { active: 0, inactive: 1, resolved: 2 };
        const projects = Array.from(map.values()).sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.id.localeCompare(b.id));
        return { projects, total_projects: projects.length };
      }

      if (pathname === '/api/projects/sync-all' && method === 'POST') {
        return await this.syncAllProjectPages(vault, weekState);
      }

      const mProjSync = pathname.match(/^\/api\/projects\/([^/]+)\/sync$/);
      if (mProjSync && method === 'POST') {
        const projectId = decodeURIComponent(mProjSync[1]);
        return await this.syncProjectPage(vault, projectId, { weekState });
      }

      const mProjPreview = pathname.match(/^\/api\/projects\/([^/]+)\/delete-preview$/);
      if (mProjPreview && method === 'GET') {
        const rawId = decodeURIComponent(mProjPreview[1]).trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '_');
        const reserved = rawId === 'GENERAL' || rawId === 'POR_ASIGNAR';
        const mdRel = `[📋PROJECTS][${rawId}]Main.md`;
        let mdExists = false;
        try {
          await GitHubRestClient.getFile(vault, mdRel);
          mdExists = true;
        } catch (_) {}
        const allTasks = [...(weekState.week_tasks || []), ...(weekState.days || []).flatMap((d) => d.tasks || [])];
        const taskCount = allTasks.filter((t) => String(t.project_id || '').toUpperCase() === rawId).length;
        const topicCount = (weekState.topics || []).filter((tp) => String(tp.project_id || '').toUpperCase() === rawId).length;
        const noteCount = (weekState.notes || []).filter((n) => String(n.project_id || '').toUpperCase() === rawId).length;
        return {
          project_id: rawId,
          name: rawId,
          exists: true,
          reserved,
          md_exists: mdExists,
          md_file: mdExists ? mdRel : null,
          task_count: taskCount,
          topic_count: topicCount,
          note_count: noteCount,
          idea_count: 0,
          reassigned_total: taskCount + topicCount + noteCount
        };
      }

      const mProj = pathname.match(/^\/api\/projects\/([^/]+)$/);
      if (mProj && decodeURIComponent(mProj[1]).trim().toLowerCase() !== 'sync-all') {
        const rawProjParam = decodeURIComponent(mProj[1]);
        if (method === 'GET') {
          return await this.getProjectDetail(vault, rawProjParam, { weekState });
        }
        if (method === 'DELETE') {
          const rawId = rawProjParam.trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '_');
          if (rawId === 'GENERAL' || rawId === 'POR_ASIGNAR') {
            const err = new Error(`El proyecto del sistema '${rawId}' no se puede eliminar`);
            err.status = 400;
            throw err;
          }
          let removedFromTable = false;
          try {
            const pf = await GitHubRestClient.getFile(vault, 'data/tables/projects.yaml');
            const lines = (pf.content || '').split(/\r?\n/);
            const kept = [];
            let skipping = false;
            for (let i = 0; i < lines.length; i++) {
              const idM = lines[i].match(/^\s*-\s*id:\s*['"]?([A-Za-z0-9_-]+)['"]?/);
              if (idM) {
                if (idM[1].trim().toUpperCase() === rawId) {
                  skipping = true;
                  removedFromTable = true;
                  continue;
                }
                skipping = false;
              } else if (skipping && /^\S/.test(lines[i])) {
                skipping = false;
              }
              if (!skipping) kept.push(lines[i]);
            }
            if (removedFromTable) {
              await GitHubRestClient.putFile(vault, 'data/tables/projects.yaml', kept.join('\n'), `chore(project): delete ${rawId}`);
            }
          } catch (_) {}
          let deletedMd = false;
          const mdRel = `[📋PROJECTS][${rawId}]Main.md`;
          try {
            await GitHubRestClient.deleteFile(vault, mdRel, `chore(project): delete ${mdRel}`);
            deletedMd = true;
          } catch (_) {}
          return {
            success: true,
            project_id: rawId,
            removed_from_table: removedFromTable,
            deleted_md: deletedMd,
            md_file: deletedMd ? mdRel : null,
            reassigned_tasks: 0,
            reassigned_topics: 0,
            reassigned_notes: 0,
            reassigned_ideas: 0
          };
        }
        if (method === 'PATCH') {
          const rawId = rawProjParam.trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '_');
          const normStatus = normalizeProjectStatus(bodyObj.status || 'active');
          const pf = await GitHubRestClient.getFile(vault, 'data/tables/projects.yaml');
          const lines = (pf.content || '').split(/\r?\n/);
          let inTarget = false;
          let updatedStatus = false;
          for (let i = 0; i < lines.length; i++) {
            const idM = lines[i].match(/^\s*-\s*id:\s*['"]?([A-Za-z0-9_-]+)['"]?/);
            if (idM) {
              if (inTarget && !updatedStatus) {
                lines.splice(i, 0, `  status: ${normStatus}`);
                updatedStatus = true;
                break;
              }
              inTarget = idM[1].trim().toUpperCase() === rawId;
              continue;
            }
            if (inTarget && /^\s+status:\s*/.test(lines[i])) {
              lines[i] = `  status: ${normStatus}`;
              updatedStatus = true;
              break;
            }
          }
          if (inTarget && !updatedStatus) {
            lines.push(`  status: ${normStatus}`);
          }
          await GitHubRestClient.putFile(vault, 'data/tables/projects.yaml', lines.join('\n'), `chore(project): set ${rawId} status=${normStatus}`);
          return { success: true, project: { id: rawId, status: normStatus } };
        }
      }

      if (pathname === '/api/projects' && method === 'POST') {
        const rawId = String(bodyObj.id || bodyObj.name || '').trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
        if (!rawId) return { success: false, error: 'El ID del proyecto es obligatorio' };
        const projName = String(bodyObj.name || rawId).trim();

        let currentYaml = 'projects:\n';
        let exists = false;
        try {
          const pf = await GitHubRestClient.getFile(vault, 'data/tables/projects.yaml');
          currentYaml = pf.content || 'projects:\n';
          exists = new RegExp(`^\\s*-\\s*id:\\s*['"]?${rawId}['"]?\\s*$`, 'm').test(currentYaml);
        } catch (_) {}

        if (!exists) {
          const entry = `- id: ${rawId}\n  name: ${projName}\n  status: active\n`;
          const updatedYaml = currentYaml.trimEnd() + '\n' + entry;
          await GitHubRestClient.putFile(vault, 'data/tables/projects.yaml', updatedYaml, `feat(project): add ${rawId}`);
        }
        return { success: true, project: { id: rawId, name: projName, status: 'active' } };
      }

      // 14. Calendario Laboral: /api/calendar
      if (pathname === '/api/calendar' && method === 'GET') {
        const cal = await this.getWorkCalendar(vault);
        const cObj = cal.calendar || cal;
        return {
          work_pattern: cal.work_pattern,
          locations: cal.locations,
          holidays: cObj.holidays || [],
          vacations: cObj.vacations || [],
          closures: cObj.closures || [],
          intensive_workdays: cObj.intensive_workdays || [],
          summary: 'Calendario laboral cargado desde GitHub'
        };
      }
      if (pathname === '/api/calendar/holidays' && method === 'POST') {
        const cal = await this.getWorkCalendar(vault);
        if (!cal.calendar) cal.calendar = { holidays: [], vacations: [], closures: [], intensive_workdays: [] };
        cal.calendar.holidays.push({ date: bodyObj.date, name: bodyObj.name || 'Festivo' });
        await this.saveWorkCalendar(vault, cal);
        return { success: true, holidays: cal.calendar.holidays };
      }
      const mDelHol = pathname.match(/^\/api\/calendar\/holidays\/(\d+)$/);
      if (mDelHol && method === 'DELETE') {
        const idx = Number(mDelHol[1]);
        const cal = await this.getWorkCalendar(vault);
        if (cal.calendar && cal.calendar.holidays && idx >= 0 && idx < cal.calendar.holidays.length) {
          cal.calendar.holidays.splice(idx, 1);
          await this.saveWorkCalendar(vault, cal);
        }
        return { success: true, holidays: (cal.calendar && cal.calendar.holidays) || [] };
      }
      if (pathname === '/api/calendar/vacations' && method === 'POST') {
        const cal = await this.getWorkCalendar(vault);
        if (!cal.calendar) cal.calendar = { holidays: [], vacations: [], closures: [], intensive_workdays: [] };
        cal.calendar.vacations.push({ start: bodyObj.start, end: bodyObj.end, name: bodyObj.name || 'Vacaciones' });
        await this.saveWorkCalendar(vault, cal);
        return { success: true, vacations: cal.calendar.vacations };
      }
      const mDelVac = pathname.match(/^\/api\/calendar\/vacations\/(\d+)$/);
      if (mDelVac && method === 'DELETE') {
        const idx = Number(mDelVac[1]);
        const cal = await this.getWorkCalendar(vault);
        if (cal.calendar && cal.calendar.vacations && idx >= 0 && idx < cal.calendar.vacations.length) {
          cal.calendar.vacations.splice(idx, 1);
          await this.saveWorkCalendar(vault, cal);
        }
        return { success: true, vacations: (cal.calendar && cal.calendar.vacations) || [] };
      }
      if (pathname === '/api/calendar/pattern' && method === 'POST') {
        const cal = await this.getWorkCalendar(vault);
        if (bodyObj.defaults) {
          cal.work_pattern.defaults = Object.assign(cal.work_pattern.defaults || {}, bodyObj.defaults);
        }
        if (bodyObj.alternating_day) cal.work_pattern.alternating_day = bodyObj.alternating_day;
        if (bodyObj.even_week) cal.work_pattern.even_week = bodyObj.even_week;
        if (bodyObj.odd_week) cal.work_pattern.odd_week = bodyObj.odd_week;
        await this.saveWorkCalendar(vault, cal);
        return { success: true, work_pattern: cal.work_pattern };
      }
      if (pathname === '/api/calendar/apply' && method === 'POST') {
        const cal = await this.getWorkCalendar(vault);
        for (let i = 0; i < weekState.days.length; i++) {
          const d = weekState.days[i];
          const dt = getDateFromIsoWeek(weekState.year, weekState.week_number, i + 1);
          const { emoji, note } = resolveDayLocation(dt, weekState.week_number, cal, vault.vault_type);
          d.location_emoji = emoji;
          d.location_note = note;
        }
        await this.saveWeekState(vault, weekState, `chore(calendar): apply calendar to week ${weekState.week_number}`);
        return { success: true, changed: true, year: weekState.year, week_number: weekState.week_number };
      }

      // 15. Tareas Recurrentes: /api/recurring
      if (pathname === '/api/recurring' && method === 'GET') {
        const recList = await this.getRecurringTasks(vault);
        return { recurring_tasks: recList };
      }
      if (pathname === '/api/recurring' && method === 'POST') {
        const [recList, taskTypes] = await Promise.all([
          this.getRecurringTasks(vault),
          this.getTaskTypes(vault)
        ]);
        const { project_id, clean_title } = BitacoraMarkdownCodec.parseProjectTag(bodyObj.title || '');
        const newRec = {
          id: `REC-${String(recList.length + 1).padStart(4, '0')}`,
          title: clean_title,
          recurrence_type: bodyObj.recurrence_type || 'weekly_days',
          days_of_week: Array.isArray(bodyObj.days_of_week) ? bodyObj.days_of_week : [],
          interval_weeks: Number(bodyObj.interval_weeks) || 1,
          base_week: Number(bodyObj.base_week) || weekState.week_number || 1,
          day_of_week: Number(bodyObj.day_of_week) || 0,
          project_id: bodyObj.project_id || project_id || null,
          active: true,
          task_type: bodyObj.task_type || (clean_title.toLowerCase().includes('reunión') || clean_title.toLowerCase().includes('sync') ? 'meeting' : 'task')
        };
        recList.push(newRec);
        await this.saveRecurringTasks(vault, recList);
        this.injectRecurringTaskIntoWeekState(weekState, newRec, taskTypes);
        await this.saveWeekState(vault, weekState, `feat(rec): add recurring task ${newRec.id}`);
        return { success: true, recurring_task: newRec };
      }
      const mRecToggle = pathname.match(/^\/api\/recurring\/([^/]+)\/toggle$/);
      if (mRecToggle && method === 'PATCH') {
        const recId = decodeURIComponent(mRecToggle[1]);
        const recList = await this.getRecurringTasks(vault);
        const target = recList.find((r) => r.id === recId);
        if (target) {
          target.active = !target.active;
          await this.saveRecurringTasks(vault, recList);
          return { success: true, recurring_task: target };
        }
        throw new Error(`Tarea recurrente ${recId} no encontrada.`);
      }
      const mRecDel = pathname.match(/^\/api\/recurring\/([^/]+)$/);
      if (mRecDel && method === 'DELETE') {
        const recId = decodeURIComponent(mRecDel[1]);
        const recList = await this.getRecurringTasks(vault);
        const idx = recList.findIndex((r) => r.id === recId);
        if (idx >= 0) {
          recList.splice(idx, 1);
          await this.saveRecurringTasks(vault, recList);
          return { success: true };
        }
        throw new Error(`Tarea recurrente ${recId} no encontrada.`);
      }
      if (pathname === '/api/recurring/apply' && method === 'POST') {
        const [recList, taskTypes] = await Promise.all([
          this.getRecurringTasks(vault),
          this.getTaskTypes(vault)
        ]);
        let injected = 0;
        for (const r of recList) {
          if (r.active) {
            injected += this.injectRecurringTaskIntoWeekState(weekState, r, taskTypes);
          }
        }
        await this.saveWeekState(vault, weekState, `chore(rec): apply recurring tasks to week ${weekState.week_number}`);
        return { success: true, injected: injected, injected_tasks: injected };
      }

      return { success: true };
    }
  };

  // ===========================================================================
  // 7. Interceptor Híbrido de Fetch (Local Server + GitHub REST API v3)
  // ===========================================================================
  function makeJsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function installGitHubFetchInterceptor() {
    global.fetch = async function (input, init = {}) {
      const rawUrl = typeof input === 'string' ? input : input.url;
      let parsedUrl;
      try {
        parsedUrl = new URL(rawUrl, global.location.origin);
      } catch (_) {
        return originalFetch(input, init);
      }

      // Solo interceptar llamadas dirigidas a la API interna /api/*
      if (!parsedUrl.pathname.startsWith('/api/')) {
        return originalFetch(input, init);
      }

      const method = (init.method || 'GET').toUpperCase();
      let bodyObj = {};
      if (init.body && typeof init.body === 'string') {
        try {
          bodyObj = JSON.parse(init.body);
        } catch (_) {}
      }

      // 1. Interceptar GET /api/vaults para fusionar Vaults Locales + Vaults de GitHub
      if (method === 'GET' && parsedUrl.pathname === '/api/vaults') {
        let localVaults = [];
        let defaultVault = null;
        let localReachable = false;

        try {
          const localRes = await originalFetch(input, init);
          if (localRes.ok) {
            const localData = await localRes.json();
            localReachable = true;
            localVaults = (localData.vaults || []).map((v) =>
              Object.assign({}, v, { storage_mode: 'local', label: `${v.vault_type === 'personal' ? '🌱' : '💼'} ${v.name}` })
            );
            defaultVault = localData.default_vault;
          }
        } catch (_) {
          localReachable = false;
        }

        const remoteVaults = GitHubConfigStore.getRemoteVaults().map((rv) => ({
          name: rv.id,
          label: rv.name,
          path: `${rv.owner}/${rv.repo}@${rv.branch}`,
          description: rv.description,
          exists: true,
          storage_mode: 'github',
          is_default: false
        }));

        const allVaults = [...localVaults, ...remoteVaults];
        const preferred = GitHubConfigStore.getPreferredVault();
        const validPreferred = allVaults.find((v) => v.name === preferred);

        let chosenDefault = defaultVault;
        if (validPreferred) {
          chosenDefault = validPreferred.name;
        } else if (!localReachable && remoteVaults.length > 0) {
          chosenDefault = remoteVaults[0].name;
        }

        return makeJsonResponse({
          default_vault: chosenDefault,
          local_reachable: localReachable,
          vaults: allVaults
        });
      }

      // Determinar el vault objetivo de la petición
      const vaultIdentifier =
        parsedUrl.searchParams.get('vault') ||
        bodyObj.vault ||
        GitHubConfigStore.getPreferredVault() ||
        '';

      if (vaultIdentifier) {
        GitHubConfigStore.setPreferredVault(vaultIdentifier);
      }

      // Si el vault NO es de GitHub, enviar al servidor Python local normalmente
      if (!GitHubConfigStore.isGitHubVault(vaultIdentifier)) {
        return originalFetch(input, init);
      }

      // Resolver configuración del repositorio remoto de GitHub
      const vaultCfg = GitHubConfigStore.getVaultById(vaultIdentifier);
      if (!vaultCfg) {
        return makeJsonResponse({ error: `Vault remoto de GitHub '${vaultIdentifier}' no encontrado.` }, 404);
      }

      if (!GitHubConfigStore.hasToken()) {
        if (typeof global.openGitHubSettingsModal === 'function') {
          setTimeout(() => global.openGitHubSettingsModal(), 100);
        }
        return makeJsonResponse({
          vault: { name: vaultCfg.name, path: `${vaultCfg.owner}/${vaultCfg.repo}`, storage_mode: 'github' },
          week: null,
          days: [],
          today_tasks: [],
          week_tasks: [],
          notes: [],
          topics: [],
          definitions: [],
          feature_flags: Object.assign({}, DEFAULT_FEATURE_FLAGS),
          top_menu: DEFAULT_WEB_TOP_MENU,
          message: '🔑 Configura tu Personal Access Token (PAT) de GitHub para leer y escribir en este repositorio privado.'
        });
      }

      try {
        const result = await GitHubVaultEngine.handleApiRequest(
          vaultCfg,
          method,
          parsedUrl.pathname,
          parsedUrl.searchParams,
          bodyObj
        );
        return makeJsonResponse(result, method === 'POST' ? 201 : 200);
      } catch (err) {
        console.error('[GitHubAdapter Error]', err);
        return makeJsonResponse({ error: err.message || 'Error en comunicación con GitHub API' }, err.status || 500);
      }
    };
  }

  installGitHubFetchInterceptor();

  // Exportar en el objeto global para acceso desde la UI
  global.BracketsGitHub = {
    utf8ToBase64,
    base64ToUtf8,
    parseFeatureFlagsYaml,
    parseMenuConfigYaml,
    getProjectPageFilename,
    renderProjectPageMarkdown,
    DEFAULT_FEATURE_FLAGS,
    DEFAULT_WEB_TOP_MENU,
    ConfigStore: GitHubConfigStore,
    RestClient: GitHubRestClient,
    MarkdownCodec: BitacoraMarkdownCodec,
    VaultEngine: GitHubVaultEngine
  };
})(window);
