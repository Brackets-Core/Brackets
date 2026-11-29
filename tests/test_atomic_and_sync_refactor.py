#!/usr/bin/env python3
"""
Tests unitarios para escritura atómica de YAML en EntityManager,
refactor de _reconcile_all_days / _reconcile_single_day_task en MarkdownSyncService
y normalización de project_id (POR_ASIGNAR) en EntityManager y BitacoraRenderer.
"""

import os
import shutil
import tempfile
import unittest
from unittest.mock import patch

from models.entities import WeekSchedule, DaySchedule, Task, Note
from managers.entity_manager import EntityManager
from managers.markdown_sync_service import MarkdownSyncService
from generators.bitacora_renderer import BitacoraRenderer


def _find_tmp_files(root_dir: str) -> list[str]:
    """Recorre recursivamente un directorio y devuelve cualquier archivo .tmp residual."""
    found = []
    for dirpath, _, filenames in os.walk(root_dir):
        for fname in filenames:
            if fname.endswith(".tmp"):
                found.append(os.path.join(dirpath, fname))
    return found


class TestAtomicYamlPersistence(unittest.TestCase):
    """Verifica escritura atómica YAML, preservación UTF-8/emojis y limpieza ante fallos."""

    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp()
        self.data_dir = os.path.join(self.tmp_dir, "data")
        self.manager = EntityManager(self.data_dir)

    def tearDown(self):
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def test_all_save_methods_atomic_utf8_and_no_tmp_files(self):
        """Todas las operaciones save_* persisten UTF-8/emojis sin dejar archivos .tmp."""
        self.manager.ensure_project("CORE_APP", name="Núcleo 🚀", description="Descripción con ñ y acentos")
        topic = self.manager.create_topic(title="Migración 🎯 crítica", project_id="CORE_APP")
        rec = self.manager.create_recurring_task(
            title="Daily 🫱🏼‍🫲🏽 equipo",
            recurrence_type="weekly_days",
            days_of_week=[0, 2],
            project_id="CORE_APP",
            task_type="meeting",
        )
        week = WeekSchedule(
            year=2026,
            month=11,
            week_number=47,
            days=[DaySchedule(day_number=16, location_emoji="🏠", location_note="Remoto 🌦️")],
            topic_ids=[topic.id],
        )
        self.manager.save_week(week)

        task = self.manager.create_task(
            title="Desplegar versión 🚀 con UTF-8 áéíóú",
            project_id="CORE_APP",
            year=2026,
            week_num=47,
            day_number=16,
            description="Subtarea 1 ✅\nSubtarea 2 🔧",
        )
        note = self.manager.add_note(
            title="Notas técnicas 📝",
            content=["Detalle con emoji 🔥 y ñ"],
            year=2026,
            week_num=47,
            project_id="CORE_APP",
        )
        idea = self.manager.create_idea(
            title="Automatizar pruebas 🧠",
            content=["Cobertura 100% ✅"],
            project_id="CORE_APP",
        )
        self.manager.ensure_definition("[🎫PROJ-42]", "https://jira.example.com/browse/PROJ-42", title="PROJ-42")
        self.manager.ensure_person("@AnaLópez", name="Ana López")

        # Invocar explícitamente save_all y save_people para cubrir todos los save_*
        self.manager.save_all()
        self.manager.save_people()

        # Cero archivos temporales residuales en todo data/
        self.assertEqual(_find_tmp_files(self.data_dir), [])

        # Recargar desde disco en un EntityManager nuevo y comprobar integridad UTF-8
        reloaded = EntityManager(self.data_dir)
        self.assertEqual(reloaded.projects["CORE_APP"].name, "Núcleo 🚀")
        self.assertEqual(reloaded.topics[topic.id].title, "Migración 🎯 crítica")
        self.assertEqual(reloaded.recurring_tasks[rec.id].title, "Daily 🫱🏼‍🫲🏽 equipo")
        self.assertEqual(reloaded.tasks[task.id].title, "Desplegar versión 🚀 con UTF-8 áéíóú")
        self.assertEqual(reloaded.tasks[task.id].description, "Subtarea 1 ✅\nSubtarea 2 🔧")
        self.assertEqual(reloaded.notes[note.id].content, ["Detalle con emoji 🔥 y ñ"])
        self.assertEqual(reloaded.ideas[idea.id].title, "Automatizar pruebas 🧠")
        self.assertIn("[🎫PROJ-42]", reloaded.definitions)
        self.assertIn("@AnaLópez", reloaded.people)

        reloaded_week = reloaded.load_week(2026, 47)
        self.assertIsNotNone(reloaded_week)
        self.assertEqual(reloaded_week.days[0].location_emoji, "🏠")
        self.assertEqual(reloaded_week.days[0].location_note, "Remoto 🌦️")

    def test_atomic_write_cleans_up_tmp_and_preserves_original_on_error(self):
        """Si ocurre un fallo al serializar o reemplazar, el original queda intacto y sin .tmp."""
        target = self.manager._get_path("tasks")
        self.manager.create_task(title="Tarea original intacta 🛡️")
        with open(target, "r", encoding="utf-8") as f:
            original_content = f.read()

        # Simular fallo en yaml.dump
        with patch("managers.entity_manager.yaml.dump", side_effect=RuntimeError("disk full")):
            with self.assertRaises(RuntimeError):
                self.manager._atomic_write_yaml(target, {"tasks": []})

        self.assertEqual(_find_tmp_files(self.data_dir), [])
        with open(target, "r", encoding="utf-8") as f:
            self.assertEqual(f.read(), original_content)

        # Simular fallo en os.replace
        with patch("managers.entity_manager.os.replace", side_effect=OSError("replace failed")):
            with self.assertRaises(OSError):
                self.manager._atomic_write_yaml(target, {"tasks": []})

        self.assertEqual(_find_tmp_files(self.data_dir), [])
        with open(target, "r", encoding="utf-8") as f:
            self.assertEqual(f.read(), original_content)

    def test_unassigned_backlog_uses_normalize_project_id(self):
        """get_all_projects_metrics clasifica None, '', y 'POR_ASIGNAR' como sin asignar."""
        t_none = self.manager.create_task(title="Sin proyecto None", project_id=None)
        t_empty = self.manager.create_task(title="Sin proyecto vacío", project_id="")
        t_legacy = Task(id="TSK-9001", title="Legacy POR_ASIGNAR", status="pending", project_id="POR_ASIGNAR")
        t_legacy_lower = Task(id="TSK-9002", title="Legacy espacios", status="pending", project_id=" por_asignar ")
        self.manager.tasks[t_legacy.id] = t_legacy
        self.manager.tasks[t_legacy_lower.id] = t_legacy_lower
        t_assigned = self.manager.create_task(title="Asignada", project_id="ALPHA")

        metrics = self.manager.get_all_projects_metrics()
        self.assertEqual(metrics["total_backlog"], 5)
        self.assertEqual(metrics["unassigned_backlog"], 4)
        self.assertIsNotNone(t_none)
        self.assertIsNotNone(t_empty)
        self.assertIsNotNone(t_assigned)

    def test_renderer_ignores_por_asignar_via_normalize_project_id(self):
        """BitacoraRenderer omite prefijos/tags cuando project_id normaliza a None y normaliza los válidos."""
        week = WeekSchedule(
            year=2026,
            month=11,
            week_number=47,
            days=[DaySchedule(day_number=16, location_emoji="🏠", task_ids=[])],
        )
        t_unassigned = Task(id="TSK-001", title="Tarea suelta", project_id=" por_asignar ")
        t_valid = Task(id="TSK-002", title="Tarea asignada", project_id="my proj")
        self.manager.tasks[t_unassigned.id] = t_unassigned
        self.manager.tasks[t_valid.id] = t_valid
        week.days[0].task_ids = [t_unassigned.id, t_valid.id]

        n_unassigned = Note(id="NOTE-001", title="Nota suelta", content=["Item 1"], project_id="POR_ASIGNAR")
        n_valid = Note(id="NOTE-002", title="Nota proyecto", content=["Item 2"], project_id="my proj")
        self.manager.notes[n_unassigned.id] = n_unassigned
        self.manager.notes[n_valid.id] = n_valid
        week.note_ids = [n_unassigned.id, n_valid.id]

        rendered = BitacoraRenderer.render_week(week, self.manager)
        self.assertNotIn("POR_ASIGNAR", rendered)
        self.assertNotIn("por_asignar", rendered)
        self.assertIn("  - [ ] Tarea suelta\n", rendered)
        self.assertIn("  - [ ] Tarea asignada #[MY_PROJ]\n", rendered)
        self.assertIn("- ### Nota suelta\n", rendered)
        self.assertIn("- ### [MY_PROJ] Nota proyecto\n", rendered)


class TestReconcileAllDaysRefactor(unittest.TestCase):
    """Valida que pending, done y cancelled compartan el mismo comportamiento en _reconcile_all_days."""

    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp()
        self.data_dir = os.path.join(self.tmp_dir, "data")
        self.manager = EntityManager(self.data_dir)
        self.sync_service = MarkdownSyncService(self.manager, self.tmp_dir)
        self.week = WeekSchedule(
            year=2026,
            month=11,
            week_number=47,
            days=[
                DaySchedule(day_number=16, location_emoji="🏠", task_ids=[]),
                DaySchedule(day_number=17, location_emoji="🚗", task_ids=[]),
            ],
        )
        self.manager.save_week(self.week)
        self.md_path = os.path.join(self.tmp_dir, "[2026][11]Week47.md")

    def tearDown(self):
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def _write_and_sync(self, md_content: str) -> WeekSchedule:
        with open(self.md_path, "w", encoding="utf-8") as f:
            f.write(md_content)
        ok = self.sync_service.sync_week_from_markdown(self.md_path, 2026, 47)
        self.assertTrue(ok)
        return self.manager.load_week(2026, 47)

    def test_pending_done_cancelled_handle_descriptions_subtasks_and_project_tags_identically(self):
        """Pending, done y cancelled preservan descripciones, subtareas y tags #[PROJ] por igual."""
        md = """# 🗓️Week 47

## 🎯Topics
  - 

## 📋Week Tasks
  - [ ] 

## 📝Notes
  - 

## 🏠16
  - [ ] Tarea Pendiente #[ALPHA]
    - Descripción pendiente
    - [ ] Subtarea pendiente A
  - [x] Tarea Completada #[BETA]
    - Descripción completada
    - [x] Subtarea completada B
  - [ ] ~~Tarea Cancelada #[GAMMA]~~
    - Motivo de cancelación
    - [ ] Subtarea descartada C

## 🚗17
  - 

## Definiciones
<!-- Definiciones -->
"""
        week = self._write_and_sync(md)
        day16 = next(d for d in week.days if d.day_number == 16)
        tasks = [self.manager.tasks[tid] for tid in day16.task_ids]
        by_status = {t.status: t for t in tasks}

        self.assertEqual(set(by_status.keys()), {"pending", "done", "cancelled"})

        t_pending = by_status["pending"]
        self.assertEqual(t_pending.project_id, "ALPHA")
        self.assertEqual(t_pending.description, "Descripción pendiente\n[ ] Subtarea pendiente A")
        self.assertIsNone(t_pending.completed_at)

        t_done = by_status["done"]
        self.assertEqual(t_done.project_id, "BETA")
        self.assertEqual(t_done.description, "Descripción completada\n[x] Subtarea completada B")
        self.assertIsNotNone(t_done.completed_at)

        t_cancelled = by_status["cancelled"]
        self.assertEqual(t_cancelled.project_id, "GAMMA")
        self.assertEqual(t_cancelled.description, "Motivo de cancelación\n[ ] Subtarea descartada C")
        self.assertNotIn("~~", t_cancelled.title)
        self.assertIsNone(t_cancelled.completed_at)

        # Todos los proyectos fueron dados de alta automáticamente
        for pid in ("ALPHA", "BETA", "GAMMA"):
            self.assertIn(pid, self.manager.projects)

        # Orden garantizado: pending -> done -> cancelled
        self.assertEqual([t.status for t in tasks], ["pending", "done", "cancelled"])

    def test_existing_tasks_with_por_asignar_inherit_project_tag_across_all_statuses(self):
        """Tareas existentes con project_id='POR_ASIGNAR' heredan #[PROJ] en pending, done y cancelled."""
        t1 = Task(id="TSK-0101", title="Existente Uno", status="pending", project_id="POR_ASIGNAR")
        t2 = Task(id="TSK-0102", title="Existente Dos", status="pending", project_id="POR_ASIGNAR")
        t3 = Task(id="TSK-0103", title="Existente Tres", status="done", completed_at="2026-11-15", project_id="POR_ASIGNAR")
        for t in (t1, t2, t3):
            self.manager.tasks[t.id] = t
        self.week.days[0].task_ids = [t1.id, t2.id, t3.id]
        self.manager.save_tasks()
        self.manager.save_week(self.week)

        md = """# 🗓️Week 47

## 🏠16
  - [ ] Existente Tres #[PROJ_REOPEN]
    - Reabierta con detalle
  - [x] Existente Uno #[PROJ_DONE]
    - Cerrada con detalle
  - [ ] ~~Existente Dos #[PROJ_CANCEL]~~
    - Cancelada con detalle

## 🚗17
  - 
"""
        self._write_and_sync(md)

        # No se crearon tareas duplicadas
        self.assertEqual(len(self.manager.tasks), 3)

        self.assertEqual(self.manager.tasks["TSK-0101"].status, "done")
        self.assertEqual(self.manager.tasks["TSK-0101"].project_id, "PROJ_DONE")
        self.assertEqual(self.manager.tasks["TSK-0101"].description, "Cerrada con detalle")
        self.assertIsNotNone(self.manager.tasks["TSK-0101"].completed_at)

        self.assertEqual(self.manager.tasks["TSK-0102"].status, "cancelled")
        self.assertEqual(self.manager.tasks["TSK-0102"].project_id, "PROJ_CANCEL")
        self.assertEqual(self.manager.tasks["TSK-0102"].description, "Cancelada con detalle")
        self.assertIsNone(self.manager.tasks["TSK-0102"].completed_at)

        # Existente Tres pasó de done -> pending: limpia completed_at y hereda proyecto
        self.assertEqual(self.manager.tasks["TSK-0103"].status, "pending")
        self.assertEqual(self.manager.tasks["TSK-0103"].project_id, "PROJ_REOPEN")
        self.assertEqual(self.manager.tasks["TSK-0103"].description, "Reabierta con detalle")
        self.assertIsNone(self.manager.tasks["TSK-0103"].completed_at)

    def test_recurring_tasks_inherit_type_and_project_across_pending_done_cancelled(self):
        """Instancias de tareas recurrentes heredan recurring_id, task_type y project_id en los 3 estados."""
        rec = self.manager.create_recurring_task(
            title="Sync Arquitectura",
            recurrence_type="weekly_days",
            days_of_week=[0, 1],
            project_id="ARCH",
            task_type="meeting",
        )
        # Crear una instancia previa en día 16 con POR_ASIGNAR para verificar herencia en rama matched_task
        existing_inst = Task(
            id="TSK-0200",
            title="Sync Arquitectura",
            status="pending",
            project_id="POR_ASIGNAR",
            recurring_id=rec.id,
            task_type="task",
        )
        self.manager.tasks[existing_inst.id] = existing_inst
        self.week.days[0].task_ids = [existing_inst.id]
        self.manager.save_tasks()
        self.manager.save_week(self.week)

        md = """# 🗓️Week 47

## 🏠16
  - [x] Sync Arquitectura
    - Acordado ADR-07

## 🚗17
  - [ ] ~~Sync Arquitectura~~
    - Cancelada por festivo
"""
        week = self._write_and_sync(md)
        day16 = next(d for d in week.days if d.day_number == 16)
        day17 = next(d for d in week.days if d.day_number == 17)

        self.assertEqual(len(day16.task_ids), 1)
        self.assertEqual(len(day17.task_ids), 1)
        self.assertNotEqual(day16.task_ids[0], day17.task_ids[0])

        t_day16 = self.manager.tasks[day16.task_ids[0]]
        self.assertEqual(t_day16.id, "TSK-0200")
        self.assertEqual(t_day16.status, "done")
        self.assertEqual(t_day16.recurring_id, rec.id)
        self.assertEqual(t_day16.task_type, "meeting")
        self.assertEqual(t_day16.project_id, "ARCH")
        self.assertEqual(t_day16.description, "Acordado ADR-07")

        t_day17 = self.manager.tasks[day17.task_ids[0]]
        self.assertEqual(t_day17.status, "cancelled")
        self.assertEqual(t_day17.recurring_id, rec.id)
        self.assertEqual(t_day17.task_type, "meeting")
        self.assertEqual(t_day17.project_id, "ARCH")
        self.assertEqual(t_day17.description, "Cancelada por festivo")

    def test_same_day_duplicate_title_prefers_done_or_cancelled_over_pending(self):
        """Si el mismo título aparece como pending y done/cancelled en el mismo día, prevalece done/cancelled."""
        md = """# 🗓️Week 47

## 🏠16
  - [ ] Despliegue API
  - [x] Despliegue API
  - [ ] Reunión Extra
  - [ ] ~~Reunión Extra~~

## 🚗17
  - 
"""
        week = self._write_and_sync(md)
        day16 = next(d for d in week.days if d.day_number == 16)
        tasks = {self.manager.tasks[tid].title: self.manager.tasks[tid] for tid in day16.task_ids}

        self.assertEqual(len(day16.task_ids), 2)
        self.assertEqual(tasks["Despliegue API"].status, "done")
        self.assertEqual(tasks["Reunión Extra"].status, "cancelled")


if __name__ == "__main__":
    unittest.main()
