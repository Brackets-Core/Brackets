#!/usr/bin/env python3
"""
Tests unitarios para el seguimiento de tiempo Pomodoro por tarea.
Cubre Task.time_spent_minutes, EntityManager.log_task_time,
BracketsWebService.log_task_pomodoro y POST /api/tasks/<id>/pomodoro.
"""

import json
import os
import shutil
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

from managers.entity_manager import EntityManager
from models.entities import Task
from web.server import BracketsApiHandler
from web.service import BracketsWebService


class TestTaskTimeTrackingModelAndManager(unittest.TestCase):
    """Pruebas unitarias para el modelo Task y EntityManager.log_task_time."""

    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="brackets_pomo_mgr_")
        self.data_dir = os.path.join(self.temp_dir, "data")
        os.makedirs(os.path.join(self.data_dir, "tables"), exist_ok=True)
        os.makedirs(os.path.join(self.data_dir, "weeks"), exist_ok=True)
        with open(os.path.join(self.data_dir, "tables", "tasks.yaml"), "w", encoding="utf-8") as f:
            f.write("tasks: []\n")
        self.mgr = EntityManager(self.data_dir)
        self.mgr.load_all()

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_task_from_dict_backward_compatibility_and_roundtrip(self):
        """Task sin time_spent_minutes asume 0 y preserva el valor en to_dict/from_dict."""
        legacy = Task.from_dict({"id": "TSK-0001", "title": "Tarea heredada"})
        self.assertEqual(legacy.time_spent_minutes, 0)

        legacy_none = Task.from_dict({"id": "TSK-0002", "title": "Nula", "time_spent_minutes": None})
        self.assertEqual(legacy_none.time_spent_minutes, 0)

        tracked = Task(id="TSK-0003", title="Con foco", time_spent_minutes=50)
        as_dict = tracked.to_dict()
        self.assertEqual(as_dict["time_spent_minutes"], 50)
        restored = Task.from_dict(as_dict)
        self.assertEqual(restored.time_spent_minutes, 50)

    def test_entity_manager_log_task_time_accumulates_and_persists(self):
        """log_task_time suma minutos, guarda en YAML y devuelve None si no existe."""
        task = self.mgr.create_task(title="Implementar tracking")
        self.assertEqual(task.time_spent_minutes, 0)

        updated1 = self.mgr.log_task_time(task.id, 25)
        self.assertIsNotNone(updated1)
        self.assertEqual(updated1.time_spent_minutes, 25)

        updated2 = self.mgr.log_task_time(task.id, 15)
        self.assertIsNotNone(updated2)
        self.assertEqual(updated2.time_spent_minutes, 40)

        # Verificar persistencia en disco recargando otro EntityManager
        reloaded = EntityManager(self.data_dir)
        reloaded.load_all()
        self.assertEqual(reloaded.tasks[task.id].time_spent_minutes, 40)

        # Tarea inexistente devuelve None
        self.assertIsNone(self.mgr.log_task_time("TSK-9999", 25))

    def test_entity_manager_log_task_time_validation(self):
        """log_task_time lanza ValueError si minutes <= 0 o no es entero válido."""
        task = self.mgr.create_task(title="Validar minutos")
        for invalid in (0, -1, -25, True, False):
            with self.assertRaises(ValueError):
                self.mgr.log_task_time(task.id, invalid)
        self.assertEqual(self.mgr.tasks[task.id].time_spent_minutes, 0)


class TestPomodoroWebServiceAndApi(unittest.TestCase):
    """Pruebas de BracketsWebService.log_task_pomodoro y POST /api/tasks/<id>/pomodoro."""

    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.mkdtemp(prefix="brackets_pomo_http_")
        cls.vault_dir = os.path.join(cls.temp_dir, "PomoVault")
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

    def _post_json(self, path: str, payload: dict):
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_service_log_task_pomodoro(self):
        """BracketsWebService.log_task_pomodoro acumula minutos y valida errores."""
        created = self.service.create_task(
            vault_identifier=self.vault_dir,
            title="Sesión de enfoque en servicio",
            target="week",
            year=2026,
            week_number=40,
        )
        task_id = created["task"]["id"]
        self.assertEqual(created["task"]["time_spent_minutes"], 0)

        res = self.service.log_task_pomodoro(
            vault_identifier=self.vault_dir,
            task_id=task_id,
            minutes=25,
        )
        self.assertTrue(res["success"])
        self.assertEqual(res["task"]["id"], task_id)
        self.assertEqual(res["task"]["time_spent_minutes"], 25)

        with self.assertRaises(ValueError):
            self.service.log_task_pomodoro(self.vault_dir, task_id=task_id, minutes=0)

        with self.assertRaises(ValueError):
            self.service.log_task_pomodoro(self.vault_dir, task_id="TSK-NO-EXISTE", minutes=25)

    def test_http_post_task_pomodoro(self):
        """POST /api/tasks/<id>/pomodoro acumula minutos y responde 400 ante errores."""
        status, created = self._post_json(
            "/api/tasks",
            {
                "vault": "PomoVault",
                "title": "Tarea HTTP Pomodoro",
                "target": "week",
                "year": 2026,
                "week": 40,
            },
        )
        self.assertEqual(status, 201)
        task_id = created["task"]["id"]

        # 1. Default 25 minutos
        status1, res1 = self._post_json(
            f"/api/tasks/{task_id}/pomodoro",
            {"vault": "PomoVault"},
        )
        self.assertEqual(status1, 200)
        self.assertTrue(res1["success"])
        self.assertEqual(res1["task"]["time_spent_minutes"], 25)

        # 2. Minutos explícitos (15 -> total 40)
        status2, res2 = self._post_json(
            f"/api/tasks/{task_id}/pomodoro",
            {"vault": "PomoVault", "minutes": 15},
        )
        self.assertEqual(status2, 200)
        self.assertEqual(res2["task"]["time_spent_minutes"], 40)

        # 3. Error 400 con minutos inválidos
        with self.assertRaises(urllib.error.HTTPError) as ctx_invalid:
            self._post_json(
                f"/api/tasks/{task_id}/pomodoro",
                {"vault": "PomoVault", "minutes": 0},
            )
        self.assertEqual(ctx_invalid.exception.code, 400)

        # 4. Error 400 con tarea inexistente
        with self.assertRaises(urllib.error.HTTPError) as ctx_missing:
            self._post_json(
                "/api/tasks/TSK-MISSING/pomodoro",
                {"vault": "PomoVault", "minutes": 25},
            )
        self.assertEqual(ctx_missing.exception.code, 400)

    def test_log_task_pomodoro_writes_to_log4brackets(self):
        """Registrar tiempo Pomodoro escribe una entrada POMODORO en log4brackets."""
        from datetime import datetime
        from worklog.log4brackets import log4brackets

        created = self.service.create_task(
            vault_identifier=self.vault_dir,
            title="Tarea con log4brackets",
            target="week",
            year=2026,
            week_number=40,
        )
        task_id = created["task"]["id"]
        self.service.log_task_pomodoro(
            vault_identifier=self.vault_dir,
            task_id=task_id,
            minutes=20,
        )
        log_file = log4brackets._get_log_filepath(datetime.now())
        self.assertTrue(os.path.exists(log_file))
        with open(log_file, "r", encoding="utf-8") as f:
            content = f.read()
        self.assertIn("[POMODORO]", content)
        self.assertIn("focus_completed", content)
        self.assertIn(task_id, content)


if __name__ == "__main__":
    unittest.main()
