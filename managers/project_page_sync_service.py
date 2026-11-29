#!/usr/bin/env python3
"""
Servicio de Sincronización Bidireccional para Páginas de Proyecto:
Markdown ([📋PROJECTS][PROJ]Main.md) <-> YAML Database + Bitácoras Semanales.
"""

from __future__ import annotations

import os
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Set, Tuple

from generators.bitacora_renderer import BitacoraRenderer
from generators.project_page_renderer import ProjectPageRenderer
from managers.entity_manager import EntityManager
from models.entities import Task, WeekSchedule
from models.task_types import TaskTypeRegistry
from utils.bitacora_parser import BitacoraMarkdownParser
from utils.file_finder import FileFinder
from utils.legacy_utils import generate_filename


class ProjectPageSyncService:
    """Sincroniza cambios manuales en páginas de proyecto Markdown con YAML y semanas afectadas."""

    def __init__(self, manager: EntityManager, vault_root: str):
        self.manager = manager
        self.vault_root = os.path.abspath(vault_root)

    @staticmethod
    def _normalize_outer_strikethrough(line: str) -> str:
        """Normaliza líneas con tachado exterior tipo `~~- [ ] Tarea~~`."""
        stripped_line = line.strip()
        if stripped_line.startswith("~~-") and stripped_line.endswith("~~") and len(stripped_line) >= 5:
            lead_spaces = line[: len(line) - len(line.lstrip())]
            inner = stripped_line[2:-2].strip()
            m_inner = re.match(r'^-\s*(?:\[([ xX])\])?\s*(.*)$', inner)
            if m_inner:
                chk = m_inner.group(1) or " "
                body = m_inner.group(2)
                return f"{lead_spaces}- [{chk}] ~~{body}~~"
            return f"{lead_spaces}- ~~{inner[1:].strip()}~~"
        return line

    @classmethod
    def _parse_project_markdown(cls, content: str) -> Dict[str, Any]:
        """Extrae metadatos de cabecera y tareas de las secciones operativas de una página de proyecto."""
        parsed_status: Optional[str] = None
        parsed_description: Optional[str] = None
        has_description = False
        parsed_tasks: List[Tuple[str, List[Any]]] = []  # (section_name, [status, title, task_type, desc])

        current_section: Optional[str] = None
        section_items: List[Any] = []
        last_task_info: Optional[Tuple[List[Any], int, int]] = None

        def _flush_section() -> None:
            nonlocal section_items, last_task_info
            if current_section and section_items:
                for item in section_items:
                    parsed_tasks.append((current_section, item))
            section_items = []
            last_task_info = None

        for line in content.splitlines():
            stripped = line.strip()

            if stripped.startswith("## "):
                _flush_section()
                header = stripped[3:].strip()
                if "Tareas en Curso" in header or "⏳" in header:
                    current_section = "active"
                elif "Backlog" in header or "🗂" in header:
                    current_section = "backlog"
                elif "Histórico Completadas" in header or "Historico Completadas" in header or "✅" in header:
                    current_section = "completed"
                else:
                    current_section = None
                continue

            if current_section is None:
                m_status = re.match(r'^>\s*Estado\s*:\s*(.+)$', stripped, re.IGNORECASE)
                if m_status:
                    parsed_status = m_status.group(1).strip()
                    continue
                m_desc = re.match(r'^>\s*Descripci[oó]n\s*:\s*(.*)$', stripped, re.IGNORECASE)
                if m_desc:
                    has_description = True
                    parsed_description = m_desc.group(1).strip() or None
                    continue

            if not current_section or not stripped or stripped.startswith("---"):
                continue

            norm_line = cls._normalize_outer_strikethrough(line)
            indent = len(norm_line) - len(norm_line.lstrip())
            norm_stripped = norm_line.strip()

            # Permitir sub-viñetas de 2 espacios bajo tareas escritas a nivel raíz (indent 0)
            if (
                last_task_info is not None
                and last_task_info[2] == 0
                and 2 <= indent < 4
                and norm_stripped.startswith(("- ", "* "))
            ):
                norm_line = f"  {norm_line}"

            last_task_info = BitacoraMarkdownParser._consume_task_or_sub_line(
                norm_line,
                section_items,
                last_task_info,
            )

        _flush_section()

        return {
            "status": parsed_status,
            "has_description": has_description,
            "description": parsed_description,
            "tasks": parsed_tasks,
        }

    @staticmethod
    def _strip_trailing_date(title: str) -> Tuple[str, Optional[str]]:
        """Separa un sufijo de fecha ` (YYYY-MM-DD)` del título si existe."""
        match = re.match(r'^(.*?)\s*\((\d{4}-\d{2}-\d{2})\)\s*$', title.strip())
        if match:
            return match.group(1).strip(), match.group(2)
        return title.strip(), None

    @staticmethod
    def _find_matching_task(
        proj_tasks: List[Task],
        matched_ids: Set[str],
        candidate_titles: Set[str],
    ) -> Optional[Task]:
        """Busca una tarea del proyecto que coincida con alguno de los títulos normalizados."""
        for task in proj_tasks:
            if task.id in matched_ids:
                continue

            raw_clean = task.title.replace("~~", "").strip()
            _, type_clean = TaskTypeRegistry.detect_task_type_and_clean_title(raw_clean)
            _, tag_clean = BitacoraMarkdownParser.parse_project_tag(type_clean)

            variants = {
                raw_clean.lower(),
                type_clean.lower(),
                tag_clean.lower(),
            }
            if variants & candidate_titles:
                return task
        return None

    def _ensure_all_weeks_loaded(self) -> None:
        """Asegura que todas las semanas persistidas en data/weeks/*.yaml estén cargadas."""
        if hasattr(self.manager, "list_available_weeks"):
            try:
                for item in self.manager.list_available_weeks():
                    if isinstance(item, tuple) and len(item) >= 2:
                        self.manager.load_week(int(item[0]), int(item[1]))
                    elif isinstance(item, dict) and "year" in item and "week_number" in item:
                        self.manager.load_week(int(item["year"]), int(item["week_number"]))
            except Exception:
                pass

        if os.path.exists(self.manager.weeks_dir):
            for fname in sorted(os.listdir(self.manager.weeks_dir)):
                match = re.match(r'^(\d{4})-W(\d{2})\.yaml$', fname)
                if match:
                    year = int(match.group(1))
                    week_num = int(match.group(2))
                    key = f"{year}-W{week_num:02d}"
                    if key not in self.manager.weeks:
                        self.manager.load_week(year, week_num)

    @staticmethod
    def _week_contains_any_task(week: WeekSchedule, task_ids: Set[str]) -> bool:
        """Comprueba si alguna de las tareas indicadas está asignada en la semana."""
        if any(tid in task_ids for tid in week.week_task_ids):
            return True
        if any(tid in task_ids for tid in week.topics_task_ids):
            return True
        return any(tid in task_ids for day in week.days for tid in day.task_ids)

    def _resolve_week_markdown_path(self, week: WeekSchedule) -> Optional[str]:
        """Localiza el archivo Markdown correspondiente a una WeekSchedule."""
        finder = FileFinder(self.vault_root)
        for filepath, year, _, week_num in finder.list_weekly_files():
            if year == week.year and week_num == week.week_number:
                return filepath

        if week.month:
            return generate_filename(
                week.year,
                week.month,
                week.week_number,
                directory=self.vault_root,
            )
        return None

    def sync_project_from_markdown(self, project_id: str) -> Dict[str, Any]:
        """Sincroniza la página Markdown de un proyecto hacia YAML, semanas afectadas y re-renderiza."""
        pid = self.manager.normalize_project_id(project_id)
        if not pid or pid not in self.manager.projects:
            raise ValueError(f"Proyecto no registrado: {project_id}")

        project = self.manager.projects[pid]
        md_path = ProjectPageRenderer.get_project_page_path(self.vault_root, pid)

        tasks_updated = 0
        tasks_created = 0
        weeks_rerendered = 0
        updated_task_ids: Set[str] = set()

        if os.path.exists(md_path):
            with open(md_path, "r", encoding="utf-8") as f:
                content = f.read()

            parsed = self._parse_project_markdown(content)
            today_str = datetime.now().strftime("%Y-%m-%d")

            if parsed["status"] is not None:
                norm_status = self.manager.normalize_project_status(parsed["status"])
                if project.status != norm_status:
                    project.status = norm_status

            if parsed["has_description"]:
                if project.description != parsed["description"]:
                    project.description = parsed["description"]

            proj_tasks = [
                t for t in self.manager.tasks.values()
                if self.manager.normalize_project_id(t.project_id) == pid
            ]
            matched_ids: Set[str] = set()

            for section_name, item in parsed["tasks"]:
                status, raw_title, task_type, desc = item
                _, title_no_proj = BitacoraMarkdownParser.parse_project_tag(raw_title)
                title_no_date, parsed_date = self._strip_trailing_date(title_no_proj)

                candidate_titles = {
                    title_no_proj.strip().lower(),
                    title_no_date.strip().lower(),
                }
                candidate_titles.discard("")

                if not candidate_titles:
                    continue

                if status == "cancelled":
                    resolved_status = "cancelled"
                elif section_name == "completed" and status == "done":
                    resolved_status = "done"
                elif status == "done":
                    resolved_status = "done"
                else:
                    resolved_status = "pending"

                matched_task = self._find_matching_task(proj_tasks, matched_ids, candidate_titles)
                if matched_task:
                    matched_ids.add(matched_task.id)
                    changed = False

                    if matched_task.status != resolved_status:
                        matched_task.status = resolved_status
                        if resolved_status == "done":
                            matched_task.completed_at = parsed_date or today_str
                        else:
                            matched_task.completed_at = None
                        changed = True
                    elif resolved_status == "done" and not matched_task.completed_at:
                        matched_task.completed_at = parsed_date or today_str
                        changed = True

                    if task_type != "task" and matched_task.task_type != task_type:
                        matched_task.task_type = task_type
                        changed = True

                    if desc is not None and matched_task.description != desc:
                        matched_task.description = desc
                        changed = True

                    if changed:
                        tasks_updated += 1
                        updated_task_ids.add(matched_task.id)
                else:
                    new_title = title_no_date if (resolved_status == "done" and parsed_date) else title_no_proj
                    new_task = self.manager.create_task(
                        title=new_title,
                        status=resolved_status,
                        project_id=pid,
                        description=desc,
                        task_type=task_type,
                        completed_at=parsed_date if resolved_status == "done" else None,
                    )
                    proj_tasks.append(new_task)
                    matched_ids.add(new_task.id)
                    tasks_created += 1

        if updated_task_ids:
            self._ensure_all_weeks_loaded()
            for week in self.manager.weeks.values():
                if self._week_contains_any_task(week, updated_task_ids):
                    week_md_path = self._resolve_week_markdown_path(week)
                    if week_md_path:
                        BitacoraRenderer.render_and_save_week(week, self.manager, week_md_path)
                        weeks_rerendered += 1

        self.manager.save_projects()
        self.manager.save_tasks()
        rendered_path = ProjectPageRenderer.render_and_save_project(
            self.vault_root,
            pid,
            self.manager,
        )

        return {
            "project_id": pid,
            "file": os.path.basename(rendered_path),
            "tasks_updated": tasks_updated,
            "tasks_created": tasks_created,
            "weeks_rerendered": weeks_rerendered,
        }

    def sync_and_render_all_projects(self) -> Dict[str, Any]:
        """Sincroniza y renderiza las páginas de todos los proyectos registrados (excluyendo POR_ASIGNAR)."""
        files: List[str] = []
        for project in self.manager.list_projects():
            pid = self.manager.normalize_project_id(project.id)
            if not pid:
                continue
            result = self.sync_project_from_markdown(pid)
            files.append(result["file"])

        return {
            "total_projects": len(files),
            "files": files,
        }
