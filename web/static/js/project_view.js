/**
 * Brackets Web Hub — Dedicated Project Page View
 * Renders full project metrics, quick-add, topics, active tasks, backlog, notes, and completed history.
 */

function normalizeProjectStatusValue(status) {
  const s = String(status || 'active').toLowerCase();
  if (s === 'resolved' || s === 'completed' || s === 'done') return 'resolved';
  if (s === 'inactive' || s === 'paused' || s === 'archived') return 'inactive';
  return 'active';
}

function getProjectPageElements() {
  return {
    projectPageView: document.getElementById('projectPageView'),
    sectionsContainer: document.getElementById('sectionsContainer'),
    daysStrip: document.getElementById('daysStrip'),
    weekBanner: document.querySelector('.week-banner')
  };
}

function showProjectPageShell() {
  const dom = getProjectPageElements();
  if (dom.sectionsContainer) dom.sectionsContainer.style.display = 'none';
  if (dom.daysStrip) dom.daysStrip.style.display = 'none';
  if (dom.weekBanner) dom.weekBanner.style.display = 'none';
  if (dom.projectPageView) dom.projectPageView.style.display = 'flex';
}

function closeProjectPage() {
  if (typeof state !== 'undefined') {
    state.activeProjectPageId = null;
  }
  const dom = getProjectPageElements();
  if (dom.projectPageView) {
    dom.projectPageView.style.display = 'none';
    dom.projectPageView.innerHTML = '';
  }
  if (dom.weekBanner) dom.weekBanner.style.display = '';
  if (dom.daysStrip) dom.daysStrip.style.display = '';
  if (dom.sectionsContainer) dom.sectionsContainer.style.display = '';
}

function formatProjectInlineText(text) {
  if (typeof renderRichInlineText === 'function') {
    return renderRichInlineText(text);
  }
  return escapeHtml(text || '');
}

function wireProjectInlineLinks(rootEl) {
  if (!rootEl) return;
  rootEl.querySelectorAll('a.inline-def-link').forEach((linkEl) => {
    linkEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (typeof openExternalUrl === 'function') {
        openExternalUrl(linkEl.href);
      } else {
        window.open(linkEl.href, '_blank', 'noopener,noreferrer');
      }
    });
  });
}

async function refreshProjectPageAndHub(projectId) {
  if (typeof loadHub === 'function') {
    await loadHub();
    if (typeof state !== 'undefined' && state.activeProjectPageId !== projectId) {
      await openProjectPage(projectId, { preserveHistory: true });
    }
    return;
  }
  await openProjectPage(projectId, { preserveHistory: true });
}

function buildCompactNoteDisplayTitle(note) {
  const rawTitle = (note && note.title ? String(note.title) : '').trim();
  if (rawTitle) return rawTitle;
  const bullets = Array.isArray(note && note.content) ? note.content : [];
  if (bullets.length > 0) {
    const first = String(bullets[0] || '').trim();
    return first.length > 80 ? `${first.slice(0, 80)}…` : (first || 'Nota');
  }
  return 'Nota';
}

function renderProjectTaskCard(task, opts = {}) {
  const {
    showCheckbox = false,
    showScheduleToday = false,
    isDone = false,
    projectId = ''
  } = opts;

  const doneFlag = Boolean(isDone || task.is_done || task.status === 'done');
  const cancelledFlag = Boolean(task.is_cancelled || task.status === 'cancelled');

  const card = document.createElement('div');
  card.className = `task-card ${doneFlag ? 'done' : ''} ${cancelledFlag ? 'cancelled' : ''}`.trim();
  card.setAttribute('data-id', task.id || '');

  const checkboxHtml = showCheckbox
    ? `<input type="checkbox" class="task-checkbox" ${doneFlag ? 'checked' : ''}>`
    : '';
  const premojiHtml = task.premoji ? `<span class="task-premoji">${task.premoji}</span>` : '';
  const subtaskBadgeHtml = typeof buildSubtaskCountBadgeHtml === 'function'
    ? buildSubtaskCountBadgeHtml(task.description)
    : '';
  const hasDetails = Boolean(task.description && String(task.description).trim());
  const descIndicatorHtml = hasDetails
    ? `<span class="task-has-desc-indicator" title="Tiene descripción o subtareas">...</span>`
    : '';
  const weekPillHtml = task.week_number
    ? `<span class="proj-task-meta-pill" title="Semana ${escapeHtml(String(task.week_number))}">S${escapeHtml(String(task.week_number))}</span>`
    : '';
  const pomoMinutes = Number(task.time_spent_minutes) || 0;
  const pomoPillHtml = pomoMinutes > 0
    ? `<span class="proj-task-meta-pill" title="Tiempo Pomodoro registrado">🍅 ${pomoMinutes}m</span>`
    : '';
  const scheduleBtnHtml = showScheduleToday
    ? `<button class="btn-item-action btn-move-today btn-proj-backlog-today" type="button" title="Agendar tarea a hoy"><span class="btn-move-today-icon">➔</span><span class="btn-move-today-label">Hoy</span></button>`
    : '';

  card.innerHTML = `
    <div class="task-main-row">
      ${checkboxHtml}
      <div class="task-content">
        ${premojiHtml}
        <span class="task-title">${formatProjectInlineText(task.title || '')}</span>
        ${subtaskBadgeHtml}
        ${weekPillHtml}
        ${pomoPillHtml}
        ${descIndicatorHtml}
      </div>
      ${scheduleBtnHtml}
    </div>
  `;

  wireProjectInlineLinks(card);

  const chk = card.querySelector('.task-checkbox');
  if (chk) {
    chk.addEventListener('change', async (e) => {
      e.stopPropagation();
      const willBeDone = chk.checked;
      if (willBeDone && typeof playTaskDoneSound === 'function') {
        playTaskDoneSound();
      }
      chk.disabled = true;
      try {
        const res = await fetch(`/api/tasks/${encodeURIComponent(task.id)}/toggle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            year: task.year || state.activeYear,
            week: task.week_number || state.activeWeekNumber
          })
        });
        if (!res.ok) {
          chk.checked = !willBeDone;
          if (typeof showToast === 'function') showToast('No se pudo actualizar la tarea', 'error');
          return;
        }
        if (willBeDone && typeof finishPomodoroIfTaskCompleted === 'function') {
          await finishPomodoroIfTaskCompleted(task.id);
        }
        await refreshProjectPageAndHub(projectId);
      } catch (err) {
        chk.checked = !willBeDone;
        console.error('Error toggling project task:', err);
        if (typeof showToast === 'function') showToast('Error al actualizar la tarea', 'error');
      } finally {
        chk.disabled = false;
      }
    });
  }

  const btnToday = card.querySelector('.btn-proj-backlog-today');
  if (btnToday) {
    btnToday.addEventListener('click', async (e) => {
      e.stopPropagation();
      const activeDayNum = (state.hubData && state.hubData.active_day)
        ? state.hubData.active_day.day_number
        : (state.activeDayNumber || null);
      btnToday.disabled = true;
      try {
        const res = await fetch('/api/backlog/schedule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vault: state.currentVault,
            task_id: task.id,
            target: 'day',
            day_number: activeDayNum,
            year: state.activeYear,
            week: state.activeWeekNumber
          })
        });
        if (res.ok) {
          if (typeof showToast === 'function') showToast('Tarea agendada a hoy', 'success');
          if (willBeDone && typeof finishPomodoroIfTaskCompleted === 'function') {
          await finishPomodoroIfTaskCompleted(task.id);
        }
        await refreshProjectPageAndHub(projectId);
        } else {
          if (typeof showToast === 'function') showToast('No se pudo agendar la tarea', 'error');
        }
      } catch (err) {
        console.error('Error scheduling project backlog task:', err);
        if (typeof showToast === 'function') showToast('Error agendando la tarea', 'error');
      } finally {
        btnToday.disabled = false;
      }
    });
  }

  card.addEventListener('click', (e) => {
    if (
      e.target.closest('.task-checkbox') ||
      e.target.closest('.btn-proj-backlog-today') ||
      e.target.closest('.task-project-tag') ||
      e.target.closest('a.inline-def-link')
    ) {
      return;
    }
    if (typeof openTaskViewModal === 'function') {
      openTaskViewModal(task);
    }
  });

  return card;
}

function renderProjectNoteCard(note) {
  const card = document.createElement('div');
  card.className = 'note-card';
  card.setAttribute('data-id', note.id || '');

  const bullets = Array.isArray(note.content) ? note.content : [];
  const displayTitle = buildCompactNoteDisplayTitle(note);
  const descIndicator = bullets.length > 0
    ? `<span class="task-has-desc-indicator" title="Ver contenido de la nota">...</span>`
    : '';

  card.innerHTML = `
    <div class="task-main-row note-compact-row">
      <div class="task-content">
        <span class="note-compact-title">${formatProjectInlineText(displayTitle)}</span>
        ${descIndicator}
      </div>
    </div>
  `;

  wireProjectInlineLinks(card);

  card.addEventListener('click', (e) => {
    if (e.target.closest('.task-project-tag') || e.target.closest('a.inline-def-link')) {
      return;
    }
    if (typeof openNoteViewModal === 'function') {
      openNoteViewModal(note);
    }
  });

  return card;
}

function renderProjectTopicCard(topic) {
  const card = document.createElement('div');
  card.className = 'topic-card proj-topic-card';
  card.setAttribute('data-id', topic.id || '');
  const weekBadge = topic.week_number
    ? `<span class="proj-task-meta-pill">S${escapeHtml(String(topic.week_number))}</span>`
    : '';
  card.innerHTML = `
    <div class="topic-main-info" style="display:flex; align-items:center; gap:8px; width:100%;">
      <span class="topic-title">${formatProjectInlineText(topic.title || '')}</span>
      ${weekBadge}
    </div>
  `;
  wireProjectInlineLinks(card);

  card.addEventListener('click', (e) => {
    if (e.target.closest('.task-project-tag') || e.target.closest('a.inline-def-link')) {
      return;
    }
    if (typeof openTopicViewModal === 'function') {
      openTopicViewModal(topic);
    }
  });

  return card;
}

function renderProjectTaskSectionList(containerEl, tasks, emptyMessage, cardOpts) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  if (!tasks || tasks.length === 0) {
    containerEl.innerHTML = `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`;
    return;
  }
  tasks.forEach((task) => {
    containerEl.appendChild(renderProjectTaskCard(task, cardOpts));
  });
}

async function openProjectPage(projectId, options = {}) {
  const pid = String(projectId || '').trim();
  if (!pid) return;

  const dom = getProjectPageElements();
  if (!dom.projectPageView) return;

  const wasSameProject = typeof state !== 'undefined' && state.activeProjectPageId === pid;
  const prevDetails = dom.projectPageView.querySelector('.proj-completed-details');
  const preserveCompletedOpen = Boolean(options.preserveHistory && wasSameProject && prevDetails && prevDetails.open);

  if (typeof state !== 'undefined') {
    state.activeProjectPageId = pid;
  }
  showProjectPageShell();

  if (!wasSameProject || !options.preserveHistory) {
    dom.projectPageView.innerHTML = `
      <div class="proj-page-topbar">
        <button type="button" id="btnProjBackFallback" class="btn-edit-cancel proj-back-btn">← Volver a la semana</button>
        <div class="proj-page-title-wrap">
          <h2 class="proj-page-title">📁 ${escapeHtml(pid)}</h2>
        </div>
      </div>
      <div class="empty-state">Cargando proyecto...</div>
    `;
    const fallbackBtn = document.getElementById('btnProjBackFallback');
    if (fallbackBtn) fallbackBtn.addEventListener('click', closeProjectPage);
    if (!options.preserveHistory && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  try {
    const vaultVal = (typeof state !== 'undefined' && state.currentVault) ? state.currentVault : '';
    const res = await fetch(`/api/projects/${encodeURIComponent(pid)}?vault=${encodeURIComponent(vaultVal)}`);
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || `No se pudo cargar el proyecto ${pid}`);
    }

    const project = data.project || data;
    const resolvedPid = project.id || pid;
    if (typeof state !== 'undefined') {
      state.activeProjectPageId = resolvedPid;
    }

    const statusNorm = normalizeProjectStatusValue(project.status);
    const stats = data.stats || project.stats || {};
    const topics = Array.isArray(data.topics) ? data.topics : [];
    const activeTasks = Array.isArray(data.active_tasks) ? data.active_tasks : [];
    const backlogTasks = Array.isArray(data.backlog_tasks) ? data.backlog_tasks : [];
    const notes = Array.isArray(data.notes) ? data.notes : [];
    const completedTasks = Array.isArray(data.completed_tasks) ? data.completed_tasks : [];

    const allTasks = [...activeTasks, ...backlogTasks, ...completedTasks];
    const sumPomo = allTasks.reduce((acc, t) => acc + (Number(t.time_spent_minutes) || 0), 0);
    const pomoMinutes = stats.total_pomodoro_minutes ?? stats.pomodoro_minutes ?? stats.time_spent_minutes ?? sumPomo;
    const completionRate = stats.completion_rate ?? project.progress_pct ?? 0;
    const doneCount = stats.done_tasks ?? completedTasks.length;
    const totalCount = stats.total_tasks ?? (doneCount + activeTasks.length + backlogTasks.length);
    const pendingCount = stats.pending_tasks ?? (activeTasks.length + backlogTasks.length);
    const backlogCount = stats.backlog_tasks ?? backlogTasks.length;

    const projTitleText = project.name && project.name !== resolvedPid
      ? `📁 ${escapeHtml(resolvedPid)} — ${escapeHtml(project.name)}`
      : `📁 ${escapeHtml(resolvedPid)}`;
    const mdFilePill = project.md_file
      ? `<span class="proj-md-pill" title="Archivo Markdown del proyecto">📄 ${escapeHtml(project.md_file)}</span>`
      : '';

    dom.projectPageView.innerHTML = `
      <div class="proj-page-topbar">
        <div class="proj-page-nav-row">
          <div class="proj-page-nav-left">
            <button type="button" id="btnProjBackToWeek" class="btn-edit-cancel proj-back-btn">← Volver a la semana</button>
            <button type="button" id="btnProjBackToProjects" class="btn-edit-cancel proj-back-btn" title="Volver al estado global de proyectos">← Proyectos</button>
          </div>
          <div class="proj-page-topbar-controls">
            <button type="button" id="btnProjRename" class="btn-edit-cancel proj-action-btn" title="Renombrar proyecto (ID, nombre y descripción)">✏️ Renombrar</button>
            <select id="projPageStatusSelect" class="edit-select proj-status-select proj-status-pill" title="Estado del proyecto">
              <option value="active" ${statusNorm === 'active' ? 'selected' : ''}>🟢 Activo</option>
              <option value="inactive" ${statusNorm === 'inactive' ? 'selected' : ''}>⏸️ Inactivo</option>
              <option value="resolved" ${statusNorm === 'resolved' ? 'selected' : ''}>✅ Resuelto</option>
            </select>
            <button type="button" id="btnProjSyncMd" class="btn-edit-cancel proj-sync-btn proj-action-btn" title="Sincronizar archivo Markdown del proyecto">🔄 Sincronizar .md</button>
          </div>
        </div>
        <div class="proj-page-title-row">
          <div class="proj-page-title-wrap">
            <h2 class="proj-page-title">${projTitleText}</h2>
            ${project.description ? `<p class="proj-page-desc">${escapeHtml(project.description)}</p>` : ''}
          </div>
          ${mdFilePill}
        </div>
      </div>

      <div class="proj-metrics-wrap">
        <div class="modal-metric-grid proj-metrics-grid">
          <div class="modal-metric-card">
            <div class="modal-metric-val">${completionRate}%</div>
            <div class="modal-metric-lbl">% Completado</div>
          </div>
          <div class="modal-metric-card">
            <div class="modal-metric-val">${doneCount} / ${totalCount}</div>
            <div class="modal-metric-lbl">Hechas / Total</div>
          </div>
          <div class="modal-metric-card">
            <div class="modal-metric-val">${pendingCount}</div>
            <div class="modal-metric-lbl">Pendientes</div>
          </div>
          <div class="modal-metric-card">
            <div class="modal-metric-val">${backlogCount}</div>
            <div class="modal-metric-lbl">Backlog</div>
          </div>
          <div class="modal-metric-card">
            <div class="modal-metric-val">${pomoMinutes}</div>
            <div class="modal-metric-lbl">🍅 Tiempo Pomodoro (min)</div>
          </div>
        </div>
        <div class="progress-bar-track proj-progress-track">
          <div class="progress-bar-fill" style="width:${Math.min(100, Number(completionRate) || 0)}%;"></div>
        </div>
      </div>

      <div class="proj-quick-add-bar">
        <input id="projQuickAddTitle" class="edit-input proj-quick-add-input" type="text" placeholder="Añadir tarea a ${escapeHtml(resolvedPid)}..." autocomplete="off">
        <select id="projQuickAddTarget" class="edit-select proj-quick-add-select" title="Destino de la nueva tarea">
          <option value="backlog" selected>🗂️ Backlog</option>
          <option value="week">⏳ Semana actual</option>
          <option value="today">📅 Hoy</option>
        </select>
        <button id="btnProjQuickAdd" class="btn-edit-save proj-quick-add-btn" type="button">+ Añadir</button>
      </div>

      <section class="proj-section">
        <div class="proj-section-header">
          <h3 class="proj-section-title">🎯 Topics del proyecto <span class="task-count-badge ${topics.length === 0 ? 'empty' : ''}">[${topics.length}]</span></h3>
        </div>
        <div id="projTopicsList" class="topics-container"></div>
      </section>

      <section class="proj-section">
        <div class="proj-section-header">
          <h3 class="proj-section-title">⏳ Tareas en curso (Semanas) <span class="task-count-badge ${activeTasks.length === 0 ? 'empty' : ''}">[${activeTasks.length}]</span></h3>
        </div>
        <div id="projActiveTasksList" class="task-list"></div>
      </section>

      <section class="proj-section">
        <div class="proj-section-header">
          <h3 class="proj-section-title">🗂️ Backlog del proyecto <span class="task-count-badge ${backlogTasks.length === 0 ? 'empty' : ''}">[${backlogTasks.length}]</span></h3>
        </div>
        <div id="projBacklogTasksList" class="task-list"></div>
      </section>

      <section class="proj-section">
        <div class="proj-section-header">
          <h3 class="proj-section-title">📝 Notas del proyecto <span class="task-count-badge ${notes.length === 0 ? 'empty' : ''}">[${notes.length}]</span></h3>
        </div>
        <div id="projNotesList" class="notes-container"></div>
      </section>

      <section class="proj-section">
        <details class="proj-completed-details"${preserveCompletedOpen ? ' open' : ''}>
          <summary class="proj-completed-summary">
            <span>✅ Histórico de tareas completadas</span>
            <span class="task-count-badge ${completedTasks.length === 0 ? 'empty' : 'completed'}">[${completedTasks.length}]</span>
          </summary>
          <div id="projCompletedTasksList" class="task-list proj-completed-list"></div>
        </details>
      </section>
    `;

    // Poblar listas
    const topicsEl = document.getElementById('projTopicsList');
    if (topicsEl) {
      if (topics.length === 0) {
        topicsEl.innerHTML = '<div class="empty-state">No hay topics asociados a este proyecto.</div>';
      } else {
        topics.forEach((topic) => topicsEl.appendChild(renderProjectTopicCard(topic)));
      }
    }

    renderProjectTaskSectionList(
      document.getElementById('projActiveTasksList'),
      activeTasks,
      'No hay tareas activas asignadas a semanas.',
      { showCheckbox: true, showScheduleToday: false, isDone: false, projectId: resolvedPid }
    );

    renderProjectTaskSectionList(
      document.getElementById('projBacklogTasksList'),
      backlogTasks,
      'No hay tareas pendientes en el backlog de este proyecto.',
      { showCheckbox: false, showScheduleToday: true, isDone: false, projectId: resolvedPid }
    );

    const notesEl = document.getElementById('projNotesList');
    if (notesEl) {
      if (notes.length === 0) {
        notesEl.innerHTML = '<div class="empty-state">No hay notas asociadas a este proyecto.</div>';
      } else {
        notes.forEach((note) => notesEl.appendChild(renderProjectNoteCard(note)));
      }
    }

    renderProjectTaskSectionList(
      document.getElementById('projCompletedTasksList'),
      completedTasks,
      'Aún no hay tareas completadas en este proyecto.',
      { showCheckbox: true, showScheduleToday: false, isDone: true, projectId: resolvedPid }
    );

    // Eventos de Top Bar y Quick-Add
    const btnBack = document.getElementById('btnProjBackToWeek');
    if (btnBack) {
      btnBack.addEventListener('click', closeProjectPage);
    }

    const btnBackProjects = document.getElementById('btnProjBackToProjects');
    if (btnBackProjects) {
      btnBackProjects.addEventListener('click', () => {
        closeProjectPage();
        if (typeof openProjectsOverviewModal === 'function') {
          openProjectsOverviewModal();
        }
      });
    }

    const btnRename = document.getElementById('btnProjRename');
    if (btnRename && typeof openProjectRenameModal === 'function') {
      btnRename.addEventListener('click', () => {
        openProjectRenameModal(project, async (res) => {
          if (res && res.project && res.project.id) {
            state.activeProjectPageId = res.project.id;
            await refreshProjectPageAndHub(res.project.id);
          }
        });
      });
    }

    const statusSelect = document.getElementById('projPageStatusSelect');
    if (statusSelect) {
      statusSelect.addEventListener('change', async () => {
        const newStatus = statusSelect.value;
        statusSelect.disabled = true;
        try {
          const patchRes = await fetch(`/api/projects/${encodeURIComponent(resolvedPid)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vault: state.currentVault, status: newStatus })
          });
          if (patchRes.ok) {
            if (typeof showToast === 'function') showToast(`Proyecto ${resolvedPid} → ${newStatus}`, 'success');
            await refreshProjectPageAndHub(resolvedPid);
          } else {
            if (typeof showToast === 'function') showToast('No se pudo actualizar el estado del proyecto', 'error');
          }
        } catch (err) {
          console.error('Error updating project status:', err);
          if (typeof showToast === 'function') showToast('Error actualizando estado del proyecto', 'error');
        } finally {
          statusSelect.disabled = false;
        }
      });
    }

    const btnSyncMd = document.getElementById('btnProjSyncMd');
    if (btnSyncMd) {
      btnSyncMd.addEventListener('click', async () => {
        if (btnSyncMd.disabled) return;
        if (typeof setButtonBusy === 'function') setButtonBusy(btnSyncMd, true);
        else btnSyncMd.disabled = true;
        try {
          const syncRes = await fetch(`/api/projects/${encodeURIComponent(resolvedPid)}/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vault: state.currentVault })
          });
          const syncData = await syncRes.json().catch(() => ({}));
          if (syncRes.ok) {
            if (typeof showToast === 'function') {
              showToast(syncData.message || `Proyecto ${resolvedPid} sincronizado`, 'success');
            }
            await refreshProjectPageAndHub(resolvedPid);
          } else {
            if (typeof showToast === 'function') {
              showToast(syncData.error || 'No se pudo sincronizar el proyecto', 'error');
            }
          }
        } catch (err) {
          console.error('Error syncing project markdown:', err);
          if (typeof showToast === 'function') showToast('Error sincronizando el proyecto', 'error');
        } finally {
          if (typeof setButtonBusy === 'function') setButtonBusy(btnSyncMd, false);
          else btnSyncMd.disabled = false;
        }
      });
    }

    const quickInput = document.getElementById('projQuickAddTitle');
    const quickTarget = document.getElementById('projQuickAddTarget');
    const btnQuickAdd = document.getElementById('btnProjQuickAdd');

    if (quickInput && typeof attachDefinitionAutocomplete === 'function') {
      attachDefinitionAutocomplete(quickInput);
    }

    const submitQuickAdd = async () => {
      if (btnQuickAdd && btnQuickAdd.disabled) return;
      const title = (quickInput ? quickInput.value : '').trim();
      if (!title) {
        if (quickInput) quickInput.focus();
        return;
      }
      const targetVal = quickTarget ? quickTarget.value : 'backlog';
      if (typeof setButtonBusy === 'function') setButtonBusy(btnQuickAdd, true, { inputEl: quickInput });
      else if (btnQuickAdd) btnQuickAdd.disabled = true;
      try {
        let createRes;
        if (targetVal === 'backlog') {
          createRes = await fetch('/api/backlog', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              title,
              project_id: resolvedPid
            })
          });
        } else {
          createRes = await fetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vault: state.currentVault,
              title,
              project_id: resolvedPid,
              target: targetVal === 'week' ? 'week' : 'today',
              year: state.activeYear,
              week: state.activeWeekNumber
            })
          });
        }

        if (createRes.ok) {
          if (quickInput) quickInput.value = '';
          if (typeof showToast === 'function') {
            showToast(targetVal === 'backlog' ? 'Tarea añadida al backlog' : 'Tarea añadida al proyecto', 'success');
          }
          await refreshProjectPageAndHub(resolvedPid);
        } else {
          if (typeof showToast === 'function') showToast('No se pudo crear la tarea', 'error');
        }
      } catch (err) {
        console.error('Error adding task from project page:', err);
        if (typeof showToast === 'function') showToast('Error al crear la tarea', 'error');
      } finally {
        if (typeof setButtonBusy === 'function') setButtonBusy(btnQuickAdd, false, { inputEl: quickInput });
        else if (btnQuickAdd) btnQuickAdd.disabled = false;
      }
    };

    if (btnQuickAdd) {
      btnQuickAdd.addEventListener('click', submitQuickAdd);
    }
    if (quickInput) {
      quickInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          submitQuickAdd();
        }
      });
    }
  } catch (err) {
    console.error('Error cargando página de proyecto:', err);
    dom.projectPageView.innerHTML = `
      <div class="proj-page-topbar">
        <button type="button" id="btnProjBackError" class="btn-edit-cancel proj-back-btn">← Volver a la semana</button>
        <div class="proj-page-title-wrap">
          <h2 class="proj-page-title">📁 ${escapeHtml(pid)}</h2>
        </div>
      </div>
      <div class="empty-state">No se pudo cargar el proyecto: ${escapeHtml(err.message || 'Error desconocido')}</div>
    `;
    const btnErrBack = document.getElementById('btnProjBackError');
    if (btnErrBack) btnErrBack.addEventListener('click', closeProjectPage);
    if (typeof showToast === 'function') showToast('Error cargando la página del proyecto', 'error');
  }
}

// Delegated click handler para etiquetas de proyecto en toda la aplicación
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const tagEl = e.target.closest('.task-project-tag');
    if (!tagEl) return;
    const projectId = (tagEl.dataset.projectId || tagEl.textContent || '').trim();
    if (!projectId || projectId.toUpperCase() === 'POR_ASIGNAR') return;

    e.preventDefault();
    e.stopPropagation();
    if (typeof closeModal === 'function') {
      closeModal();
    }
    openProjectPage(projectId);
  });
}
