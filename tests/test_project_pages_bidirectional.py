#!/usr/bin/env python3
"""
Tests unitarios para Renderizado y Sincronización Bidireccional de Páginas de Proyecto.
"""

import os
import shutil
import tempfile
import unittest
import yaml

from generators.bitacora_renderer import BitacoraRenderer
from generators.project_page_renderer import DEFAULT_PROJECT_PAGE_PATTERN, ProjectPageRenderer
from managers.entity_manager import EntityManager
from managers.project_page_sync_service import ProjectPageSyncService
from models.entities import DaySchedule, Project, WeekSchedule


class TestProjectPagesBidirectional(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp()
        self.data_dir = os.path.join(self.tmp_dir, "data")
        self.manager = EntityManager(self.data_dir)

        # Registrar proyecto principal PROJ_A
        self.manager.projects["PROJ_A"] = Project(
            id="PROJ_A",
            name="Proyecto Alpha",
            description="Migración core del motor",
            status="active",
        )
        self.manager.save_projects()

        # Crear semana base y persistir
        self.week = WeekSchedule(
            year=2026,
            month=11,
            week_number=48,
            days=[
                DaySchedule(day_number=23, location_emoji="🏠", location_note=None, task_ids=[]),
                DaySchedule(day_number=24, location_emoji="🚗", location_note=None, task_ids=[]),
            ],
            topic_ids=[],
            week_task_ids=[],
            note_ids=[],
        )
        self.manager.save_week(self.week)

        # Topic y Nota del proyecto
        self.topic = self.manager.create_topic(
            title="Definir arquitectura modular",
            project_id="PROJ_A",
            year=2026,
            week_num=48,
        )
        self.note = self.manager.add_note(
            title="Decisiones técnicas",
            content=["Usar YAML-first", "Evitar duplicidad"],
            year=2026,
            week_num=48,
            project_id="PROJ_A",
        )

        # Tarea en curso (asignada a un día de la semana) con subtareas y tiempo Pomodoro
        self.active_task = self.manager.create_task(
            title="Implementar endpoint principal",
            project_id="PROJ_A",
            year=2026,
            week_num=48,
            day_number=23,
            description="[ ] Diseñar contrato\n[x] Crear skeleton",
        )
        self.manager.log_task_time(self.active_task.id, 50)

        # Tarea de backlog (no asignada a ninguna semana)
        self.backlog_task = self.manager.create_task(
            title="Documentar guía de despliegue",
            project_id="PROJ_A",
        )

        # Tarea completada en el histórico
        self.done_task = self.manager.create_task(
            title="Configurar repositorio",
            status="done",
            project_id="PROJ_A",
            completed_at="2026-11-20",
            description="Validado en CI",
        )
        self.manager.log_task_time(self.done_task.id, 25)

        # Recargar semana y generar bitácora semanal inicial
        self.week = self.manager.load_week(2026, 48, reload=True)
        self.week_md_path = os.path.join(self.tmp_dir, "[2026][11]Week48.md")
        BitacoraRenderer.render_and_save_week(self.week, self.manager, self.week_md_path)

        self.sync_service = ProjectPageSyncService(self.manager, self.tmp_dir)

    def tearDown(self):
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def test_render_project_page_default_path_and_sections(self):
        """Verifica que se renderiza `[📋PROJECTS][PROJ_A]Main.md` con métricas y todas sus secciones."""
        expected_path = os.path.join(self.tmp_dir, DEFAULT_PROJECT_PAGE_PATTERN.format(project_id="PROJ_A"))
        rendered_path = ProjectPageRenderer.render_and_save_project(self.tmp_dir, "PROJ_A", self.manager)

        self.assertEqual(os.path.abspath(rendered_path), os.path.abspath(expected_path))
        self.assertTrue(os.path.exists(rendered_path))

        with open(rendered_path, "r", encoding="utf-8") as f:
            content = f.read()

        self.assertIn("# 📁 PROJ_A — Proyecto Alpha", content)
        self.assertIn("> Estado: active", content)
        self.assertIn("> Descripción: Migración core del motor", content)
        self.assertIn("> Progreso: 33.3% (1/3) | Backlog: 1 | 🍅 75 min", content)
        self.assertIn("## 🎯 Topics\n- Definir arquitectura modular", content)
        self.assertIn("## ⏳ Tareas en Curso\n  - [ ] Implementar endpoint principal", content)
        self.assertIn("    - [ ] Diseñar contrato\n    - [x] Crear skeleton", content)
        self.assertIn("## 🗂️ Backlog\n  - [ ] Documentar guía de despliegue", content)
        self.assertIn("## 📝 Notas\n- ### Decisiones técnicas\n  - Usar YAML-first\n  - Evitar duplicidad", content)
        self.assertIn("## ✅ Histórico Completadas\n  - [x] Configurar repositorio (2026-11-20)\n    - Validado en CI", content)
        self.assertIn("## 📖 Documentación", content)
        # No debe redundar #[PROJ_A] en las líneas de tarea de la propia página del proyecto
        self.assertNotIn("#[PROJ_A]", content)

    def test_custom_project_page_pattern_from_config(self):
        """Verifica que `paths.project_page_pattern` en data/config.yaml personaliza la ruta."""
        config_path = os.path.join(self.data_dir, "config.yaml")
        with open(config_path, "w", encoding="utf-8") as f:
            yaml.safe_dump({"paths": {"project_page_pattern": "projects/{project_id}_Main.md"}}, f)

        resolved = ProjectPageRenderer.get_project_page_path(self.tmp_dir, "proj_a")
        self.assertEqual(os.path.abspath(resolved), os.path.abspath(os.path.join(self.tmp_dir, "projects", "PROJ_A_Main.md")))

    def test_preserve_freeform_documentation_on_rerender_and_sync(self):
        """Verifica que el contenido escrito bajo `## 📖 Documentación` se preserva intacto."""
        proj_path = ProjectPageRenderer.render_and_save_project(self.tmp_dir, "PROJ_A", self.manager)
        with open(proj_path, "r", encoding="utf-8") as f:
            content = f.read()

        custom_doc = (
            "### Arquitectura de referencia\n"
            "Este bloque fue escrito manualmente por el usuario.\n\n"
            "- Enlace interno: `docs/arch.md`\n"
            "- Contacto: @EquipoCore"
        )
        updated = content.replace(
            "<!-- Documentación libre del proyecto (preservada al sincronizar) -->",
            custom_doc,
        )
        with open(proj_path, "w", encoding="utf-8") as f:
            f.write(updated)

        result = self.sync_service.sync_project_from_markdown("PROJ_A")
        self.assertEqual(result["project_id"], "PROJ_A")

        with open(proj_path, "r", encoding="utf-8") as f:
            after_sync = f.read()

        self.assertIn(custom_doc, after_sync)

    def test_toggle_task_in_project_md_updates_yaml_and_propagates_to_weekly_md(self):
        """Marcar `[x]` en la página del proyecto actualiza tasks.yaml y re-renderiza la bitácora semanal afectada."""
        proj_path = ProjectPageRenderer.render_and_save_project(self.tmp_dir, "PROJ_A", self.manager)
        with open(proj_path, "r", encoding="utf-8") as f:
            content = f.read()

        # Simular edición manual: marcar la tarea en curso como completada
        modified = content.replace(
            "- [ ] Implementar endpoint principal",
            "- [x] Implementar endpoint principal",
        )
        with open(proj_path, "w", encoding="utf-8") as f:
            f.write(modified)

        # Usar un EntityManager recién cargado para confirmar que descubre data/weeks/*.yaml en disco
        fresh_manager = EntityManager(self.data_dir)
        fresh_sync = ProjectPageSyncService(fresh_manager, self.tmp_dir)
        result = fresh_sync.sync_project_from_markdown("PROJ_A")

        self.assertEqual(result["tasks_updated"], 1)
        self.assertEqual(result["weeks_rerendered"], 1)

        # Verificar YAML actualizado
        reloaded_manager = EntityManager(self.data_dir)
        updated_task = reloaded_manager.tasks[self.active_task.id]
        self.assertEqual(updated_task.status, "done")
        self.assertIsNotNone(updated_task.completed_at)

        # Verificar propagación a la bitácora semanal .md
        with open(self.week_md_path, "r", encoding="utf-8") as f:
            week_md = f.read()
        self.assertIn("- [x] Implementar endpoint principal #[PROJ_A]", week_md)

        # Verificar que en la página de proyecto pasó a Histórico Completadas
        with open(proj_path, "r", encoding="utf-8") as f:
            proj_md_after = f.read()
        hist_section = proj_md_after.split("## ✅ Histórico Completadas")[1]
        self.assertIn("- [x] Implementar endpoint principal", hist_section)

    def test_add_new_task_in_project_md_creates_backlog_task(self):
        """Añadir `- [ ] Nuevo hito` en la página del proyecto crea una tarea en Backlog."""
        proj_path = ProjectPageRenderer.render_and_save_project(self.tmp_dir, "PROJ_A", self.manager)
        with open(proj_path, "r", encoding="utf-8") as f:
            content = f.read()

        modified = content.replace(
            "## 🗂️ Backlog\n  - [ ] Documentar guía de despliegue",
            "## 🗂️ Backlog\n  - [ ] Documentar guía de despliegue\n- [ ] Nuevo hito",
        )
        with open(proj_path, "w", encoding="utf-8") as f:
            f.write(modified)

        result = self.sync_service.sync_project_from_markdown("PROJ_A")
        self.assertEqual(result["tasks_created"], 1)

        created = [t for t in self.manager.tasks.values() if t.title == "Nuevo hito"]
        self.assertEqual(len(created), 1)
        new_task = created[0]
        self.assertEqual(new_task.project_id, "PROJ_A")
        self.assertEqual(new_task.status, "pending")
        self.assertNotIn(new_task.id, self.manager.get_scheduled_task_ids())

        with open(proj_path, "r", encoding="utf-8") as f:
            proj_md_after = f.read()
        backlog_section = proj_md_after.split("## 🗂️ Backlog")[1].split("## 📝 Notas")[0]
        self.assertIn("- [ ] Nuevo hito", backlog_section)

    def test_subtask_checkbox_preservation_and_sync(self):
        """Verifica que marcar subtareas `[ ]` / `[x]` se sincroniza en description y se preserva al re-renderizar."""
        proj_path = ProjectPageRenderer.render_and_save_project(self.tmp_dir, "PROJ_A", self.manager)
        with open(proj_path, "r", encoding="utf-8") as f:
            content = f.read()

        # Marcar la primera subtarea de `Implementar endpoint principal` y añadir una nueva tarea con subtareas
        modified = content.replace("    - [ ] Diseñar contrato", "    - [x] Diseñar contrato")
        modified = modified.replace(
            "## 🗂️ Backlog\n  - [ ] Documentar guía de despliegue",
            "## 🗂️ Backlog\n  - [ ] Documentar guía de despliegue\n- [ ] Validar seguridad\n  - [ ] Revisar permisos\n  - [x] Auditar tokens",
        )
        with open(proj_path, "w", encoding="utf-8") as f:
            f.write(modified)

        result = self.sync_service.sync_project_from_markdown("PROJ_A")
        self.assertEqual(result["tasks_updated"], 1)
        self.assertEqual(result["tasks_created"], 1)
        self.assertEqual(result["weeks_rerendered"], 1)

        updated_parent = self.manager.tasks[self.active_task.id]
        self.assertEqual(updated_parent.description, "[x] Diseñar contrato\n[x] Crear skeleton")

        sec_task = next(t for t in self.manager.tasks.values() if t.title == "Validar seguridad")
        self.assertEqual(sec_task.description, "[ ] Revisar permisos\n[x] Auditar tokens")

        with open(proj_path, "r", encoding="utf-8") as f:
            proj_md_after = f.read()
        self.assertIn("    - [x] Diseñar contrato\n    - [x] Crear skeleton", proj_md_after)
        self.assertIn("    - [ ] Revisar permisos\n    - [x] Auditar tokens", proj_md_after)

        with open(self.week_md_path, "r", encoding="utf-8") as f:
            week_md = f.read()
        self.assertIn("    - [x] Diseñar contrato\n    - [x] Crear skeleton", week_md)

    def test_sync_and_render_all_projects_includes_active_inactive_resolved_and_skips_por_asignar(self):
        """Verifica que `sync_and_render_all_projects` genera archivos para active, inactive y resolved, omitiendo POR_ASIGNAR."""
        self.manager.projects["PROJ_INACT"] = Project(
            id="PROJ_INACT",
            name="Proyecto Pausado",
            status="inactive",
        )
        self.manager.projects["PROJ_RES"] = Project(
            id="PROJ_RES",
            name="Proyecto Cerrado",
            status="resolved",
        )
        self.manager.projects["POR_ASIGNAR"] = Project(
            id="POR_ASIGNAR",
            name="Por Asignar",
            status="active",
        )
        self.manager.save_projects()

        summary = self.sync_service.sync_and_render_all_projects()
        self.assertEqual(summary["total_projects"], 3)
        self.assertEqual(
            set(summary["files"]),
            {
                "[📋PROJECTS][PROJ_A]Main.md",
                "[📋PROJECTS][PROJ_INACT]Main.md",
                "[📋PROJECTS][PROJ_RES]Main.md",
            },
        )
        for fname in summary["files"]:
            self.assertTrue(os.path.exists(os.path.join(self.tmp_dir, fname)))
        self.assertFalse(os.path.exists(os.path.join(self.tmp_dir, "[📋PROJECTS][POR_ASIGNAR]Main.md")))

    def test_sync_metadata_reopen_and_cancel_task(self):
        """Verifica actualización de Estado/Descripción, reapertura desde Histórico y cancelación."""
        proj_path = ProjectPageRenderer.render_and_save_project(self.tmp_dir, "PROJ_A", self.manager)
        with open(proj_path, "r", encoding="utf-8") as f:
            content = f.read()

        modified = content.replace("> Estado: active", "> Estado: inactivo")
        modified = modified.replace("> Descripción: Migración core del motor", "> Descripción: Fase 2 en pausa")
        modified = modified.replace(
            "  - [x] Configurar repositorio (2026-11-20)",
            "  - [ ] Configurar repositorio (2026-11-20)",
        )
        modified = modified.replace(
            "  - [ ] Documentar guía de despliegue",
            "  - [ ] ~~Documentar guía de despliegue~~",
        )
        with open(proj_path, "w", encoding="utf-8") as f:
            f.write(modified)

        result = self.sync_service.sync_project_from_markdown("PROJ_A")
        self.assertEqual(result["tasks_updated"], 2)

        proj = self.manager.projects["PROJ_A"]
        self.assertEqual(proj.status, "inactive")
        self.assertEqual(proj.description, "Fase 2 en pausa")

        reopened = self.manager.tasks[self.done_task.id]
        self.assertEqual(reopened.status, "pending")
        self.assertIsNone(reopened.completed_at)

        cancelled = self.manager.tasks[self.backlog_task.id]
        self.assertEqual(cancelled.status, "cancelled")
        self.assertIsNone(cancelled.completed_at)

    def test_sync_unknown_project_raises_value_error(self):
        """Verifica que sincronizar un proyecto inexistente lanza ValueError."""
        with self.assertRaises(ValueError):
            self.sync_service.sync_project_from_markdown("NO_EXISTE")


if __name__ == "__main__":
    unittest.main()
