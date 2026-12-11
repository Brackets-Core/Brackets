#!/usr/bin/env python3
"""Tests unitarios para el renombrado total y en cascada de proyectos."""

import json
import os
import shutil
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

from generators.project_page_renderer import ProjectPageRenderer
from web.server import BracketsApiHandler
from web.service import BracketsWebService


class TestProjectRenameCascade(unittest.TestCase):
    """Verifica el renombrado en cascada de ID, nombre, entidades YAML, bitácoras y página de proyecto."""

    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="brackets_rename_proj_")
        self.vault_dir = os.path.join(self.temp_dir, "RenameVault")
        data_dir = os.path.join(self.vault_dir, "data")
        os.makedirs(os.path.join(data_dir, "tables"), exist_ok=True)
        os.makedirs(os.path.join(data_dir, "weeks"), exist_ok=True)

        with open(os.path.join(data_dir, "config.yaml"), "w", encoding="utf-8") as f:
            f.write("vault_type: work\ndays_per_week: 5\n")
        with open(os.path.join(data_dir, "tables", "tasks.yaml"), "w", encoding="utf-8") as f:
            f.write("tasks: []\n")

        self.service = BracketsWebService(workspace_root=self.temp_dir)

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_rename_project_cascades_yaml_and_markdown(self):
        """Renombrar un proyecto actualiza YAML (tareas, notas, temas, recurrentes, ideas) y archivos .md."""
        mgr = self.service.get_entity_manager(self.vault_dir)
        mgr.ensure_project("OLD_PROJ", name="Proyecto Viejo", description="Desc inicial")

        # Crear semana y entidades asociadas a OLD_PROJ
        week = self.service._get_or_create_week(self.vault_dir, mgr, year=2026, week_number=40)
        topic = mgr.create_topic("Tema arquitectura", project_id="OLD_PROJ")
        mgr.add_topic_to_week(week, topic.id)

        task_day = mgr.create_task("Implementar API", project_id="OLD_PROJ", status="pending")
        mgr.assign_task_to_day(task_day.id, 2026, 40, week.days[0].day_number)

        task_backlog = mgr.create_task("Documentar módulo", project_id="OLD_PROJ", status="pending")
        note = mgr.add_note(["Detalle 1"], 2026, 40, title="Nota técnica", project_id="OLD_PROJ")

        rec = mgr.create_recurring_task("Sync semanal", project_id="OLD_PROJ")
        idea = mgr.create_idea("Automatizar deploy", project_id="OLD_PROJ")
        mgr.save_all()

        # Renderizar semana, backlog y página del proyecto con sección Documentación personalizada
        self.service._render_and_save_week_md(self.vault_dir, week, mgr)
        backlog_path = os.path.join(self.vault_dir, "[📋PROJECTS]✅BackLog.md")
        from generators.bitacora_renderer import BitacoraRenderer
        BitacoraRenderer.render_and_save_backlog(mgr, backlog_path, scheduled_task_ids=mgr.get_scheduled_task_ids())

        old_page_path = ProjectPageRenderer.get_project_page_path(self.vault_dir, "OLD_PROJ")
        ProjectPageRenderer.render_and_save_project(self.vault_dir, "OLD_PROJ", mgr)
        with open(old_page_path, "a", encoding="utf-8") as f:
            f.write("\nDocumentación importante que debe preservarse.\n")

        # Ejecutar renombrado en cascada desde un servicio limpio (mgr.weeks vacío)
        fresh_service = BracketsWebService(workspace_root=self.temp_dir)
        res = fresh_service.update_project(
            vault_identifier=self.vault_dir,
            project_id="OLD_PROJ",
            new_id="new_proj",
            name="Proyecto Nuevo",
            description="Desc actualizada",
        )

        self.assertTrue(res["success"])
        self.assertTrue(res["id_changed"])
        self.assertEqual(res["old_id"], "OLD_PROJ")
        self.assertEqual(res["project"]["id"], "NEW_PROJ")
        self.assertEqual(res["project"]["name"], "Proyecto Nuevo")
        self.assertEqual(res["project"]["description"], "Desc actualizada")
        self.assertEqual(res["updated_counts"]["tasks"], 2)
        self.assertEqual(res["updated_counts"]["notes"], 1)
        self.assertEqual(res["updated_counts"]["topics"], 1)
        self.assertEqual(res["updated_counts"]["recurring_tasks"], 1)
        self.assertEqual(res["updated_counts"]["ideas"], 1)
        self.assertEqual(res["updated_counts"]["weeks"], 1)

        # Recargar EntityManager desde disco para verificar persistencia real en YAML
        mgr_reloaded = BracketsWebService(workspace_root=self.temp_dir).get_entity_manager(self.vault_dir)
        self.assertNotIn("OLD_PROJ", mgr_reloaded.projects)
        self.assertIn("NEW_PROJ", mgr_reloaded.projects)

        # Verificar que get_hub_data (con sync desde .md) NO resucita OLD_PROJ
        hub_after = fresh_service.get_hub_data(self.vault_dir, year=2026, week_number=40)
        hub_proj_ids = [p["id"] for p in hub_after["projects"]]
        self.assertIn("NEW_PROJ", hub_proj_ids)
        self.assertNotIn("OLD_PROJ", hub_proj_ids)
        self.assertEqual(mgr_reloaded.tasks[task_day.id].project_id, "NEW_PROJ")
        self.assertEqual(mgr_reloaded.tasks[task_backlog.id].project_id, "NEW_PROJ")
        self.assertEqual(mgr_reloaded.notes[note.id].project_id, "NEW_PROJ")
        self.assertEqual(mgr_reloaded.topics[topic.id].project_id, "NEW_PROJ")
        self.assertEqual(mgr_reloaded.recurring_tasks[rec.id].project_id, "NEW_PROJ")
        self.assertEqual(mgr_reloaded.ideas[idea.id].project_id, "NEW_PROJ")

        # Verificar bitácora semanal .md
        week_md_files = [fn for fn in os.listdir(self.vault_dir) if fn.endswith(".md") and "Week40" in fn]
        self.assertEqual(len(week_md_files), 1)
        with open(os.path.join(self.vault_dir, week_md_files[0]), "r", encoding="utf-8") as f:
            week_md = f.read()
        self.assertIn("#[NEW_PROJ]", week_md)
        self.assertNotIn("#[OLD_PROJ]", week_md)

        # Verificar backlog .md
        with open(backlog_path, "r", encoding="utf-8") as f:
            backlog_md = f.read()
        self.assertIn("NEW_PROJ", backlog_md)
        self.assertNotIn("OLD_PROJ", backlog_md)

        # Verificar página del proyecto renombrada y documentación preservada
        new_page_path = ProjectPageRenderer.get_project_page_path(self.vault_dir, "NEW_PROJ")
        self.assertFalse(os.path.exists(old_page_path))
        self.assertTrue(os.path.exists(new_page_path))
        with open(new_page_path, "r", encoding="utf-8") as f:
            page_md = f.read()
        self.assertIn("NEW_PROJ", page_md)
        self.assertIn("Proyecto Nuevo", page_md)
        self.assertIn("Documentación importante que debe preservarse.", page_md)

    def test_rename_project_rejects_existing_target_id(self):
        """No permite renombrar un proyecto a un ID que ya existe."""
        mgr = self.service.get_entity_manager(self.vault_dir)
        mgr.ensure_project("ALPHA", name="Alpha")
        mgr.ensure_project("BETA", name="Beta")
        mgr.save_projects()

        with self.assertRaises(ValueError):
            self.service.update_project(
                vault_identifier=self.vault_dir,
                project_id="ALPHA",
                new_id="BETA",
            )


class TestProjectRenameHttpApi(unittest.TestCase):
    """Verifica el endpoint PATCH /api/projects/<id> con new_id."""

    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.mkdtemp(prefix="brackets_rename_http_")
        cls.vault_dir = os.path.join(cls.temp_dir, "HttpRenameVault")
        data_dir = os.path.join(cls.vault_dir, "data")
        os.makedirs(os.path.join(data_dir, "tables"), exist_ok=True)
        os.makedirs(os.path.join(data_dir, "weeks"), exist_ok=True)
        with open(os.path.join(data_dir, "config.yaml"), "w", encoding="utf-8") as f:
            f.write("vault_type: work\ndays_per_week: 5\n")
        with open(os.path.join(data_dir, "tables", "tasks.yaml"), "w", encoding="utf-8") as f:
            f.write("tasks: []\n")

        cls.service = BracketsWebService(workspace_root=cls.temp_dir)
        BracketsApiHandler.service = cls.service
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), BracketsApiHandler)
        cls.port = cls.httpd.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.server_thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.server_thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        shutil.rmtree(cls.temp_dir, ignore_errors=True)

    def test_patch_project_with_new_id(self):
        mgr = self.service.get_entity_manager(self.vault_dir)
        mgr.ensure_project("SRC_ID", name="Origen")
        mgr.create_task("Tarea asociada", project_id="SRC_ID")
        mgr.save_all()

        req = urllib.request.Request(
            f"{self.base_url}/api/projects/SRC_ID",
            data=json.dumps({
                "vault": "HttpRenameVault",
                "new_id": "DST_ID",
                "name": "Destino",
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="PATCH",
        )
        with urllib.request.urlopen(req) as resp:
            self.assertEqual(resp.status, 200)
            payload = json.loads(resp.read().decode("utf-8"))

        self.assertTrue(payload["success"])
        self.assertTrue(payload["id_changed"])
        self.assertEqual(payload["project"]["id"], "DST_ID")
        self.assertEqual(payload["project"]["name"], "Destino")


if __name__ == "__main__":
    unittest.main()
