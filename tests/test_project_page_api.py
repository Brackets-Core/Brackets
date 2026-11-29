#!/usr/bin/env python3
"""Tests unitarios y HTTP para la API de páginas de proyecto (`/api/projects/<id>`, sync y sync-all)."""

from __future__ import annotations

import json
import os
import shutil
import tempfile
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
from http.server import ThreadingHTTPServer

from web.server import BracketsApiHandler
from web.service import BracketsWebService


class TestProjectPageApi(unittest.TestCase):
    """Pruebas de integración HTTP para detalle y sincronización de proyectos."""

    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.mkdtemp(prefix="brackets_proj_api_test_")
        cls.vault_dir = os.path.join(cls.temp_dir, "ProjectApiVault")
        data_dir = os.path.join(cls.vault_dir, "data")
        tables_dir = os.path.join(data_dir, "tables")
        weeks_dir = os.path.join(data_dir, "weeks")
        os.makedirs(tables_dir, exist_ok=True)
        os.makedirs(weeks_dir, exist_ok=True)

        with open(os.path.join(data_dir, "config.yaml"), "w", encoding="utf-8") as f:
            f.write("vault_type: work\ndays_per_week: 5\nuser_name: Tester\n")

        with open(os.path.join(data_dir, "tables", "tasks.yaml"), "w", encoding="utf-8") as f:
            f.write("tasks: []\n")

        cls.service = BracketsWebService(workspace_root=cls.temp_dir)
        cls._seed_vault_data()

        cls._previous_handler_service = BracketsApiHandler.service
        BracketsApiHandler.service = cls.service
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), BracketsApiHandler)
        cls.port = cls.httpd.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"

        cls.server_thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.server_thread.start()

    @classmethod
    def _seed_vault_data(cls):
        mgr = cls.service.get_entity_manager(cls.vault_dir)
        mgr.ensure_project("ALPHA", name="Project Alpha", description="Core API [🎫CORE-101]")
        mgr.ensure_project("BETA", name="Project Beta", description="Secondary project")

        # Crear semana 2026-W40 con un día y asignar una tarea activa
        week = cls.service._get_or_create_week(cls.vault_dir, mgr, year=2026, week_number=40)
        active_task = mgr.create_task(
            title="Implementar endpoint detalle [🔗DOCS]",
            status="pending",
            project_id="ALPHA",
            description="Revisar contrato JSON",
        )
        active_task.time_spent_minutes = 25
        mgr.assign_task_to_day(active_task.id, 2026, 40, week.days[0].day_number)

        backlog_task = mgr.create_task(
            title="Pendiente en backlog",
            status="pending",
            project_id="ALPHA",
        )
        backlog_task.time_spent_minutes = 15

        done_task = mgr.create_task(
            title="Tarea finalizada",
            status="done",
            project_id="ALPHA",
            completed_at="2026-10-01",
        )
        done_task.time_spent_minutes = 50
        mgr.save_tasks()

        mgr.create_topic(title="Arquitectura REST", project_id="ALPHA", year=2026, week_num=40)
        mgr.add_note(
            title="Notas técnicas",
            content=["Validar esquema [🎫CORE-101]"],
            project_id="ALPHA",
            year=2026,
            week_num=40,
        )
        mgr.create_idea(title="Añadir caché en memoria", content=["Medir latencia"], project_id="ALPHA")
        mgr.ensure_definition("[🎫CORE-101]", url="https://jira.example.com/browse/CORE-101", title="CORE-101")
        mgr.ensure_definition("🔗DOCS", url="https://docs.example.com/alpha", title="Docs Alpha")
        mgr.ensure_definition("🔗OTHER", url="https://docs.example.com/other", title="Other")

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        BracketsApiHandler.service = cls._previous_handler_service
        shutil.rmtree(cls.temp_dir, ignore_errors=True)

    def _request_json(self, method: str, path: str, payload: dict | None = None) -> tuple[int, dict]:
        url = f"{self.base_url}{path}"
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if data is not None else {}
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def test_get_project_detail_and_not_found(self):
        """GET /api/projects/<id> devuelve el detalle completo y 404 si no existe."""
        vault_q = urllib.parse.quote("ProjectApiVault")
        status, data = self._request_json("GET", f"/api/projects/ALPHA?vault={vault_q}")
        self.assertEqual(status, 200)

        self.assertEqual(data["project"]["id"], "ALPHA")
        self.assertEqual(data["project"]["name"], "Project Alpha")
        self.assertEqual(data["project"]["status"], "active")
        self.assertTrue(data["project"]["md_file"])

        self.assertEqual(data["stats"]["total_pomodoro_minutes"], 90)
        self.assertEqual(len(data["active_tasks"]), 1)
        self.assertEqual(len(data["backlog_tasks"]), 1)
        self.assertEqual(len(data["completed_tasks"]), 1)
        self.assertEqual(len(data["topics"]), 1)
        self.assertEqual(len(data["notes"]), 1)
        self.assertEqual(len(data["ideas"]), 1)

        def_ids = {d["id"] for d in data["definitions"]}
        self.assertIn("[🎫CORE-101]", def_ids)
        self.assertIn("🔗DOCS", def_ids)
        self.assertNotIn("🔗OTHER", def_ids)

        status_404, err_data = self._request_json("GET", f"/api/projects/NO_EXISTE?vault={vault_q}")
        self.assertEqual(status_404, 404)
        self.assertIn("error", err_data)

    def test_post_project_sync_and_not_found(self):
        """POST /api/projects/<id>/sync sincroniza la página del proyecto y devuelve 404 si falta."""
        status, data = self._request_json(
            "POST",
            "/api/projects/ALPHA/sync",
            {"vault": "ProjectApiVault"},
        )
        self.assertEqual(status, 200)
        self.assertTrue(data["success"])
        self.assertEqual(data["project_id"], "ALPHA")
        self.assertTrue(data.get("file"))

        status_404, err_data = self._request_json(
            "POST",
            "/api/projects/NO_EXISTE/sync",
            {"vault": "ProjectApiVault"},
        )
        self.assertEqual(status_404, 404)
        self.assertIn("error", err_data)

    def test_post_projects_sync_all(self):
        """POST /api/projects/sync-all sincroniza todos los proyectos del vault."""
        status, data = self._request_json(
            "POST",
            "/api/projects/sync-all",
            {"vault": "ProjectApiVault"},
        )
        self.assertEqual(status, 200)
        self.assertTrue(data["success"])
        self.assertGreaterEqual(data["total_projects"], 2)
        self.assertGreaterEqual(len(data["files"]), 2)


if __name__ == "__main__":
    unittest.main()
