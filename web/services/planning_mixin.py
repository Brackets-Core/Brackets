#!/usr/bin/env python3
"""Mixin de planificación (recurrentes, proyectos, backlog e ideas) para BracketsWebService."""

from __future__ import annotations

import os
import re
from datetime import datetime
from typing import Any, Dict, List, Optional

from generators.bitacora_renderer import BitacoraRenderer
from managers.entity_manager import EntityManager
from models.task_types import TaskTypeRegistry
from utils.bitacora_parser import BitacoraMarkdownParser


class PlanningServiceMixin:
    """Operaciones de tareas recurrentes, proyectos, backlog e ideas."""

    # -------------------------------------------------------------------------
    # Tareas Recurrentes
    # -------------------------------------------------------------------------
    def list_recurring(self, vault_identifier: Optional[str] = None) -> Dict[str, Any]:
        """Lista todas las tareas y reuniones recurrentes del vault."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        items = []
        for r in mgr.list_recurring_tasks(active_only=False):
            items.append({
                "id": r.id,
                "title": r.title,
                "task_type": r.task_type,
                "premoji": TaskTypeRegistry.get_premoji(r.task_type),
                "recurrence_type": r.recurrence_type,
                "days_of_week": r.days_of_week,
                "interval_weeks": r.interval_weeks,
                "base_week": r.base_week,
                "day_of_week": r.day_of_week,
                "project_id": r.project_id,
                "active": r.active,
                "description": r.description
            })
        return {"recurring_tasks": items}

    def create_recurring(
        self,
        vault_identifier: Optional[str] = None,
        title: str = "",
        recurrence_type: str = "weekly_days",
        days_of_week: Optional[List[int]] = None,
        interval_weeks: int = 1,
        day_of_week: int = 4,
        project_id: Optional[str] = None,
        task_type: Optional[str] = None,
        description: Optional[str] = None,
        year: Optional[int] = None,
        week_number: Optional[int] = None
    ) -> Dict[str, Any]:
        """Crea una nueva tarea o reunión recurrente y la inyecta en la semana actual."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)

        clean_title = title.strip()
        if not clean_title:
            raise ValueError("El título de la tarea recurrente es obligatorio.")

        detected_type, clean_title = TaskTypeRegistry.detect_task_type_and_clean_title(clean_title)
        proj_tag, clean_title = BitacoraMarkdownParser.parse_project_tag(clean_title)
        final_proj = project_id or proj_tag
        if final_proj:
            mgr.ensure_project(final_proj)

        final_task_type = task_type if (task_type and task_type != "task") else (detected_type or "task")
        now = datetime.now()
        _, current_iso_week, _ = now.isocalendar()

        rec = mgr.create_recurring_task(
            title=clean_title,
            recurrence_type=recurrence_type or "weekly_days",
            days_of_week=[int(d) for d in (days_of_week or [])],
            interval_weeks=int(interval_weeks or 1),
            base_week=week_number or current_iso_week,
            day_of_week=int(day_of_week if day_of_week is not None else 4),
            project_id=final_proj,
            task_type=final_task_type,
            description=description
        )

        week = self._get_or_create_week(vault_path, mgr, year=year, week_number=week_number)
        injected = mgr.apply_recurring_tasks(week)
        mgr.save_week(week)
        self._render_and_save_week_md(vault_path, week, mgr)

        return {
            "success": True,
            "injected": injected,
            "recurring_task": {
                "id": rec.id,
                "title": rec.title,
                "task_type": rec.task_type,
                "premoji": TaskTypeRegistry.get_premoji(rec.task_type),
                "recurrence_type": rec.recurrence_type,
                "days_of_week": rec.days_of_week,
                "interval_weeks": rec.interval_weeks,
                "day_of_week": rec.day_of_week,
                "project_id": rec.project_id,
                "active": rec.active
            }
        }

    def toggle_recurring(self, vault_identifier: Optional[str] = None, recurring_id: str = "") -> Dict[str, Any]:
        """Pausa o reactiva una tarea recurrente."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        rec = mgr.toggle_recurring_task(recurring_id)
        if not rec:
            raise ValueError(f"Tarea recurrente {recurring_id} no encontrada.")
        return {"success": True, "id": rec.id, "active": rec.active}

    def update_recurring(
        self,
        vault_identifier: Optional[str] = None,
        recurring_id: str = "",
        title: Optional[str] = None,
        description: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Actualiza título y/o descripción/subtareas fijas de una definición recurrente."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        rec = mgr.update_recurring_task(recurring_id, title=title, description=description)
        if not rec:
            raise ValueError(f"Tarea recurrente {recurring_id} no encontrada.")
        return {
            "success": True,
            "recurring_task": {
                "id": rec.id,
                "title": rec.title,
                "description": rec.description,
                "active": rec.active,
            },
        }

    def delete_recurring(self, vault_identifier: Optional[str] = None, recurring_id: str = "") -> Dict[str, Any]:
        """Elimina una definición de tarea recurrente."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        deleted = mgr.delete_recurring_task(recurring_id)
        if not deleted:
            raise ValueError(f"Tarea recurrente {recurring_id} no encontrada.")
        return {"success": True, "deleted": recurring_id}

    def apply_recurring_to_week(
        self,
        vault_identifier: Optional[str] = None,
        year: Optional[int] = None,
        week_number: Optional[int] = None
    ) -> Dict[str, Any]:
        """Inyecta todas las tareas recurrentes activas que correspondan a la semana."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        week = self._get_or_create_week(vault_path, mgr, year=year, week_number=week_number)
        self._sync_week_from_markdown_if_exists(vault_path, week, mgr)

        injected = mgr.apply_recurring_tasks(week)
        mgr.save_week(week)
        self._render_and_save_week_md(vault_path, week, mgr)
        return {"success": True, "injected": injected}

    # -------------------------------------------------------------------------
    # Proyectos, Backlog e Ideas
    # -------------------------------------------------------------------------
    def get_projects_overview(self, vault_identifier: Optional[str] = None) -> Dict[str, Any]:
        """Obtiene las métricas consolidadas de todos los proyectos del vault."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        raw_metrics = mgr.get_all_projects_metrics()

        order = {"active": 0, "inactive": 1, "resolved": 2}
        projects_serialized = []
        for pid, pdata in raw_metrics.get("projects", {}).items():
            if not EntityManager.normalize_project_id(pid):
                continue
            proj_obj = pdata["project"]
            norm_status = mgr.normalize_project_status(proj_obj.status)
            stats = pdata["stats"]
            projects_serialized.append({
                "id": proj_obj.id,
                "name": proj_obj.name,
                "description": proj_obj.description,
                "status": norm_status,
                "stats": stats
            })
        projects_serialized.sort(key=lambda p: order.get(p["status"], 9))

        return {
            "total_projects": raw_metrics.get("total_projects", 0),
            "total_tasks": raw_metrics.get("total_tasks", 0),
            "total_done": raw_metrics.get("total_done", 0),
            "total_pending": raw_metrics.get("total_pending", 0),
            "total_cancelled": raw_metrics.get("total_cancelled", 0),
            "total_backlog": raw_metrics.get("total_backlog", 0),
            "unassigned_backlog": raw_metrics.get("unassigned_backlog", 0),
            "global_completion_rate": raw_metrics.get("global_completion_rate", 0.0),
            "projects": projects_serialized
        }

    def create_project(
        self,
        vault_identifier: Optional[str] = None,
        project_id: str = "",
        name: Optional[str] = None,
        description: Optional[str] = None
    ) -> Dict[str, Any]:
        """Crea o actualiza un proyecto en el vault."""
        if not project_id or not project_id.strip():
            raise ValueError("El código del proyecto es obligatorio.")
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        proj = mgr.ensure_project(project_id=project_id, name=name, description=description)
        if name and proj.name != name.strip():
            proj.name = name.strip()
        if description is not None:
            proj.description = description.strip() if description.strip() else None
        mgr.save_projects()
        return {
            "success": True,
            "project": {
                "id": proj.id,
                "name": proj.name,
                "description": proj.description,
                "status": mgr.normalize_project_status(proj.status)
            }
        }

    def update_project(
        self,
        vault_identifier: Optional[str] = None,
        project_id: str = "",
        status: Optional[str] = None,
        name: Optional[str] = None,
        description: Optional[str] = None,
        new_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Actualiza estado, nombre, descripción o renombra en cascada el ID de un proyecto existente."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        rename_res = mgr.rename_project(
            old_project_id=project_id,
            new_project_id=new_id,
            new_name=name,
            new_description=description,
        )
        proj = rename_res["project"]
        old_pid = rename_res["old_id"]
        target_pid = rename_res["new_id"]
        id_changed = rename_res["id_changed"]

        if status is not None:
            proj.status = mgr.normalize_project_status(status)
            mgr.save_projects()

        weeks_updated = 0
        if id_changed:
            if os.path.isdir(mgr.weeks_dir):
                for fname in sorted(os.listdir(mgr.weeks_dir)):
                    m_wk = re.match(r"^(\d{4})-W(\d{1,2})\.yaml$", fname)
                    if m_wk:
                        mgr.load_week(int(m_wk.group(1)), int(m_wk.group(2)))

            for week in mgr.weeks.values():
                week_tids = list(week.week_task_ids) + [tid for d in week.days for tid in d.task_ids]
                has_proj_item = (
                    any(mgr.tasks.get(tid) and mgr.tasks[tid].project_id == target_pid for tid in week_tids)
                    or any(mgr.topics.get(tpid) and mgr.topics[tpid].project_id == target_pid for tpid in week.topic_ids)
                    or any(mgr.notes.get(nid) and mgr.notes[nid].project_id == target_pid for nid in week.note_ids)
                )
                if has_proj_item:
                    self._render_and_save_week_md(vault_path, week, mgr)
                    weeks_updated += 1

            backlog_path = os.path.join(vault_path, "[📋PROJECTS]✅BackLog.md")
            if os.path.exists(backlog_path):
                BitacoraRenderer.render_and_save_backlog(
                    mgr, backlog_path, scheduled_task_ids=mgr.get_scheduled_task_ids()
                )

        from generators.project_page_renderer import ProjectPageRenderer

        old_page = ProjectPageRenderer.get_project_page_path(vault_path, old_pid)
        new_page = ProjectPageRenderer.get_project_page_path(vault_path, target_pid)
        if id_changed and os.path.exists(old_page) and old_page != new_page:
            os.makedirs(os.path.dirname(new_page), exist_ok=True)
            os.replace(old_page, new_page)
            ProjectPageRenderer.render_and_save_project(vault_path, target_pid, mgr)
        elif os.path.exists(new_page):
            ProjectPageRenderer.render_and_save_project(vault_path, target_pid, mgr)

        return {
            "success": True,
            "old_id": old_pid,
            "id_changed": id_changed,
            "updated_counts": {**rename_res["updated_counts"], "weeks": weeks_updated},
            "project": {
                "id": proj.id,
                "name": proj.name,
                "description": proj.description,
                "status": proj.status,
            },
        }

    def get_backlog(
        self,
        vault_identifier: Optional[str] = None,
        project_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """Devuelve las tareas pendientes en el Backlog (no asignadas a ninguna semana/día)."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        scheduled = mgr.get_scheduled_task_ids()
        all_pending = mgr.list_backlog_tasks(project_id=project_id, pending_only=True)
        unscheduled = [self._serialize_task(t) for t in all_pending if t.id not in scheduled]
        return {
            "backlog_tasks": unscheduled,
            "count": len(unscheduled)
        }

    def create_backlog_task(
        self,
        vault_identifier: Optional[str] = None,
        title: str = "",
        project_id: Optional[str] = None,
        description: Optional[str] = None
    ) -> Dict[str, Any]:
        """Crea una tarea directamente en el Backlog (sin semana ni día asignado)."""
        clean_title = title.strip()
        if not clean_title:
            raise ValueError("El título de la tarea de backlog es obligatorio.")

        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)

        task_type, clean_title = TaskTypeRegistry.detect_task_type_and_clean_title(clean_title)
        proj_tag, clean_title = BitacoraMarkdownParser.parse_project_tag(clean_title)
        final_proj = project_id or proj_tag or "GENERAL"
        mgr.ensure_project(final_proj)

        task = mgr.create_task(
            title=clean_title,
            status="pending",
            project_id=final_proj,
            task_type=task_type or "task",
            description=description
        )

        backlog_path = os.path.join(vault_path, "[📋PROJECTS]✅BackLog.md")
        BitacoraRenderer.render_and_save_backlog(mgr, backlog_path, scheduled_task_ids=mgr.get_scheduled_task_ids())

        return {"success": True, "task": self._serialize_task(task)}

    def schedule_task_to_day(
        self,
        vault_identifier: Optional[str] = None,
        task_id: str = "",
        day_number: Optional[int] = None,
        target: str = "day",  # "day" | "week"
        year: Optional[int] = None,
        week_number: Optional[int] = None
    ) -> Dict[str, Any]:
        """Agenda una tarea del Backlog o de Tareas de la Semana a un día concreto (o a la semana)."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        week = self._get_or_create_week(vault_path, mgr, year=year, week_number=week_number)
        self._sync_week_from_markdown_if_exists(vault_path, week, mgr)

        if task_id not in mgr.tasks:
            raise ValueError(f"Tarea {task_id} no encontrada.")

        if target == "week":
            mgr.add_week_task(week, task_id)
        else:
            now = datetime.now()
            target_day_num = int(day_number) if day_number is not None else now.day
            if not any(d.day_number == target_day_num for d in week.days) and week.days:
                target_day_num = week.days[0].day_number

            if task_id in week.week_task_ids:
                mgr.schedule_week_task_to_day(week, task_id, target_day_num)
            else:
                mgr.assign_task_to_day(task_id, week.year, week.week_number, target_day_num)

            for d in week.days:
                if d.day_number == target_day_num:
                    mgr.sort_day_tasks_pending_first(d)
                    break

        mgr.save_week(week)
        self._render_and_save_week_md(vault_path, week, mgr)

        backlog_path = os.path.join(vault_path, "[📋PROJECTS]✅BackLog.md")
        BitacoraRenderer.render_and_save_backlog(mgr, backlog_path, scheduled_task_ids=mgr.get_scheduled_task_ids())

        return {"success": True, "task": self._serialize_task(mgr.tasks[task_id])}

    def list_ideas(
        self,
        vault_identifier: Optional[str] = None,
        project_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """Lista las ideas registradas en el vault."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        ideas = mgr.list_ideas(project_id=project_id)
        return {
            "ideas": [
                {
                    "id": i.id,
                    "title": i.title,
                    "content": i.content,
                    "status": i.status,
                    "project_id": i.project_id,
                    "created_at": i.created_at
                }
                for i in ideas
            ]
        }

    def create_idea(
        self,
        vault_identifier: Optional[str] = None,
        title: str = "",
        content: Any = None,
        project_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """Crea una nueva Idea y actualiza [🧩GENERAL]🧠Ideas.md."""
        clean_title = title.strip()
        if not clean_title:
            raise ValueError("El título de la idea es obligatorio.")

        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)

        proj_tag, clean_title = BitacoraMarkdownParser.parse_project_tag(clean_title)
        final_proj = project_id or proj_tag or "GENERAL"
        mgr.ensure_project(final_proj)

        if isinstance(content, str):
            bullets = [line.strip().lstrip("-*•").strip() for line in content.splitlines() if line.strip()]
        elif isinstance(content, list):
            bullets = [str(line).strip().lstrip("-*•").strip() for line in content if str(line).strip()]
        else:
            bullets = []

        idea = mgr.create_idea(title=clean_title, content=bullets, project_id=final_proj)
        ideas_path = os.path.join(vault_path, "[🧩GENERAL]🧠Ideas.md")
        BitacoraRenderer.render_and_save_ideas(mgr, ideas_path)

        return {
            "success": True,
            "idea": {
                "id": idea.id,
                "title": idea.title,
                "content": idea.content,
                "status": idea.status,
                "project_id": idea.project_id
            }
        }

    def update_idea_status(
        self,
        vault_identifier: Optional[str] = None,
        idea_id: str = "",
        status: str = "evaluating"
    ) -> Dict[str, Any]:
        """Cambia el estado de una idea ('evaluating', 'accepted', 'discarded') y sincroniza el Markdown."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        idea = mgr.update_idea_status(idea_id, status)
        if not idea:
            raise ValueError(f"Idea {idea_id} no encontrada.")

        ideas_path = os.path.join(vault_path, "[🧩GENERAL]🧠Ideas.md")
        BitacoraRenderer.render_and_save_ideas(mgr, ideas_path)
        return {
            "success": True,
            "idea": {
                "id": idea.id,
                "title": idea.title,
                "status": idea.status,
                "project_id": idea.project_id
            }
        }

    def _resolve_project(
        self,
        vault_identifier: Optional[str],
        project_id: str,
    ) -> tuple[str, EntityManager, str]:
        """Resuelve vault, EntityManager y valida un project_id normalizado."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        pid = mgr.normalize_project_id(project_id)
        if not pid or pid not in mgr.projects:
            raise ValueError(f"Proyecto {project_id} no encontrado.")
        return vault_path, mgr, pid

    @staticmethod
    def _collect_project_definitions(
        mgr: EntityManager,
        proj: Any,
        topics: List[Any],
        tasks: List[Any],
        notes: List[Any],
        ideas: List[Any],
    ) -> List[Dict[str, Any]]:
        """Recopila las definiciones referenciadas en títulos, descripciones, notas e ideas del proyecto."""
        corpus: List[str] = []
        if proj.name:
            corpus.append(proj.name)
        if proj.description:
            corpus.append(proj.description)
        for top in topics:
            if top.title:
                corpus.append(top.title)
        for task in tasks:
            if task.title:
                corpus.append(task.title)
            if task.description:
                corpus.append(task.description)
        for note in notes:
            if note.title:
                corpus.append(note.title)
            corpus.extend(line for line in note.content if line)
        for idea in ideas:
            if idea.title:
                corpus.append(idea.title)
            corpus.extend(line for line in idea.content if line)

        full_text = " ".join(corpus)
        matched: List[Dict[str, Any]] = []
        for d in mgr.definitions.values():
            clean_key = d.id.replace("[", "").replace("]", "").replace("🎫", "").strip()
            if d.id in full_text or (clean_key and clean_key in full_text):
                matched.append({
                    "id": d.id,
                    "url": d.url,
                    "title": d.title,
                    "type": d.type,
                })
        return matched

    def get_project_detail(
        self,
        vault_identifier: Optional[str] = None,
        project_id: str = "",
    ) -> Dict[str, Any]:
        """Obtiene el detalle completo de un proyecto tras sincronizar su página Markdown."""
        from generators.project_page_renderer import ProjectPageRenderer
        from managers.project_page_sync_service import ProjectPageSyncService

        vault_path, mgr, pid = self._resolve_project(vault_identifier, project_id)
        sync_res = ProjectPageSyncService(mgr, vault_path).sync_project_from_markdown(pid)
        proj = mgr.projects[pid]

        stats = mgr.get_project_stats(pid)
        assigned_ids = getattr(mgr, "get_all_assigned_task_ids", mgr.get_scheduled_task_ids)()

        proj_tasks = [t for t in mgr.tasks.values() if mgr.normalize_project_id(t.project_id) == pid]
        active_tasks = [self._serialize_task(t) for t in proj_tasks if t.is_pending and t.id in assigned_ids]
        backlog_tasks = [self._serialize_task(t) for t in proj_tasks if t.is_pending and t.id not in assigned_ids]
        completed_tasks = [
            self._serialize_task(t)
            for t in sorted(
                (t for t in proj_tasks if t.is_done or t.is_cancelled),
                key=lambda x: x.completed_at or "",
                reverse=True,
            )
        ]
        stats["total_pomodoro_minutes"] = sum(getattr(t, "time_spent_minutes", 0) or 0 for t in proj_tasks)

        proj_topics = sorted(
            (top for top in mgr.topics.values() if mgr.normalize_project_id(top.project_id) == pid),
            key=lambda x: x.id,
        )
        proj_notes = sorted(
            (n for n in mgr.notes.values() if mgr.normalize_project_id(n.project_id) == pid),
            key=lambda x: (x.created_at or "", x.id),
            reverse=True,
        )
        proj_ideas = sorted(
            (i for i in mgr.ideas.values() if mgr.normalize_project_id(i.project_id) == pid),
            key=lambda x: x.id,
        )

        definitions = self._collect_project_definitions(
            mgr, proj, proj_topics, proj_tasks, proj_notes, proj_ideas
        )
        md_file = sync_res.get("file") or os.path.basename(
            ProjectPageRenderer.get_project_page_path(vault_path, pid)
        )

        return {
            "project": {
                "id": proj.id,
                "name": proj.name,
                "description": proj.description,
                "status": mgr.normalize_project_status(proj.status),
                "md_file": md_file,
            },
            "stats": stats,
            "topics": [
                {
                    "id": top.id,
                    "title": top.title,
                    "project_id": top.project_id,
                    "status": top.status,
                    "created_at": top.created_at,
                    "tasks": [
                        self._serialize_task(t)
                        for t in sorted(
                            (t for t in mgr.tasks.values() if t.topic_id == top.id),
                            key=lambda x: (0 if x.is_pending else (1 if x.is_done else 2), x.id),
                        )
                    ],
                    "notes": [
                        {
                            "id": n.id,
                            "title": n.title or "Sin título",
                            "project_id": n.project_id,
                            "topic_id": n.topic_id,
                            "content": n.content,
                        }
                        for n in sorted(
                            (n for n in mgr.notes.values() if n.topic_id == top.id),
                            key=lambda x: x.id,
                        )
                    ],
                }
                for top in proj_topics
            ],
            "active_tasks": active_tasks,
            "backlog_tasks": backlog_tasks,
            "completed_tasks": completed_tasks,
            "notes": [
                {
                    "id": n.id,
                    "title": n.title,
                    "content": n.content,
                    "project_id": n.project_id,
                    "created_at": n.created_at,
                }
                for n in proj_notes
            ],
            "ideas": [
                {
                    "id": i.id,
                    "title": i.title,
                    "status": i.status,
                    "project_id": i.project_id,
                }
                for i in proj_ideas
            ],
            "definitions": definitions,
        }

    def sync_project_page(
        self,
        vault_identifier: Optional[str] = None,
        project_id: str = "",
    ) -> Dict[str, Any]:
        """Sincroniza y renderiza la página Markdown de un proyecto concreto."""
        from managers.project_page_sync_service import ProjectPageSyncService

        vault_path, mgr, pid = self._resolve_project(vault_identifier, project_id)
        res = ProjectPageSyncService(mgr, vault_path).sync_project_from_markdown(pid)
        return {"success": True, **res}

    def sync_all_project_pages(
        self,
        vault_identifier: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Sincroniza y renderiza las páginas Markdown de todos los proyectos del vault."""
        from managers.project_page_sync_service import ProjectPageSyncService

        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        res = ProjectPageSyncService(mgr, vault_path).sync_and_render_all_projects()
        return {"success": True, **res}

    def get_project_delete_preview(
        self,
        vault_identifier: Optional[str] = None,
        project_id: str = "",
    ) -> Dict[str, Any]:
        """Devuelve el impacto de eliminar un proyecto (entidades a reasignar a POR_ASIGNAR y .md)."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        return mgr.analyze_project_deletion(project_id, vault_root=vault_path)

    def delete_project(
        self,
        vault_identifier: Optional[str] = None,
        project_id: str = "",
    ) -> Dict[str, Any]:
        """Elimina un proyecto y su .md reasignando sus entidades a POR_ASIGNAR."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        return mgr.delete_project(project_id, vault_root=vault_path)
