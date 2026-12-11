#!/usr/bin/env python3
"""Tests unitarios para eliminación segura de semanas y proyectos (entidades estructurales)."""

import os
import tempfile
import unittest

from managers.entity_manager import EntityManager
from models.entities import DaySchedule, Idea, Note, Project, Task, Topic, WeekSchedule
from generators.project_page_renderer import ProjectPageRenderer
from web.service import BracketsWebService


class TestDeleteStructuralEntities(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.vault_root = self.tmp.name
        self.data_dir = os.path.join(self.vault_root, "data")
        os.makedirs(self.data_dir, exist_ok=True)
        self.mgr = EntityManager(self.data_dir)

        # Proyecto de prueba
        self.mgr.projects["DEMO"] = Project(id="DEMO", name="Demo Project", status="active")
        self.mgr.save_projects()

        # Tareas, topics y notas compartidas (W50 + W51) y exclusivas (solo W51)
        self.t_shared = Task(id="TSK-0001", title="Tarea arrastrada W50", project_id="DEMO")
        self.t_excl = Task(id="TSK-0002", title="Tarea exclusiva W51", project_id="DEMO")
        self.mgr.tasks[self.t_shared.id] = self.t_shared
        self.mgr.tasks[self.t_excl.id] = self.t_excl
        self.mgr.save_tasks()

        self.tp_shared = Topic(id="TOP-0001", title="Topic compartido", project_id="DEMO")
        self.tp_excl = Topic(id="TOP-0002", title="Topic exclusivo W51", project_id="DEMO")
        self.mgr.topics[self.tp_shared.id] = self.tp_shared
        self.mgr.topics[self.tp_excl.id] = self.tp_excl
        self.mgr.save_topics()

        self.n_shared = Note(id="NOTE-0001", title="Nota compartida", content=["linea 1"], project_id="DEMO")
        self.n_excl = Note(id="NOTE-0002", title="Nota exclusiva W51", content=["linea 2"], project_id="DEMO")
        self.mgr.notes[self.n_shared.id] = self.n_shared
        self.mgr.notes[self.n_excl.id] = self.n_excl
        self.mgr.save_notes()

        self.idea_demo = Idea(id="IDEA-0001", title="Idea demo", project_id="DEMO")
        self.mgr.ideas[self.idea_demo.id] = self.idea_demo
        self.mgr.save_ideas()

        w50 = WeekSchedule(
            year=2026,
            week_number=50,
            month=12,
            days=[DaySchedule(day_number=7, task_ids=[self.t_shared.id])],
            week_task_ids=[],
            topic_ids=[self.tp_shared.id],
            note_ids=[self.n_shared.id],
        )
        w51 = WeekSchedule(
            year=2026,
            week_number=51,
            month=12,
            days=[DaySchedule(day_number=14, task_ids=[self.t_excl.id])],
            week_task_ids=[self.t_shared.id],
            topic_ids=[self.tp_shared.id, self.tp_excl.id],
            note_ids=[self.n_shared.id, self.n_excl.id],
        )
        self.mgr.save_week(w50)
        self.mgr.save_week(w51)

        # Crear archivos Markdown equivalentes
        self.md_w50 = os.path.join(self.vault_root, "[2026][12]Week50.md")
        self.md_w51 = os.path.join(self.vault_root, "[2026][12]Week51.md")
        with open(self.md_w50, "w", encoding="utf-8") as f:
            f.write("# 🗓️Week 50\n")
        with open(self.md_w51, "w", encoding="utf-8") as f:
            f.write("# 🗓️Week 51\n")

        self.proj_md = ProjectPageRenderer.get_project_page_path(self.vault_root, "DEMO")
        with open(self.proj_md, "w", encoding="utf-8") as f:
            f.write("# 📁 DEMO\n")

    def tearDown(self):
        self.tmp.cleanup()

    def test_analyze_and_delete_week_keeping_entities(self):
        preview = self.mgr.analyze_week_deletion(2026, 51, vault_root=self.vault_root)
        self.assertTrue(preview["yaml_exists"])
        self.assertTrue(preview["md_exists"])
        self.assertEqual(preview["md_file"], "[2026][12]Week51.md")
        self.assertEqual(preview["exclusive_task_ids"], [self.t_excl.id])
        self.assertEqual(preview["shared_task_ids"], [self.t_shared.id])
        self.assertEqual(preview["exclusive_topic_ids"], [self.tp_excl.id])
        self.assertEqual(preview["shared_topic_ids"], [self.tp_shared.id])
        self.assertEqual(preview["exclusive_note_ids"], [self.n_excl.id])
        self.assertEqual(preview["shared_note_ids"], [self.n_shared.id])
        self.assertEqual(preview["exclusive_total"], 3)
        self.assertEqual(preview["shared_total"], 3)

        res = self.mgr.delete_week(2026, 51, delete_exclusive_entities=False, vault_root=self.vault_root)
        self.assertTrue(res["deleted_yaml"])
        self.assertTrue(res["deleted_md"])
        self.assertEqual(res["removed_tasks"], 0)
        self.assertFalse(os.path.exists(self.md_w51))
        self.assertFalse(os.path.exists(self.mgr._get_week_path(2026, 51)))
        # W50 intacta y todas las entidades siguen en tablas
        self.assertTrue(os.path.exists(self.md_w50))
        self.assertIn(self.t_excl.id, self.mgr.tasks)
        self.assertIn(self.t_shared.id, self.mgr.tasks)

    def test_delete_week_removing_exclusive_entities_preserves_shared(self):
        res = self.mgr.delete_week(2026, 51, delete_exclusive_entities=True, vault_root=self.vault_root)
        self.assertTrue(res["deleted_yaml"])
        self.assertTrue(res["deleted_md"])
        self.assertEqual(res["removed_tasks"], 1)
        self.assertEqual(res["removed_topics"], 1)
        self.assertEqual(res["removed_notes"], 1)
        self.assertEqual(res["preserved_shared_total"], 3)

        # Recargar EntityManager desde disco para verificar persistencia
        reloaded = EntityManager(self.data_dir)
        self.assertNotIn(self.t_excl.id, reloaded.tasks)
        self.assertNotIn(self.tp_excl.id, reloaded.topics)
        self.assertNotIn(self.n_excl.id, reloaded.notes)
        self.assertIn(self.t_shared.id, reloaded.tasks)
        self.assertIn(self.tp_shared.id, reloaded.topics)
        self.assertIn(self.n_shared.id, reloaded.notes)

    def test_analyze_and_delete_project_reassigns_entities_and_protects_reserved(self):
        # Proyectos del sistema no se pueden eliminar
        with self.assertRaises(ValueError):
            self.mgr.delete_project("GENERAL", vault_root=self.vault_root)
        with self.assertRaises(ValueError):
            self.mgr.delete_project("POR_ASIGNAR", vault_root=self.vault_root)

        preview = self.mgr.analyze_project_deletion("DEMO", vault_root=self.vault_root)
        self.assertFalse(preview["reserved"])
        self.assertTrue(preview["md_exists"])
        self.assertEqual(preview["task_count"], 2)
        self.assertEqual(preview["topic_count"], 2)
        self.assertEqual(preview["note_count"], 2)
        self.assertEqual(preview["idea_count"], 1)

        res = self.mgr.delete_project("DEMO", vault_root=self.vault_root)
        self.assertTrue(res["removed_from_table"])
        self.assertTrue(res["deleted_md"])
        self.assertFalse(os.path.exists(self.proj_md))
        self.assertEqual(res["reassigned_tasks"], 2)
        self.assertEqual(res["reassigned_topics"], 2)
        self.assertEqual(res["reassigned_notes"], 2)
        self.assertEqual(res["reassigned_ideas"], 1)

        reloaded = EntityManager(self.data_dir)
        self.assertNotIn("DEMO", reloaded.projects)
        self.assertEqual(reloaded.tasks[self.t_shared.id].project_id, "POR_ASIGNAR")
        self.assertEqual(reloaded.topics[self.tp_shared.id].project_id, "POR_ASIGNAR")
        self.assertEqual(reloaded.notes[self.n_shared.id].project_id, "POR_ASIGNAR")
        self.assertEqual(reloaded.ideas[self.idea_demo.id].project_id, "POR_ASIGNAR")

    def test_web_service_wrappers(self):
        with open(os.path.join(self.data_dir, "config.yaml"), "w", encoding="utf-8") as f:
            f.write("vault_type: work\n")
        svc = BracketsWebService(workspace_root=self.vault_root)
        w_prev = svc.get_week_delete_preview(vault_identifier=self.vault_root, year=2026, week_number=51)
        self.assertEqual(w_prev["exclusive_total"], 3)
        p_prev = svc.get_project_delete_preview(vault_identifier=self.vault_root, project_id="DEMO")
        self.assertEqual(p_prev["reassigned_total"], 7)


if __name__ == "__main__":
    unittest.main()
