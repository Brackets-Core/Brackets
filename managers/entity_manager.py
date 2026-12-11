#!/usr/bin/env python3
"""
Gestor de Entidades y Almacén de Datos Relacional para Brackets.
"""

from __future__ import annotations
import os
import re
import tempfile
import time
from datetime import datetime
from typing import Dict, List, Optional, Any, Set, Tuple
import yaml

from models.entities import Task, Note, Definition, Project, Idea, Topic, RecurringTask, WeekSchedule, DaySchedule, Person
from worklog.log4brackets import log4brackets


class EntityManager:
    """Gestiona la persistencia y operaciones relacionales entre tablas de entidades y semanas."""

    def __init__(self, base_data_dir: str):
        self.base_data_dir = os.path.abspath(base_data_dir)
        vault_root = os.path.dirname(self.base_data_dir)
        log4brackets.set_vault_root(vault_root)
        self.tables_dir = os.path.join(self.base_data_dir, "tables")
        self.notes_dir = os.path.join(self.tables_dir, "notes")
        self.weeks_dir = os.path.join(self.base_data_dir, "weeks")

        os.makedirs(self.tables_dir, exist_ok=True)
        os.makedirs(self.notes_dir, exist_ok=True)
        os.makedirs(self.weeks_dir, exist_ok=True)

        self.projects: Dict[str, Project] = {}
        self.topics: Dict[str, Topic] = {}
        self.recurring_tasks: Dict[str, RecurringTask] = {}
        self.tasks: Dict[str, Task] = {}
        self.notes: Dict[str, Note] = {}
        self.ideas: Dict[str, Idea] = {}
        self.definitions: Dict[str, Definition] = {}
        self.people: Dict[str, Person] = {}
        self.weeks: Dict[str, WeekSchedule] = {}  # key: "YYYY-WXX"
        self.jira_base_url: str = "https://jira.atlassian.net/browse/"

        self.load_all()

    def _get_path(self, table_name: str) -> str:
        return os.path.join(self.tables_dir, f"{table_name}.yaml")

    def _get_week_path(self, year: int, week_num: int) -> str:
        return os.path.join(self.weeks_dir, f"{year}-W{week_num:02d}.yaml")

    def _atomic_write_yaml(self, file_path: str, data: Any) -> None:
        """Escribe datos en YAML de forma atómica mediante archivo temporal en el mismo directorio y os.replace."""
        parent_dir = os.path.dirname(os.path.abspath(file_path))
        os.makedirs(parent_dir, exist_ok=True)
        tmp_path: Optional[str] = None
        try:
            with tempfile.NamedTemporaryFile(
                dir=parent_dir,
                mode="w",
                encoding="utf-8",
                delete=False,
                suffix=".tmp",
            ) as tmp_file:
                tmp_path = tmp_file.name
                yaml.dump(data, tmp_file, allow_unicode=True, sort_keys=False)
                tmp_file.flush()
                os.fsync(tmp_file.fileno())
            # En Windows, antivirus/indexadores pueden retener brevemente un handle de lectura tras una escritura previa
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

    def load_all(self) -> None:
        """Carga todas las tablas de entidades desde el disco."""
        # Cargar configuración de integraciones (ej: Jira base URL) si existe en el vault
        config_file = os.path.join(self.base_data_dir, "config.yaml")
        if os.path.exists(config_file):
            try:
                with open(config_file, "r", encoding="utf-8") as f:
                    cfg = yaml.safe_load(f) or {}
                jira_cfg = cfg.get("integrations", {}).get("jira", {})
                if isinstance(jira_cfg, dict) and "base_url" in jira_cfg:
                    self.jira_base_url = str(jira_cfg["base_url"])
                elif "jira_base_url" in cfg:
                    self.jira_base_url = str(cfg["jira_base_url"])
            except Exception:
                pass

        # Cargar tipos de tareas configurados en el vault (YAML antes que código)
        from models.task_types import TaskTypeRegistry
        task_types_file = os.path.join(self.base_data_dir, "task_types.yaml")
        TaskTypeRegistry.load_from_yaml(task_types_file)

        self.load_projects()
        self.load_topics()
        self.load_recurring_tasks()
        self.load_definitions()
        self.load_people()
        self.load_tasks()
        self.load_notes()
        self.load_ideas()

    def load_recurring_tasks(self) -> None:
        path = self._get_path("recurring_tasks")
        self.recurring_tasks.clear()
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
            items = data.get("recurring_tasks", [])
            for item in items:
                r = RecurringTask.from_dict(item)
                if r.id:
                    self.recurring_tasks[r.id] = r

    def save_recurring_tasks(self) -> None:
        path = self._get_path("recurring_tasks")
        data = {"recurring_tasks": [r.to_dict() for r in self.recurring_tasks.values()]}
        self._atomic_write_yaml(path, data)

    def load_topics(self) -> None:
        path = self._get_path("topics")
        self.topics.clear()
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
            items = data.get("topics", [])
            for item in items:
                t = Topic.from_dict(item)
                if t.id:
                    self.topics[t.id] = t

    def save_topics(self) -> None:
        path = self._get_path("topics")
        data = {"topics": [t.to_dict() for t in self.topics.values()]}
        self._atomic_write_yaml(path, data)

    def load_ideas(self) -> None:
        path = self._get_path("ideas")
        self.ideas.clear()
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
            items = data.get("ideas", [])
            for item in items:
                i = Idea.from_dict(item)
                if i.id:
                    self.ideas[i.id] = i

    def save_ideas(self) -> None:
        path = self._get_path("ideas")
        data = {"ideas": [i.to_dict() for i in self.ideas.values()]}
        self._atomic_write_yaml(path, data)

    def load_projects(self) -> None:
        path = self._get_path("projects")
        self.projects.clear()
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
            items = data.get("projects", [])
            for item in items:
                p = Project.from_dict(item)
                if p.id:
                    self.projects[p.id] = p

    def load_definitions(self) -> None:
        path = self._get_path("definitions")
        self.definitions.clear()
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
            items = data.get("definitions", [])
            for item in items:
                d = Definition.from_dict(item)
                if d.id:
                    self.definitions[d.id] = d

    def load_people(self) -> None:
        path = self._get_path("people")
        self.people.clear()
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
            items = data.get("people", [])
            for item in items:
                p = Person.from_dict(item)
                if p.handle:
                    self.people[p.handle] = p
                elif p.id:
                    self.people[p.id] = p

    def load_tasks(self) -> None:
        path = self._get_path("tasks")
        self.tasks.clear()
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
            items = data.get("tasks", [])
            for item in items:
                t = Task.from_dict(item)
                if t.id:
                    self.tasks[t.id] = t

    def load_notes(self) -> None:
        """Carga notas desde archivos mensuales en tables/notes/ o fallback a tables/notes.yaml."""
        import glob
        self.notes.clear()
        monthly_files = sorted(glob.glob(os.path.join(self.notes_dir, "*.yaml")))
        if monthly_files:
            for mpath in monthly_files:
                with open(mpath, "r", encoding="utf-8") as f:
                    data = yaml.safe_load(f) or {}
                items = data.get("notes", [])
                for item in items:
                    n = Note.from_dict(item)
                    if n.id:
                        self.notes[n.id] = n
        else:
            # Fallback legacy si existe notes.yaml
            legacy_path = self._get_path("notes")
            if os.path.exists(legacy_path):
                with open(legacy_path, "r", encoding="utf-8") as f:
                    data = yaml.safe_load(f) or {}
                items = data.get("notes", [])
                for item in items:
                    n = Note.from_dict(item)
                    if n.id:
                        self.notes[n.id] = n

    def save_projects(self) -> None:
        path = self._get_path("projects")
        data = {"projects": [p.to_dict() for p in self.projects.values()]}
        self._atomic_write_yaml(path, data)

    def save_definitions(self) -> None:
        path = self._get_path("definitions")
        data = {"definitions": [d.to_dict() for d in self.definitions.values()]}
        self._atomic_write_yaml(path, data)

    def save_people(self) -> None:
        path = self._get_path("people")
        data = {"people": [p.to_dict() for p in self.people.values()]}
        self._atomic_write_yaml(path, data)

    def save_tasks(self) -> None:
        path = self._get_path("tasks")
        data = {"tasks": [t.to_dict() for t in self.tasks.values()]}
        self._atomic_write_yaml(path, data)

    def save_notes(self) -> None:
        """Guarda notas agrupadas por mes en tables/notes/{YYYY}-{MM}.yaml y limpia archivos vacíos."""
        os.makedirs(self.notes_dir, exist_ok=True)
        grouped: Dict[str, List[Dict[str, Any]]] = {}
        for note in self.notes.values():
            m = note.month
            if not m and note.created_at and len(note.created_at) >= 7:
                m = note.created_at[:7]
            if not m:
                m = "general"
            grouped.setdefault(m, []).append(note.to_dict())

        # Guardar cada grupo mensual
        saved_files = set()
        for m_key, note_list in grouped.items():
            m_path = os.path.join(self.notes_dir, f"{m_key}.yaml")
            saved_files.add(os.path.normpath(m_path))
            self._atomic_write_yaml(m_path, {"notes": note_list})

        # Eliminar archivos mensuales antiguos que hayan quedado sin notas
        for fname in os.listdir(self.notes_dir):
            if fname.endswith(".yaml"):
                full_p = os.path.normpath(os.path.join(self.notes_dir, fname))
                if full_p not in saved_files:
                    try:
                        os.remove(full_p)
                    except Exception:
                        pass

    def load_week(self, year: int, week_num: int, reload: bool = False) -> Optional[WeekSchedule]:
        """Carga la estructura de una semana específica."""
        key = f"{year}-W{week_num:02d}"
        if not reload and key in self.weeks:
            return self.weeks[key]

        path = self._get_week_path(year, week_num)
        if not os.path.exists(path):
            return None
        with open(path, "r", encoding="utf-8") as f:
            data = yaml.safe_load(f) or {}
        week = WeekSchedule.from_dict(data)
        self.weeks[key] = week
        return week

    def save_week(self, schedule: WeekSchedule) -> None:
        """Guarda la estructura de una semana en YAML."""
        key = f"{schedule.year}-W{schedule.week_number:02d}"
        path = self._get_week_path(schedule.year, schedule.week_number)
        data = schedule.to_dict()
        self._atomic_write_yaml(path, data)
        self.weeks[key] = schedule

    def save_all(self) -> None:
        """Persiste todas las tablas en disco."""
        self.save_projects()
        self.save_topics()
        self.save_recurring_tasks()
        self.save_definitions()
        self.save_tasks()
        self.save_notes()
        self.save_ideas()
        for week in self.weeks.values():
            self.save_week(week)

    # -------------------------------------------------------------------------
    # Métodos de Negocio: Proyectos
    # -------------------------------------------------------------------------
    def list_projects(self, status: Optional[str] = None) -> List[Project]:
        """Devuelve la lista de proyectos registrados ordenados por estado (activos primero) y orden personalizado (o ID)."""
        order = {"active": 0, "inactive": 1, "resolved": 2}
        index_map = {pid: idx for idx, pid in enumerate(self.projects.keys())}
        has_custom_order = any(getattr(p, "order", None) is not None for p in self.projects.values())
        projects = list(self.projects.values())
        if status:
            norm_filter = self.normalize_project_status(status)
            projects = [p for p in projects if self.normalize_project_status(p.status) == norm_filter]
        if has_custom_order:
            return sorted(
                projects,
                key=lambda p: (
                    order.get(self.normalize_project_status(p.status), 9),
                    p.order if p.order is not None else 999999,
                    index_map.get(p.id, 999999),
                ),
            )
        return sorted(projects, key=lambda p: (order.get(self.normalize_project_status(p.status), 9), p.id))

    def reorder_projects(self, ordered_ids: List[str]) -> List[Project]:
        """Reordena los proyectos en memoria y persiste el nuevo orden en projects.yaml."""
        normalized_order: List[str] = []
        seen = set()
        for raw_id in (ordered_ids or []):
            pid = self.normalize_project_id(raw_id)
            if pid and pid in self.projects and pid not in seen:
                normalized_order.append(pid)
                seen.add(pid)

        reordered: Dict[str, Project] = {}
        for pid in normalized_order:
            reordered[pid] = self.projects[pid]
        for pid, proj in self.projects.items():
            if pid not in reordered:
                reordered[pid] = proj

        for idx, proj in enumerate(reordered.values()):
            proj.order = idx

        self.projects = reordered
        self.save_projects()
        return self.list_projects()

    def update_project_status(self, project_id: str, status: str) -> Optional[Project]:
        """Actualiza el estado de un proyecto ('active', 'inactive', 'resolved')."""
        pid = self.normalize_project_id(project_id)
        if not pid or pid not in self.projects:
            return None
        proj = self.projects[pid]
        proj.status = self.normalize_project_status(status)
        self.save_projects()
        return proj

    def rename_project(
        self,
        old_project_id: str,
        new_project_id: Optional[str] = None,
        new_name: Optional[str] = None,
        new_description: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Renombra un proyecto (ID y/o nombre/descripción) y propaga el nuevo ID en cascada a todas las entidades YAML."""
        old_pid = self.normalize_project_id(old_project_id)
        matched_old_key = next(
            (k for k in self.projects.keys() if self.normalize_project_id(k) == old_pid),
            None,
        )
        if not old_pid or not matched_old_key:
            raise ValueError(f"Proyecto {old_project_id} no encontrado.")

        target_pid = self.normalize_project_id(new_project_id) if new_project_id is not None else old_pid
        if not target_pid:
            raise ValueError("El nuevo ID del proyecto no puede estar vacío ni ser POR_ASIGNAR.")
        if target_pid != old_pid and any(self.normalize_project_id(k) == target_pid for k in self.projects.keys()):
            raise ValueError(f"Ya existe un proyecto con el ID '{target_pid}'.")

        proj = self.projects[matched_old_key]
        if new_name is not None and new_name.strip():
            proj.name = new_name.strip()
        if new_description is not None:
            proj.description = new_description.strip() if new_description.strip() else None

        counts = {
            "tasks": 0,
            "notes": 0,
            "topics": 0,
            "recurring_tasks": 0,
            "ideas": 0,
        }

        if target_pid != old_pid:
            del self.projects[matched_old_key]
            proj.id = target_pid
            self.projects[target_pid] = proj

            old_tag_pattern = re.compile(rf'#\[{re.escape(old_pid)}\]', re.IGNORECASE)
            new_tag = f"#[{target_pid}]"

            for t in self.tasks.values():
                if self.normalize_project_id(t.project_id) == old_pid:
                    t.project_id = target_pid
                    counts["tasks"] += 1
                if t.title and old_tag_pattern.search(t.title):
                    t.title = old_tag_pattern.sub(new_tag, t.title)
                if t.description and old_tag_pattern.search(t.description):
                    t.description = old_tag_pattern.sub(new_tag, t.description)

            for n in self.notes.values():
                if self.normalize_project_id(n.project_id) == old_pid:
                    n.project_id = target_pid
                    counts["notes"] += 1

            for tp in self.topics.values():
                if self.normalize_project_id(tp.project_id) == old_pid:
                    tp.project_id = target_pid
                    counts["topics"] += 1

            for rec in self.recurring_tasks.values():
                if self.normalize_project_id(rec.project_id) == old_pid:
                    rec.project_id = target_pid
                    counts["recurring_tasks"] += 1

            for idea in self.ideas.values():
                if self.normalize_project_id(idea.project_id) == old_pid:
                    idea.project_id = target_pid
                    counts["ideas"] += 1

            self.save_all()
            log4brackets.log(
                "PROJECT",
                "renamed",
                f"{old_pid} -> {target_pid}",
                id=target_pid,
                old_id=old_pid,
                name=proj.name,
            )
        else:
            self.save_projects()
            log4brackets.log("PROJECT", "updated", proj.name, id=target_pid)

        return {
            "project": proj,
            "old_id": old_pid,
            "new_id": target_pid,
            "id_changed": target_pid != old_pid,
            "updated_counts": counts,
        }

    VALID_PROJECT_STATUSES = ("active", "inactive", "resolved")
    _PROJECT_STATUS_ALIASES = {
        "active": "active",
        "activo": "active",
        "inactive": "inactive",
        "inactivo": "inactive",
        "paused": "inactive",
        "archived": "inactive",
        "resolved": "resolved",
        "resuelto": "resolved",
        "completed": "resolved",
        "done": "resolved",
    }

    @classmethod
    def normalize_project_status(cls, status: Optional[str]) -> str:
        """Normaliza el estado de un proyecto a 'active', 'inactive' o 'resolved'."""
        raw = (status or "active").strip().lower()
        return cls._PROJECT_STATUS_ALIASES.get(raw, "active")

    @staticmethod
    def normalize_project_id(project_id: Optional[str]) -> Optional[str]:
        """Normaliza un ID de proyecto; devuelve None para valores vacíos o POR_ASIGNAR."""
        if not project_id:
            return None
        pid = str(project_id).strip().upper().replace(" ", "_")
        if not pid or pid == "POR_ASIGNAR":
            return None
        return pid

    def ensure_project(
        self,
        project_id: str,
        name: Optional[str] = None,
        description: Optional[str] = None
    ) -> Optional[Project]:
        """Garantiza que un proyecto exista en la base de datos."""
        pid = self.normalize_project_id(project_id)
        if not pid:
            return None
        if pid in self.projects:
            return self.projects[pid]

        pname = name.strip() if name else pid.replace("_", " ").title()
        project = Project(id=pid, name=pname, description=description)
        self.projects[pid] = project
        self.save_projects()
        return project

    # -------------------------------------------------------------------------
    # Métodos de Negocio: Topics
    # -------------------------------------------------------------------------
    def _generate_next_topic_id(self) -> str:
        """Calcula el siguiente ID de topic disponible evitando colisiones."""
        max_num = 0
        for top_id in self.topics.keys():
            match = re.search(r'\d+', top_id)
            if match:
                max_num = max(max_num, int(match.group()))
        return f"TOP-{max_num + 1:04d}"

    def list_topics(self, project_id: Optional[str] = None) -> List[Topic]:
        """Devuelve la lista de topics, opcionalmente filtrados por proyecto."""
        topics = list(self.topics.values())
        if project_id:
            topics = [t for t in topics if t.project_id == project_id]
        return sorted(topics, key=lambda t: t.id)

    def create_topic(
        self,
        title: str,
        project_id: str,
        topic_id: Optional[str] = None,
        status: str = "active",
        year: Optional[int] = None,
        week_num: Optional[int] = None
    ) -> Topic:
        """Crea un Topic general de trabajo y lo asocia a un proyecto y opcionalmente a una semana."""
        today_str = datetime.now().strftime("%Y-%m-%d")
        if not topic_id:
            topic_id = self._generate_next_topic_id()

        # Asegurar que el proyecto existe y normalizar su ID en el Topic
        norm_proj = self.normalize_project_id(project_id) or "GENERAL"
        self.ensure_project(norm_proj)

        topic = Topic(
            id=topic_id,
            title=title.strip(),
            project_id=norm_proj,
            status=status,
            created_at=today_str
        )
        self.topics[topic_id] = topic
        self.save_topics()

        if year and week_num:
            week = self.load_week(year, week_num)
            if week and topic_id not in week.topic_ids:
                week.topic_ids.append(topic_id)
                self.save_week(week)

        log4brackets.log_topic_created(topic.id, topic.project_id, topic.title)
        return topic

    def add_topic_to_week(self, week: WeekSchedule, topic_or_task_id: str) -> bool:
        """Añade un topic general (o tarea legacy) a la semana."""
        if topic_or_task_id in self.topics:
            if topic_or_task_id not in week.topic_ids:
                week.topic_ids.append(topic_or_task_id)
                self.save_week(week)
            return True
        elif topic_or_task_id in self.tasks:
            if topic_or_task_id not in week.week_task_ids:
                week.week_task_ids.append(topic_or_task_id)
            if topic_or_task_id not in week.topics_task_ids:
                week.topics_task_ids.append(topic_or_task_id)
            self.save_week(week)
            return True
        return False

    def add_week_task(self, week: WeekSchedule, task_id: str) -> None:
        """Añade una tarea a la lista de tareas de la semana (sin día concreto)."""
        if task_id not in week.week_task_ids:
            week.week_task_ids.append(task_id)
        if task_id not in week.topics_task_ids:
            week.topics_task_ids.append(task_id)
        self.save_week(week)

    def schedule_week_task_to_day(self, week: WeekSchedule, task_id: str, day_number: int) -> bool:
        """Mueve una tarea de la lista semanal a un día concreto de la semana."""
        target_day = next((d for d in week.days if d.day_number == day_number), None)
        if not target_day:
            return False

        if task_id in week.week_task_ids:
            week.week_task_ids.remove(task_id)
        if task_id in week.topics_task_ids:
            week.topics_task_ids.remove(task_id)

        if task_id not in target_day.task_ids:
            target_day.task_ids.append(task_id)

        self.save_week(week)
        return True

    # -------------------------------------------------------------------------
    # Métodos de Negocio: Tareas Recurrentes
    # -------------------------------------------------------------------------
    def _generate_next_recurring_id(self) -> str:
        """Calcula el siguiente ID de recurrencia disponible evitando colisiones."""
        max_num = 0
        for rid in self.recurring_tasks.keys():
            match = re.search(r'\d+', rid)
            if match:
                max_num = max(max_num, int(match.group()))
        return f"REC-{max_num + 1:04d}"

    def list_recurring_tasks(self, active_only: bool = False) -> List[RecurringTask]:
        """Devuelve la lista de tareas recurrentes ordenadas por ID."""
        tasks = list(self.recurring_tasks.values())
        if active_only:
            tasks = [t for t in tasks if t.active]
        return sorted(tasks, key=lambda t: t.id)

    def create_recurring_task(
        self,
        title: str,
        recurrence_type: str = "weekly_days",
        days_of_week: Optional[List[int]] = None,
        interval_weeks: int = 1,
        base_week: int = 1,
        day_of_week: int = 4,
        project_id: Optional[str] = None,
        topic_id: Optional[str] = None,
        recurring_id: Optional[str] = None,
        task_type: str = "task",
        description: Optional[str] = None
    ) -> RecurringTask:
        """Registra una nueva tarea o reunión recurrente."""
        today_str = datetime.now().strftime("%Y-%m-%d")
        if not recurring_id:
            recurring_id = self._generate_next_recurring_id()

        if topic_id and topic_id in self.topics and not project_id:
            project_id = self.topics[topic_id].project_id

        rec = RecurringTask(
            id=recurring_id,
            title=title.strip(),
            recurrence_type=recurrence_type,
            days_of_week=days_of_week or [],
            interval_weeks=interval_weeks,
            base_week=base_week,
            day_of_week=day_of_week,
            project_id=project_id,
            topic_id=topic_id,
            active=True,
            created_at=today_str,
            task_type=task_type,
            description=description.strip() if description else None
        )
        self.recurring_tasks[recurring_id] = rec
        self.save_recurring_tasks()
        return rec

    def toggle_recurring_task(self, recurring_id: str) -> Optional[RecurringTask]:
        """Alterna el estado activo/pausado de una tarea recurrente."""
        rec = self.recurring_tasks.get(recurring_id)
        if not rec:
            return None
        rec.active = not rec.active
        self.save_recurring_tasks()
        return rec

    def delete_recurring_task(self, recurring_id: str) -> bool:
        """Elimina la definición de una tarea recurrente."""
        if recurring_id in self.recurring_tasks:
            del self.recurring_tasks[recurring_id]
            self.save_recurring_tasks()
            return True
        return False

    def update_recurring_task(
        self,
        recurring_id: str,
        title: Optional[str] = None,
        description: Optional[str] = None,
    ) -> Optional[RecurringTask]:
        """Actualiza título y/o descripción/subtareas fijas de una plantilla recurrente."""
        rec = self.recurring_tasks.get(recurring_id)
        if not rec:
            return None
        if title is not None and title.strip():
            rec.title = title.strip()
        if description is not None:
            rec.description = description.strip() if description.strip() else None
        self.save_recurring_tasks()
        return rec

    def apply_calendar_to_week(self, week: WeekSchedule, settings: Optional[Any] = None) -> bool:
        """
        Sincroniza las ubicaciones, festivos, vacaciones y cierres configurados en work_calendar.yaml
        con los días de la semana indicada. Devuelve True si hubo cambios.
        """
        if not settings or not hasattr(settings, "get_location_for_date") or not week.days:
            return False

        changed = False
        for day in week.days:
            dt = None
            for iso_wday in range(1, 8):
                try:
                    candidate = datetime.fromisocalendar(week.year, week.week_number, iso_wday)
                    if candidate.day == day.day_number:
                        dt = candidate
                        break
                except Exception:
                    pass
            if not dt:
                try:
                    dt = datetime(week.year, week.month, day.day_number)
                except Exception:
                    continue

            loc_emoji, loc_note = settings.get_location_for_date(dt, week.week_number)
            # Si el calendario marca festivo/vacaciones/cierre (off / 🏖️) o jornada intensiva:
            if loc_emoji == "🏖️" or loc_note is not None:
                if day.location_emoji != loc_emoji or day.location_note != loc_note:
                    day.location_emoji = loc_emoji
                    day.location_note = loc_note
                    changed = True

        return changed

    def apply_recurring_tasks(self, week: WeekSchedule) -> int:
        """
        Evalúa e inyecta las tareas/reuniones recurrentes activas en la semana indicada.
        Delega en RecurringTaskService para mantener separación modular de responsabilidades.
        """
        from services.recurring_task_service import RecurringTaskService
        return RecurringTaskService(self).apply_recurring_tasks(week)

    def deduplicate_tasks(self) -> Tuple[int, int]:
        """
        Desduplica tareas en tasks.yaml y reasigna los IDs en todos los archivos de semanas.
        Delega en TaskDeduplicationService para mantener separación modular de responsabilidades.
        """
        from services.task_deduplication_service import TaskDeduplicationService
        return TaskDeduplicationService(self).deduplicate_tasks()

    # -------------------------------------------------------------------------
    # Métodos de Negocio: Tareas
    # -------------------------------------------------------------------------
    def _generate_next_task_id(self) -> str:
        """Calcula el siguiente ID de tarea disponible evitando colisiones."""
        max_num = 0
        for tid in self.tasks.keys():
            match = re.search(r'\d+', tid)
            if match:
                max_num = max(max_num, int(match.group()))
        return f"TSK-{max_num + 1:04d}"

    def _generate_next_note_id(self) -> str:
        """Calcula el siguiente ID de nota disponible evitando colisiones."""
        max_num = 0
        for nid in self.notes.keys():
            match = re.search(r'\d+', nid)
            if match:
                max_num = max(max_num, int(match.group()))
        return f"NOTE-{max_num + 1:04d}"

    def create_task(
        self,
        title: str,
        status: str = "pending",
        project_id: Optional[str] = None,
        task_id: Optional[str] = None,
        year: Optional[int] = None,
        week_num: Optional[int] = None,
        day_number: Optional[int] = None,
        is_topic: bool = False,
        topic_id: Optional[str] = None,
        is_week_task: bool = False,
        recurring_id: Optional[str] = None,
        task_type: str = "task",
        description: Optional[str] = None,
        completed_at: Optional[str] = None,
        rollover_ttl_weeks: Optional[int] = None
    ) -> Task:
        """Crea una tarea, la registra en la tabla y opcionalmente la vincula a la semana/día."""
        today_str = datetime.now().strftime("%Y-%m-%d")
        if not task_id:
            task_id = self._generate_next_task_id()

        norm_proj = self.normalize_project_id(project_id)

        # Si se especificó topic_id, heredar su project_id si no vino explícito
        if topic_id and topic_id in self.topics:
            if not norm_proj:
                norm_proj = self.normalize_project_id(self.topics[topic_id].project_id)

        if norm_proj:
            self.ensure_project(norm_proj)

        resolved_completed_at = completed_at if (status == "done" and completed_at) else (today_str if status == "done" else None)

        task = Task(
            id=task_id,
            title=title.strip(),
            status=status,
            created_at=today_str,
            completed_at=resolved_completed_at,
            project_id=norm_proj,
            topic_id=topic_id,
            recurring_id=recurring_id,
            task_type=task_type,
            description=description.strip() if description else None,
            rollover_ttl_weeks=rollover_ttl_weeks
        )

        self.tasks[task_id] = task
        self.save_tasks()

        # Vincular a la semana si se especifican los parámetros
        if year and week_num:
            week = self.load_week(year, week_num)
            if week:
                if is_week_task or is_topic:
                    if task_id not in week.week_task_ids:
                        week.week_task_ids.append(task_id)
                    if task_id not in week.topics_task_ids:
                        week.topics_task_ids.append(task_id)
                elif day_number:
                    for d in week.days:
                        if d.day_number == day_number:
                            if task_id not in d.task_ids:
                                d.task_ids.append(task_id)
                            break
                self.save_week(week)

        log4brackets.log_task_created(task.id, task.project_id, task.title, day_number=day_number)
        return task

    def toggle_task(self, task_id: str) -> Optional[Task]:
        """Alterna el estado de una tarea entre 'pending' y 'done', o reactiva si estaba 'cancelled'."""
        task = self.tasks.get(task_id)
        if not task:
            return None

        today_str = datetime.now().strftime("%Y-%m-%d")
        if task.is_done:
            task.status = "pending"
            task.completed_at = None
            self.save_tasks()
            log4brackets.log_task_reopened(task.id, task.project_id, task.title)
        elif task.is_cancelled:
            task.status = "pending"
            task.completed_at = None
            self.save_tasks()
            log4brackets.log_task_reopened(task.id, task.project_id, task.title)
        else:
            task.status = "done"
            task.completed_at = today_str
            self.save_tasks()
            log4brackets.log_task_completed(task.id, task.project_id, task.title)

        return task

    def cancel_task(self, task_id: str) -> Optional[Task]:
        """Marca una tarea como 'cancelled' (tachada en la bitácora) sin eliminarla de la tabla de tareas."""
        task = self.tasks.get(task_id)
        if not task:
            return None

        task.status = "cancelled"
        task.completed_at = None
        self.save_tasks()
        log4brackets.log_task_cancelled(task.id, task.project_id, task.title)
        return task

    def log_task_time(self, task_id: str, minutes: int) -> Optional[Task]:
        """Suma minutos invertidos a una tarea existente y persiste en tasks.yaml."""
        if isinstance(minutes, bool) or not isinstance(minutes, int) or minutes <= 0:
            raise ValueError("minutes debe ser un entero positivo (> 0).")
        task = self.tasks.get(task_id)
        if not task:
            return None
        task.time_spent_minutes = (getattr(task, "time_spent_minutes", 0) or 0) + minutes
        self.save_tasks()
        log4brackets.log_pomodoro(task.id, task.project_id, minutes, note=task.title)
        return task

    def sort_day_tasks_pending_first(self, day: DaySchedule) -> None:
        """Ordena los task_ids de un día colocando las tareas pendientes primero, luego completadas y canceladas."""
        def task_sort_key(tid: str) -> int:
            t = self.tasks.get(tid)
            if not t:
                return 3
            if t.is_pending:
                return 0
            if t.is_done:
                return 1
            if t.is_cancelled:
                return 2
            return 3

        day.task_ids.sort(key=task_sort_key)

    def sort_week_tasks_pending_first(self, week: WeekSchedule) -> None:
        """Ordena los task_ids de la semana y de cada día con las tareas pendientes primero."""
        def task_sort_key(tid: str) -> int:
            t = self.tasks.get(tid)
            if not t:
                return 3
            if t.is_pending:
                return 0
            if t.is_done:
                return 1
            if t.is_cancelled:
                return 2
            return 3

        week.week_task_ids.sort(key=task_sort_key)
        week.topics_task_ids = list(week.week_task_ids)
        for d in week.days:
            d.task_ids.sort(key=task_sort_key)

    def update_task(
        self,
        task_id: str,
        title: Optional[str] = None,
        project_id: Optional[str] = None
    ) -> Optional[Task]:
        """Actualiza título y/o proyecto de una tarea existente."""
        task = self.tasks.get(task_id)
        if not task:
            return None
        if title is not None and title.strip():
            task.title = title.strip()
        if project_id is not None and project_id.strip():
            self.ensure_project(project_id.strip())
            task.project_id = project_id.strip()
        self.save_tasks()
        return task

    def delete_task(
        self,
        task_id: str,
        year: Optional[int] = None,
        week_num: Optional[int] = None,
        day_number: Optional[int] = None
    ) -> bool:
        """Elimina una tarea de la tabla o desvincula del día de la semana."""
        if task_id not in self.tasks:
            return False

        task = self.tasks[task_id]

        # Desvincular de la semana si existe
        if year and week_num:
            week = self.load_week(year, week_num)
            if week:
                if task_id in week.topics_task_ids:
                    week.topics_task_ids.remove(task_id)
                if day_number:
                    for d in week.days:
                        if d.day_number == day_number and task_id in d.task_ids:
                            d.task_ids.remove(task_id)
                self.save_week(week)

        log4brackets.log_task_deleted(task.id, task.project_id, task.title)
        del self.tasks[task_id]
        self.save_tasks()
        return True

    # -------------------------------------------------------------------------
    # Métodos de Negocio: Definiciones
    # -------------------------------------------------------------------------
    def ensure_definition(
        self,
        def_id: str,
        url: str,
        title: Optional[str] = None
    ) -> Definition:
        """Garantiza que una definición exista en la tabla."""
        if def_id in self.definitions:
            existing = self.definitions[def_id]
            if url and existing.url != url:
                existing.url = url
                self.save_definitions()
            return existing

        def_obj = Definition(id=def_id, url=url, title=title)
        self.definitions[def_id] = def_obj
        self.save_definitions()
        return def_obj

    def ensure_jira_definition(
        self,
        ticket_code: str,
        base_url: Optional[str] = None
    ) -> Definition:
        """Normaliza un ticket de Jira (ej: PROJ-1234 -> [🎫PROJ-1234]) y asegura su URL."""
        if base_url is None:
            base_url = getattr(self, "jira_base_url", "https://jira.atlassian.net/browse/")
        clean_code = ticket_code.replace("[", "").replace("]", "").replace("🎫", "").strip()
        formatted_id = f"[🎫{clean_code}]"
        full_url = f"{base_url}{clean_code}"
        return self.ensure_definition(def_id=formatted_id, url=full_url, title=clean_code)

    # -------------------------------------------------------------------------
    # Métodos de Negocio: Personas (@menciones)
    # -------------------------------------------------------------------------
    def _split_camel_case_name(self, text: str) -> str:
        """Convierte NombreApellido en 'Nombre Apellido'."""
        clean = text.lstrip("@").strip()
        parts = re.findall(r'[A-ZÁÉÍÓÚÑ][a-záéíóúñ0-9_-]*', clean)
        if parts and "".join(parts) == clean:
            return " ".join(parts)
        return clean

    def _generate_next_person_id(self) -> str:
        max_num = 0
        for p in self.people.values():
            if p.id and p.id.startswith("PER-"):
                try:
                    num = int(p.id.split("-")[1])
                    if num > max_num:
                        max_num = num
                except (ValueError, IndexError):
                    pass
        return f"PER-{max_num + 1:04d}"

    def ensure_person(
        self,
        handle: str,
        name: Optional[str] = None,
        created_at: Optional[str] = None
    ) -> Person:
        """Garantiza que una persona/contacto (@handle) exista en la tabla de personas."""
        if not handle:
            return None
        formatted_handle = handle if handle.startswith("@") else f"@{handle}"

        if formatted_handle in self.people:
            existing = self.people[formatted_handle]
            if name and not existing.name:
                existing.name = name
                self.save_people()
            return existing

        person_id = self._generate_next_person_id()
        inferred_name = name or self._split_camel_case_name(formatted_handle)
        date_str = created_at or datetime.now().strftime("%Y-%m-%d")

        person = Person(
            id=person_id,
            handle=formatted_handle,
            name=inferred_name,
            created_at=date_str,
            status="active"
        )
        self.people[formatted_handle] = person
        self.save_people()

        try:
            log4brackets.log_person_created(person.id, person.handle, person.name)
        except Exception:
            pass

        return person

    # -------------------------------------------------------------------------
    # Métodos de Negocio: Notas
    # -------------------------------------------------------------------------
    def add_note(
        self,
        content: List[str] | str,
        year: int,
        week_num: int,
        note_id: Optional[str] = None,
        title: Optional[str] = None,
        month: Optional[str] = None,
        project_id: Optional[str] = None,
        topic_id: Optional[str] = None
    ) -> Note:
        """Crea una nota estructurada con título y viñetas, asociada a la semana y mes indicado."""
        today_str = datetime.now().strftime("%Y-%m-%d")
        if not note_id:
            note_id = self._generate_next_note_id()

        if isinstance(content, str):
            content_list = [content] if content else []
        else:
            content_list = list(content)

        if not month:
            week = self.load_week(year, week_num)
            if week and week.month:
                month = f"{year}-{week.month:02d}"
            else:
                month = f"{year}-{datetime.now().month:02d}"

        # Si se especificó topic_id y no viene project_id, heredar del topic
        norm_proj = self.normalize_project_id(project_id)
        if topic_id and topic_id in self.topics:
            if not norm_proj:
                norm_proj = self.normalize_project_id(self.topics[topic_id].project_id)
        if norm_proj:
            self.ensure_project(norm_proj)

        note = Note(
            id=note_id,
            title=title.strip() if title else None,
            content=content_list,
            created_at=today_str,
            month=month,
            week=week_num,
            project_id=norm_proj,
            topic_id=topic_id
        )
        self.notes[note_id] = note
        self.save_notes()

        week = self.load_week(year, week_num)
        if week:
            if note_id not in week.note_ids:
                week.note_ids.append(note_id)
            self.save_week(week)

        log4brackets.log_note_created(note.id, note.project_id, note.title or "Nota sin título", topic_id=note.topic_id)
        return note

    def list_notes(
        self,
        month: Optional[str] = None,
        project_id: Optional[str] = None
    ) -> List[Note]:
        """Devuelve la lista de notas filtradas por mes y/o proyecto."""
        notes = list(self.notes.values())
        if month:
            notes = [n for n in notes if n.month == month]
        if project_id:
            notes = [n for n in notes if n.project_id == project_id]
        return sorted(notes, key=lambda n: n.id)

    def search_notes(
        self,
        query: Optional[str] = None,
        month: Optional[str] = None,
        project_id: Optional[str] = None
    ) -> List[Note]:
        """Busca notas por texto (título y viñetas), mes y/o proyecto."""
        notes = self.list_notes(month=month, project_id=project_id)
        if not query:
            return notes

        q = query.strip().lower()
        matched = []
        for n in notes:
            # Buscar en título
            if n.title and q in n.title.lower():
                matched.append(n)
                continue
            # Buscar en viñetas de contenido
            found_in_content = any(q in line.lower() for line in n.content)
            if found_in_content:
                matched.append(n)
                continue
            # Buscar en ID
            if q in n.id.lower():
                matched.append(n)

        return matched

    def update_note(
        self,
        note_id: str,
        title: Optional[str] = None,
        content: Optional[List[str]] = None,
        project_id: Optional[str] = None,
        month: Optional[str] = None
    ) -> Optional[Note]:
        """Actualiza una nota existente y persiste en su archivo mensual correspondiente."""
        note = self.notes.get(note_id)
        if not note:
            return None

        if title is not None:
            note.title = title.strip() if title.strip() else None
        if content is not None:
            note.content = list(content)
        if project_id is not None:
            norm_proj = self.normalize_project_id(project_id)
            if norm_proj:
                self.ensure_project(norm_proj)
            note.project_id = norm_proj
        if month is not None and month.strip():
            note.month = month.strip()

        self.save_notes()
        return note

    def delete_note_complete(self, note_id: str) -> bool:
        """Elimina completamente una nota de las tablas y desvincula de las semanas cargadas."""
        if note_id not in self.notes:
            return False

        del self.notes[note_id]
        self.save_notes()

        # Desvincular de semanas si está en memoria o en disco
        for w in self.weeks.values():
            if note_id in w.note_ids:
                w.note_ids.remove(note_id)
                self.save_week(w)

        return True

    # -------------------------------------------------------------------------
    # Métodos de Negocio: Ideas
    # -------------------------------------------------------------------------
    def _generate_next_idea_id(self) -> str:
        """Calcula el siguiente ID de idea disponible evitando colisiones."""
        max_num = 0
        for iid in self.ideas.keys():
            match = re.search(r'\d+', iid)
            if match:
                max_num = max(max_num, int(match.group()))
        return f"IDEA-{max_num + 1:04d}"

    def create_idea(
        self,
        title: str,
        content: Optional[List[str] | str] = None,
        project_id: Optional[str] = None,
        status: str = "evaluating",
        idea_id: Optional[str] = None
    ) -> Idea:
        """Crea y persiste una nueva Idea / Propuesta."""
        today_str = datetime.now().strftime("%Y-%m-%d")
        if not idea_id:
            idea_id = self._generate_next_idea_id()

        if isinstance(content, str):
            content_list = [content] if content else []
        elif content is None:
            content_list = []
        else:
            content_list = list(content)

        idea = Idea(
            id=idea_id,
            title=title.strip(),
            content=content_list,
            status=status,
            created_at=today_str,
            project_id=project_id
        )
        self.ideas[idea_id] = idea
        self.save_ideas()
        return idea

    def update_idea_status(self, idea_id: str, new_status: str) -> Optional[Idea]:
        """Actualiza el estado de una idea ('evaluating', 'accepted', 'discarded')."""
        idea = self.ideas.get(idea_id)
        if not idea:
            return None
        idea.status = new_status
        self.save_ideas()
        return idea

    def list_ideas(self, project_id: Optional[str] = None) -> List[Idea]:
        """Lista ideas opcionalmente filtradas por proyecto."""
        ideas = list(self.ideas.values())
        if project_id is not None:
            ideas = [i for i in ideas if i.project_id == project_id]
        return sorted(ideas, key=lambda i: i.id)

    # -------------------------------------------------------------------------
    # Métodos de Negocio: Backlog y Planificación
    # -------------------------------------------------------------------------
    def list_backlog_tasks(self, project_id: Optional[str] = None, pending_only: bool = True) -> List[Task]:
        """Devuelve las tareas registradas, filtrables por proyecto y estado pendiente."""
        tasks = list(self.tasks.values())
        if project_id is not None:
            tasks = [t for t in tasks if t.project_id == project_id]
        if pending_only:
            tasks = [t for t in tasks if t.is_pending]
        return sorted(tasks, key=lambda t: t.id)

    def assign_task_to_day(
        self,
        task_id: str,
        year: int,
        week_num: int,
        day_number: int
    ) -> bool:
        """Asigna una tarea existente al día especificado de una semana y persiste."""
        if task_id not in self.tasks:
            return False

        week = self.load_week(year, week_num)
        if not week:
            return False

        target_day: Optional[DaySchedule] = None
        for d in week.days:
            if d.day_number == day_number:
                target_day = d
                break

        if not target_day:
            return False

        if task_id not in target_day.task_ids:
            target_day.task_ids.append(task_id)
            self.save_week(week)
            return True

        return True

    def get_project_stats(self, project_id: str) -> Dict[str, Any]:
        """Calcula al vuelo estadísticas completas de tareas e ideas de un proyecto."""
        tasks = [t for t in self.tasks.values() if t.project_id == project_id]
        ideas = [i for i in self.ideas.values() if i.project_id == project_id]
        total = len(tasks)
        done = len([t for t in tasks if t.is_done])
        pending = len([t for t in tasks if t.is_pending])
        cancelled = len([t for t in tasks if t.is_cancelled])
        scheduled = self.get_scheduled_task_ids()
        backlog = len([t for t in tasks if t.is_pending and t.id not in scheduled])
        scheduled_count = pending - backlog
        active_total = total - cancelled
        completion_rate = round((done / active_total * 100), 1) if active_total > 0 else 0.0
        evaluating_ideas = len([i for i in ideas if i.status == "evaluating"])
        accepted_ideas = len([i for i in ideas if i.status == "accepted"])
        discarded_ideas = len([i for i in ideas if i.status == "discarded"])
        return {
            "total_tasks": total,
            "done_tasks": done,
            "pending_tasks": pending,
            "cancelled_tasks": cancelled,
            "backlog_tasks": backlog,
            "scheduled_tasks": scheduled_count,
            "completion_rate": completion_rate,
            "total_ideas": len(ideas),
            "evaluating_ideas": evaluating_ideas,
            "accepted_ideas": accepted_ideas,
            "discarded_ideas": discarded_ideas,
        }

    def get_all_projects_metrics(self) -> Dict[str, Any]:
        """Calcula un resumen consolidado de métricas para todos los proyectos y el backlog global."""
        projects = self.list_projects()
        project_metrics = {}
        for p in projects:
            project_metrics[p.id] = {
                "project": p,
                "stats": self.get_project_stats(p.id)
            }

        scheduled = self.get_scheduled_task_ids()
        all_backlog_tasks = [t for t in self.tasks.values() if t.is_pending and t.id not in scheduled]
        unassigned_backlog = [t for t in all_backlog_tasks if self.normalize_project_id(t.project_id) is None]

        total_tasks = len(self.tasks)
        total_done = len([t for t in self.tasks.values() if t.is_done])
        total_pending = len([t for t in self.tasks.values() if t.is_pending])
        total_cancelled = len([t for t in self.tasks.values() if t.is_cancelled])
        active_tasks = total_tasks - total_cancelled
        global_completion = round((total_done / active_tasks * 100), 1) if active_tasks > 0 else 0.0

        return {
            "projects": project_metrics,
            "total_projects": len(projects),
            "total_tasks": total_tasks,
            "total_done": total_done,
            "total_pending": total_pending,
            "total_cancelled": total_cancelled,
            "total_backlog": len(all_backlog_tasks),
            "unassigned_backlog": len(unassigned_backlog),
            "global_completion_rate": global_completion,
        }

    # -------------------------------------------------------------------------
    # Métodos de Ciclo de Vida y Arrastre (Rollover)
    # -------------------------------------------------------------------------
    def assign_topic_to_day(self, week: WeekSchedule, task_id: str, day_number: int) -> bool:
        """Asigna un topic semanal a un día concreto de la semana."""
        target_day = next((d for d in week.days if d.day_number == day_number), None)
        if not target_day:
            return False
        if task_id not in target_day.task_ids:
            target_day.task_ids.append(task_id)
            self.save_week(week)
        return True

    def rollover_day_tasks(self, week: WeekSchedule, current_day_number: int) -> int:
        """
        Arrastra tareas pendientes de días previos de la misma semana al día actual,
        eliminándolas del día anterior para que no queden duplicadas.
        PROTECCIÓN: No arrastra tareas automáticamente hacia días de guardia o intervención,
        ni arrastra tareas propias de una intervención hacia días regulares.
        Devuelve el número de tareas arrastradas.
        """
        current_day = next((d for d in week.days if d.day_number == current_day_number), None)
        if not current_day:
            return 0

        # Si el día actual es de intervención o guardia, NO recibir tareas automáticas
        if current_day.is_intervention:
            return 0

        # Encontrar el índice del día actual en la semana
        day_indices = {d.day_number: idx for idx, d in enumerate(week.days)}
        curr_idx = day_indices.get(current_day_number, -1)
        if curr_idx <= 0:
            return 0

        rolled_count = 0
        for i in range(curr_idx):
            prev_day = week.days[i]
            # Si el día previo fue de intervención/guardia, sus tareas son específicas de esa intervención y no se arrastran
            if prev_day.is_intervention:
                continue

            for tid in list(prev_day.task_ids):
                task = self.tasks.get(tid)
                if task and task.is_pending:
                    # Las reuniones y tareas recurrentes pertenecen a su día y no se arrastran a días posteriores
                    if task.is_meeting or task.is_recurring:
                        continue
                    prev_day.task_ids.remove(tid)
                    if tid not in current_day.task_ids:
                        current_day.task_ids.append(tid)
                    rolled_count += 1

        if rolled_count > 0:
            self.save_week(week)
        return rolled_count

    def add_day_to_week(
        self,
        week: WeekSchedule,
        day_number: int,
        location_emoji: str = "🛠️",
        location_note: Optional[str] = "Intervención"
    ) -> DaySchedule:
        """
        Añade un día adicional (ej: sábado o domingo de guardia/intervención) a la semana.
        Si el día ya existe, devuelve el DaySchedule existente.
        """
        existing = next((d for d in week.days if d.day_number == day_number), None)
        if existing:
            return existing

        new_day = DaySchedule(
            day_number=day_number,
            location_emoji=location_emoji,
            location_note=location_note,
            task_ids=[]
        )
        week.days.append(new_day)
        week.days.sort(key=lambda d: d.day_number)
        self.save_week(week)
        return new_day

    def get_scheduled_task_ids(self) -> Set[str]:
        """Devuelve el conjunto de todos los IDs de tareas asignados a alguna semana/día cargado."""
        scheduled: Set[str] = set()
        # Escanear archivos de semanas si existen
        if os.path.exists(self.weeks_dir):
            for fname in os.listdir(self.weeks_dir):
                if fname.endswith(".yaml"):
                    try:
                        wpath = os.path.join(self.weeks_dir, fname)
                        with open(wpath, "r", encoding="utf-8") as f:
                            data = yaml.safe_load(f)
                        if data:
                            for tid in data.get("week_task_ids", []):
                                scheduled.add(tid)
                            for tid in data.get("topics_task_ids", []):
                                scheduled.add(tid)
                            for d in data.get("days", []):
                                for tid in d.get("task_ids", []):
                                    scheduled.add(tid)
                    except Exception:
                        pass
        # Añadir las que estén en memoria
        for w in self.weeks.values():
            scheduled.update(w.week_task_ids)
            scheduled.update(w.topics_task_ids)
            for d in w.days:
                scheduled.update(d.task_ids)
        return scheduled

    def is_task_scheduled_in_other_weeks(self, task_id: str, exclude_year: int, exclude_week_num: int) -> bool:
        """Comprueba si una tarea está asignada a alguna semana distinta de la indicada."""
        target_filename = f"{exclude_year}-W{exclude_week_num:02d}.yaml"
        if os.path.exists(self.weeks_dir):
            for fname in os.listdir(self.weeks_dir):
                if fname.endswith(".yaml") and fname != target_filename:
                    try:
                        wpath = os.path.join(self.weeks_dir, fname)
                        with open(wpath, "r", encoding="utf-8") as f:
                            data = yaml.safe_load(f)
                        if data:
                            if task_id in data.get("week_task_ids", []):
                                return True
                            if task_id in data.get("topics_task_ids", []):
                                return True
                            for d in data.get("days", []):
                                if task_id in d.get("task_ids", []):
                                    return True
                    except Exception:
                        pass
        target_key = f"{exclude_year}-W{exclude_week_num:02d}"
        for key, w in self.weeks.items():
            if key != target_key:
                if task_id in w.week_task_ids or task_id in w.topics_task_ids:
                    return True
                for d in w.days:
                    if task_id in d.task_ids:
                        return True
        return False

    def rollover_week_to_new_week(
        self,
        prev_week: WeekSchedule,
        new_week: WeekSchedule,
        prev_prev_week: Optional[WeekSchedule] = None
    ) -> int:
        """
        Traspasa tareas pendientes de la semana anterior a Week Tasks de la nueva semana.
        Aplica la regla de 2 semanas: si una tarea ya estuvo en prev_prev_week o semanas
        anteriores, o nació hace >= 2 semanas y sigue pendiente, se desagenda (no pasa a new_week y queda en backlog).
        """
        two_weeks_old_ids: Set[str] = set()
        if prev_prev_week:
            two_weeks_old_ids.update(prev_prev_week.week_task_ids)
            two_weeks_old_ids.update(prev_prev_week.topics_task_ids)
            for d in prev_prev_week.days:
                two_weeks_old_ids.update(d.task_ids)

        # Incluir todas las semanas anteriores registradas en self.weeks (< prev_week)
        for w_key, w in self.weeks.items():
            if w.year < prev_week.year or (w.year == prev_week.year and w.week_number < prev_week.week_number):
                two_weeks_old_ids.update(w.week_task_ids)
                two_weeks_old_ids.update(w.topics_task_ids)
                for d in w.days:
                    two_weeks_old_ids.update(d.task_ids)

        pending_from_prev: List[str] = []
        # Revisar week_task_ids y topics_task_ids de la semana anterior
        for tid in list(prev_week.week_task_ids) + list(prev_week.topics_task_ids):
            task = self.tasks.get(tid)
            if task and task.is_pending and not task.is_meeting and not task.is_recurring and tid not in pending_from_prev:
                pending_from_prev.append(tid)

        # Revisar días
        for d in prev_week.days:
            for tid in d.task_ids:
                task = self.tasks.get(tid)
                if task and task.is_pending and not task.is_meeting and not task.is_recurring and tid not in pending_from_prev:
                    pending_from_prev.append(tid)

        rolled_count = 0
        for tid in pending_from_prev:
            task = self.tasks.get(tid)
            if not task:
                continue

            if self._is_task_expired_for_week(task, new_week, prev_prev_week=prev_prev_week):
                continue  # Pasa automáticamente a quedar en Backlog no agendado

            if tid not in new_week.week_task_ids:
                new_week.week_task_ids.append(tid)
                if tid not in new_week.topics_task_ids:
                    new_week.topics_task_ids.append(tid)
                rolled_count += 1

        if rolled_count > 0:
            self.save_week(new_week)
            log4brackets.log_rollover(prev_week.week_number, new_week.week_number, rolled_count)
        return rolled_count

    def _is_task_expired_for_week(
        self,
        task: Task,
        target_week: WeekSchedule,
        prev_prev_week: Optional[WeekSchedule] = None,
    ) -> bool:
        """Determina si una tarea pendiente ha superado su caducidad (por defecto 2 semanas; 0 = sin caducidad)."""
        ttl = 2 if task.rollover_ttl_weeks is None else int(task.rollover_ttl_weeks)
        if ttl <= 0:
            return False

        # Comprobar presencia en semanas con distancia >= ttl
        weeks_to_check = list(self.weeks.values())
        if prev_prev_week is not None:
            weeks_to_check.append(prev_prev_week)

        for w in weeks_to_check:
            week_diff = (target_week.year - w.year) * 52 + (target_week.week_number - w.week_number)
            if week_diff >= ttl:
                if task.id in w.week_task_ids or task.id in w.topics_task_ids or any(task.id in d.task_ids for d in w.days):
                    return True

        if task.created_at:
            try:
                dt = datetime.strptime(task.created_at, "%Y-%m-%d")
                iso_y, iso_w, _ = dt.isocalendar()
                if (target_week.year - iso_y) * 52 + (target_week.week_number - iso_w) >= ttl:
                    return True
            except Exception:
                pass

        return False

    def prune_tasks_older_than_two_weeks(self, week: WeekSchedule) -> int:
        """
        Revisa todas las tareas agendadas en la semana (en week_task_ids y en days).
        Si una tarea pendiente ha superado su caducidad (por defecto 2 semanas, configurable
        con `rollover_ttl_weeks`; 0 = nunca caduca), se desagenda de la semana para que
        quede preservada en el Backlog de su proyecto.
        Devuelve el número de tareas migradas al backlog.
        """
        pruned_count = 0

        # Comprobar week_task_ids
        for tid in list(week.week_task_ids):
            task = self.tasks.get(tid)
            if not task or not task.is_pending:
                continue

            if self._is_task_expired_for_week(task, week):
                week.week_task_ids.remove(tid)
                if tid in week.topics_task_ids:
                    week.topics_task_ids.remove(tid)
                pruned_count += 1
                log4brackets.log_task_backlogged(task.id, task.project_id, task.title)

        # Comprobar días
        for d in week.days:
            for tid in list(d.task_ids):
                task = self.tasks.get(tid)
                if not task or not task.is_pending:
                    continue

                if self._is_task_expired_for_week(task, week):
                    d.task_ids.remove(tid)
                    pruned_count += 1
                    log4brackets.log_task_backlogged(task.id, task.project_id, task.title)

        if pruned_count > 0:
            self.save_week(week)

        return pruned_count

    # ------------------------------------------------------------------
    # Eliminación segura de entidades estructurales (Semanas y Proyectos)
    # ------------------------------------------------------------------

    @staticmethod
    def _find_week_md_file(vault_root: Optional[str], year: int, week_num: int) -> Optional[str]:
        """Localiza el archivo Markdown [YYYY][MM]WeekXX.md en la raíz del vault."""
        if not vault_root or not os.path.isdir(vault_root):
            return None
        pattern = re.compile(rf"^\[{year}\]\[(\d{{2}})\]Week{week_num:02d}\.md$")
        for fname in sorted(os.listdir(vault_root)):
            if pattern.match(fname):
                return os.path.join(vault_root, fname)
        return None

    def analyze_week_deletion(
        self,
        year: int,
        week_num: int,
        vault_root: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Analiza el impacto de eliminar una semana antes de ejecutarla:
        - Detecta qué archivos (.yaml y .md) existen.
        - Clasifica tareas, topics y notas en exclusivos de esta semana vs compartidos con otras semanas.
        """
        if vault_root is None:
            vault_root = os.path.dirname(self.base_data_dir)

        week_key = f"{year}-W{week_num:02d}"
        yaml_path = self._get_week_path(year, week_num)
        yaml_exists = os.path.exists(yaml_path)
        md_path = self._find_week_md_file(vault_root, year, week_num)
        md_exists = bool(md_path and os.path.exists(md_path))

        target_week = self.load_week(year, week_num)
        target_tasks: Set[str] = set()
        target_topics: Set[str] = set()
        target_notes: Set[str] = set()
        if target_week:
            target_tasks.update(target_week.week_task_ids)
            target_tasks.update(target_week.topics_task_ids)
            for d in target_week.days:
                target_tasks.update(d.task_ids)
            target_topics.update(target_week.topic_ids)
            target_notes.update(target_week.note_ids)

        other_tasks: Set[str] = set()
        other_topics: Set[str] = set()
        other_notes: Set[str] = set()
        target_filename = f"{week_key}.yaml"
        if os.path.isdir(self.weeks_dir):
            for fname in os.listdir(self.weeks_dir):
                if not fname.endswith(".yaml") or fname == target_filename:
                    continue
                try:
                    with open(os.path.join(self.weeks_dir, fname), "r", encoding="utf-8") as f:
                        data = yaml.safe_load(f) or {}
                    other_tasks.update(data.get("week_task_ids", []) or [])
                    other_tasks.update(data.get("topics_task_ids", []) or [])
                    for d in (data.get("days", []) or []):
                        other_tasks.update(d.get("task_ids", []) or [])
                    other_topics.update(data.get("topic_ids", []) or [])
                    other_notes.update(data.get("note_ids", []) or [])
                except Exception:
                    pass

        exclusive_tasks = sorted(tid for tid in target_tasks if tid not in other_tasks and tid in self.tasks)
        shared_tasks = sorted(tid for tid in target_tasks if tid in other_tasks)
        exclusive_topics = sorted(tid for tid in target_topics if tid not in other_topics and tid in self.topics)
        shared_topics = sorted(tid for tid in target_topics if tid in other_topics)
        exclusive_notes = sorted(nid for nid in target_notes if nid not in other_notes and nid in self.notes)
        shared_notes = sorted(nid for nid in target_notes if nid in other_notes)

        return {
            "year": year,
            "week_number": week_num,
            "key": week_key,
            "yaml_exists": yaml_exists,
            "yaml_file": f"data/weeks/{target_filename}" if yaml_exists else None,
            "md_exists": md_exists,
            "md_file": os.path.basename(md_path) if md_exists and md_path else None,
            "exclusive_task_ids": exclusive_tasks,
            "shared_task_ids": shared_tasks,
            "exclusive_topic_ids": exclusive_topics,
            "shared_topic_ids": shared_topics,
            "exclusive_note_ids": exclusive_notes,
            "shared_note_ids": shared_notes,
            "exclusive_total": len(exclusive_tasks) + len(exclusive_topics) + len(exclusive_notes),
            "shared_total": len(shared_tasks) + len(shared_topics) + len(shared_notes),
        }

    def delete_week(
        self,
        year: int,
        week_num: int,
        delete_exclusive_entities: bool = False,
        vault_root: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Elimina limpiamente una semana: borra data/weeks/YYYY-WXX.yaml y [YYYY][MM]WeekXX.md.
        Si `delete_exclusive_entities=True`, elimina también las tareas, topics y notas que
        solo existían en esta semana sin tocar las compartidas con otras semanas.
        """
        if vault_root is None:
            vault_root = os.path.dirname(self.base_data_dir)

        preview = self.analyze_week_deletion(year, week_num, vault_root=vault_root)
        if not preview["yaml_exists"] and not preview["md_exists"]:
            raise ValueError(f"Semana {year}-W{week_num:02d} no encontrada")

        deleted_yaml = False
        deleted_md = False
        yaml_path = self._get_week_path(year, week_num)
        if os.path.exists(yaml_path):
            os.remove(yaml_path)
            deleted_yaml = True

        md_path = self._find_week_md_file(vault_root, year, week_num)
        if md_path and os.path.exists(md_path):
            os.remove(md_path)
            deleted_md = True

        week_key = f"{year}-W{week_num:02d}"
        self.weeks.pop(week_key, None)

        removed_tasks = 0
        removed_topics = 0
        removed_notes = 0
        if delete_exclusive_entities:
            for tid in preview["exclusive_task_ids"]:
                if tid in self.tasks:
                    del self.tasks[tid]
                    removed_tasks += 1
            for tid in preview["exclusive_topic_ids"]:
                if tid in self.topics:
                    del self.topics[tid]
                    removed_topics += 1
            for nid in preview["exclusive_note_ids"]:
                if nid in self.notes:
                    del self.notes[nid]
                    removed_notes += 1

            if removed_tasks > 0:
                self.save_tasks()
            if removed_topics > 0:
                self.save_topics()
            if removed_notes > 0:
                self.save_notes()

        return {
            "success": True,
            "year": year,
            "week_number": week_num,
            "key": week_key,
            "deleted_yaml": deleted_yaml,
            "deleted_md": deleted_md,
            "md_file": preview["md_file"],
            "removed_tasks": removed_tasks,
            "removed_topics": removed_topics,
            "removed_notes": removed_notes,
            "preserved_shared_total": preview["shared_total"],
        }

    def analyze_project_deletion(
        self,
        project_id: str,
        vault_root: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Analiza el impacto de eliminar un proyecto (entidades que se reasignarán a POR_ASIGNAR y .md)."""
        if vault_root is None:
            vault_root = os.path.dirname(self.base_data_dir)

        pid = self.normalize_project_id(project_id)
        if not pid:
            raise ValueError("Identificador de proyecto inválido")

        reserved = pid in {"GENERAL", "POR_ASIGNAR"}
        exists_in_table = pid in self.projects

        task_count = sum(1 for t in self.tasks.values() if self.normalize_project_id(t.project_id) == pid)
        topic_count = sum(1 for tp in self.topics.values() if self.normalize_project_id(tp.project_id) == pid)
        note_count = sum(1 for n in self.notes.values() if self.normalize_project_id(n.project_id) == pid)
        idea_count = sum(1 for i in self.ideas.values() if self.normalize_project_id(i.project_id) == pid)

        from generators.project_page_renderer import ProjectPageRenderer
        md_path = ProjectPageRenderer.get_project_page_path(vault_root, pid)
        md_exists = os.path.exists(md_path)

        return {
            "project_id": pid,
            "name": self.projects[pid].name if exists_in_table else pid,
            "exists": exists_in_table,
            "reserved": reserved,
            "md_exists": md_exists,
            "md_file": os.path.basename(md_path) if md_exists else None,
            "task_count": task_count,
            "topic_count": topic_count,
            "note_count": note_count,
            "idea_count": idea_count,
            "reassigned_total": task_count + topic_count + note_count + idea_count,
        }

    def delete_project(
        self,
        project_id: str,
        vault_root: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Elimina un proyecto de projects.yaml y su página [📋PROJECTS][ID]Main.md,
        reasignando sus tareas, topics, notas e ideas a POR_ASIGNAR para preservar el historial.
        """
        if vault_root is None:
            vault_root = os.path.dirname(self.base_data_dir)

        preview = self.analyze_project_deletion(project_id, vault_root=vault_root)
        pid = preview["project_id"]
        if preview["reserved"]:
            raise ValueError(f"El proyecto del sistema '{pid}' no se puede eliminar")
        if not preview["exists"] and not preview["md_exists"] and preview["reassigned_total"] == 0:
            raise ValueError(f"Proyecto '{pid}' no encontrado")

        reassigned_tasks = 0
        for t in self.tasks.values():
            if self.normalize_project_id(t.project_id) == pid:
                t.project_id = "POR_ASIGNAR"
                reassigned_tasks += 1

        reassigned_topics = 0
        for tp in self.topics.values():
            if self.normalize_project_id(tp.project_id) == pid:
                tp.project_id = "POR_ASIGNAR"
                reassigned_topics += 1

        reassigned_notes = 0
        for n in self.notes.values():
            if self.normalize_project_id(n.project_id) == pid:
                n.project_id = "POR_ASIGNAR"
                reassigned_notes += 1

        reassigned_ideas = 0
        for i in self.ideas.values():
            if self.normalize_project_id(i.project_id) == pid:
                i.project_id = "POR_ASIGNAR"
                reassigned_ideas += 1

        if reassigned_tasks > 0:
            self.save_tasks()
        if reassigned_topics > 0:
            self.save_topics()
        if reassigned_notes > 0:
            self.save_notes()
        if reassigned_ideas > 0:
            self.save_ideas()

        removed_from_table = False
        if pid in self.projects:
            del self.projects[pid]
            self.save_projects()
            removed_from_table = True

        deleted_md = False
        from generators.project_page_renderer import ProjectPageRenderer
        md_path = ProjectPageRenderer.get_project_page_path(vault_root, pid)
        if os.path.exists(md_path):
            os.remove(md_path)
            deleted_md = True

        return {
            "success": True,
            "project_id": pid,
            "removed_from_table": removed_from_table,
            "deleted_md": deleted_md,
            "md_file": os.path.basename(md_path) if deleted_md else None,
            "reassigned_tasks": reassigned_tasks,
            "reassigned_topics": reassigned_topics,
            "reassigned_notes": reassigned_notes,
            "reassigned_ideas": reassigned_ideas,
        }



