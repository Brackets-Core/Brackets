#!/usr/bin/env python3
"""
Renderizador de Páginas de Proyecto: Traduce entidades relacionales (YAML) a páginas Markdown por proyecto.
"""

from __future__ import annotations

import os
import re
import tempfile
import time
from typing import List, Optional

import yaml

from generators.bitacora_renderer import BitacoraRenderer
from managers.entity_manager import EntityManager
from models.entities import Task


DEFAULT_PROJECT_PAGE_PATTERN = "[📋PROJECTS][{project_id}]Main.md"
_DEFAULT_DOC_PLACEHOLDER = "<!-- Documentación libre del proyecto (preservada al sincronizar) -->"


class ProjectPageRenderer:
    """Renderiza la página Markdown consolidada de un proyecto a partir de EntityManager."""

    @staticmethod
    def get_project_page_path(vault_root: str, project_id: str) -> str:
        """Resuelve la ruta al archivo Markdown principal de un proyecto."""
        pid = EntityManager.normalize_project_id(project_id) or str(project_id or "").strip().upper()
        pattern = DEFAULT_PROJECT_PAGE_PATTERN

        config_path = os.path.join(vault_root, "data", "config.yaml")
        if os.path.exists(config_path):
            try:
                with open(config_path, "r", encoding="utf-8") as f:
                    cfg = yaml.safe_load(f) or {}
                paths_cfg = cfg.get("paths") or {}
                if isinstance(paths_cfg, dict) and paths_cfg.get("project_page_pattern"):
                    pattern = str(paths_cfg["project_page_pattern"])
            except Exception:
                pass

        filename = pattern.format(project_id=pid)
        return os.path.join(vault_root, filename)

    @staticmethod
    def _format_project_task_line(
        task: Task,
        project_id: str,
        include_completed_at: bool = False,
    ) -> str:
        """Formatea una tarea reutilizando BitacoraRenderer._format_task_line sin el tag #[PID]."""
        raw_block = BitacoraRenderer._format_task_line(task)
        block_lines = raw_block.splitlines()
        if not block_lines:
            return raw_block

        first_line = block_lines[0]
        if project_id:
            first_line = re.sub(rf'\s*#\[{re.escape(project_id)}\]', '', first_line)

        if include_completed_at and task.completed_at and f"({task.completed_at})" not in task.title:
            first_line = f"{first_line} ({task.completed_at})"

        block_lines[0] = first_line
        return "\n".join(block_lines)

    @staticmethod
    def _extract_documentation_section(existing_content: Optional[str]) -> Optional[str]:
        """Extrae literalmente el cuerpo bajo `## 📖 Documentación` para preservarlo al sincronizar."""
        if not existing_content:
            return None

        lines = existing_content.splitlines()
        for idx, line in enumerate(lines):
            stripped = line.strip()
            if stripped.startswith("## ") and (
                "Documentación" in stripped
                or "Documentacion" in stripped
                or "📖" in stripped
            ):
                body = "\n".join(lines[idx + 1:])
                return body.lstrip("\r\n").rstrip()
        return None

    @staticmethod
    def render_project_markdown(
        project_id: str,
        manager: EntityManager,
        existing_content: Optional[str] = None,
    ) -> str:
        """Genera el contenido Markdown completo de la página de un proyecto."""
        pid = EntityManager.normalize_project_id(project_id) or str(project_id or "").strip().upper()
        project = manager.projects.get(pid)

        proj_name = project.name if project else pid.replace("_", " ").title()
        proj_status = manager.normalize_project_status(project.status if project else "active")
        proj_desc = project.description if project else None

        stats = manager.get_project_stats(pid)
        if hasattr(manager, "get_all_assigned_task_ids"):
            assigned_ids = manager.get_all_assigned_task_ids()
        else:
            assigned_ids = manager.get_scheduled_task_ids()

        proj_tasks = [
            t for t in manager.tasks.values()
            if manager.normalize_project_id(t.project_id) == pid
        ]
        active_tasks = sorted(
            [t for t in proj_tasks if t.is_pending and t.id in assigned_ids],
            key=lambda t: t.id,
        )
        backlog_tasks = sorted(
            [t for t in proj_tasks if t.is_pending and t.id not in assigned_ids],
            key=lambda t: t.id,
        )
        completed_tasks = sorted(
            [t for t in proj_tasks if t.is_done or t.is_cancelled],
            key=lambda t: (t.completed_at or "", t.id),
            reverse=True,
        )
        total_pomodoro_minutes = sum(getattr(t, "time_spent_minutes", 0) or 0 for t in proj_tasks)

        topics = [
            tp for tp in manager.list_topics()
            if manager.normalize_project_id(tp.project_id) == pid
        ]
        notes = sorted(
            [n for n in manager.notes.values() if manager.normalize_project_id(n.project_id) == pid],
            key=lambda n: n.id,
        )

        lines: List[str] = [
            f"# 📁 {pid} — {proj_name}",
            f"> Estado: {proj_status}",
        ]
        if proj_desc:
            lines.append(f"> Descripción: {proj_desc}")
        lines.append(
            f"> Progreso: {stats['completion_rate']}% ({stats['done_tasks']}/{stats['total_tasks']}) "
            f"| Backlog: {len(backlog_tasks)} | 🍅 {total_pomodoro_minutes} min"
        )
        lines.append("")

        # Topics
        lines.append("## 🎯 Topics")
        if topics:
            for tp in topics:
                lines.append(f"- {tp.title}")
        else:
            lines.append("- ")
        lines.append("")

        # Tareas en Curso
        lines.append("## ⏳ Tareas en Curso")
        if active_tasks:
            for task in active_tasks:
                lines.append(ProjectPageRenderer._format_project_task_line(task, pid))
        else:
            lines.append("- ")
        lines.append("")

        # Backlog
        lines.append("## 🗂️ Backlog")
        if backlog_tasks:
            for task in backlog_tasks:
                lines.append(ProjectPageRenderer._format_project_task_line(task, pid))
        else:
            lines.append("- ")
        lines.append("")

        # Notas
        lines.append("## 📝 Notas")
        note_lines: List[str] = []
        for note in notes:
            if note.title:
                note_lines.append(f"- ### {note.title}")
                for bullet in note.content:
                    note_lines.append(f"  - {bullet}")
            else:
                for bullet in note.content:
                    note_lines.append(f"- {bullet}")
        if note_lines:
            lines.extend(note_lines)
        else:
            lines.append("- ")
        lines.append("")

        # Histórico Completadas
        lines.append("## ✅ Histórico Completadas")
        if completed_tasks:
            for task in completed_tasks:
                lines.append(
                    ProjectPageRenderer._format_project_task_line(
                        task, pid, include_completed_at=True
                    )
                )
        else:
            lines.append("- ")
        lines.append("")

        # Documentación libre preservada
        doc_body = ProjectPageRenderer._extract_documentation_section(existing_content)
        lines.append("## 📖 Documentación")
        if doc_body is not None and doc_body.strip():
            lines.append(doc_body)
        else:
            lines.append(_DEFAULT_DOC_PLACEHOLDER)

        return "\n".join(lines).strip() + "\n"

    @staticmethod
    def _atomic_write_text(file_path: str, content: str, temp_dir: Optional[str] = None) -> None:
        """Escribe texto UTF-8 de forma atómica usando archivo temporal + os.replace."""
        parent_dir = os.path.dirname(os.path.abspath(file_path))
        os.makedirs(parent_dir, exist_ok=True)
        tmp_dir = temp_dir if (temp_dir and os.path.abspath(temp_dir) == parent_dir) else parent_dir

        tmp_path: Optional[str] = None
        try:
            with tempfile.NamedTemporaryFile(
                dir=tmp_dir,
                mode="w",
                encoding="utf-8",
                delete=False,
                suffix=".tmp",
            ) as tmp_file:
                tmp_path = tmp_file.name
                tmp_file.write(content)
                tmp_file.flush()
                os.fsync(tmp_file.fileno())

            for attempt in range(5):
                try:
                    os.replace(tmp_path, file_path)
                    tmp_path = None
                    break
                except PermissionError:
                    if attempt == 4:
                        raise
                    time.sleep(0.01 * (attempt + 1))
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    @staticmethod
    def render_and_save_project(vault_root: str, project_id: str, manager: EntityManager) -> str:
        """Renderiza y guarda atómicamente la página Markdown del proyecto preservando su documentación."""
        md_path = ProjectPageRenderer.get_project_page_path(vault_root, project_id)
        existing_content: Optional[str] = None
        if os.path.exists(md_path):
            with open(md_path, "r", encoding="utf-8") as f:
                existing_content = f.read()

        rendered = ProjectPageRenderer.render_project_markdown(
            project_id,
            manager,
            existing_content=existing_content,
        )
        ProjectPageRenderer._atomic_write_text(md_path, rendered, temp_dir=vault_root)
        return md_path
