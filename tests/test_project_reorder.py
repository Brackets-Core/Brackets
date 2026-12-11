#!/usr/bin/env python3
"""Tests unitarios para el reordenamiento persistente de proyectos."""

import json
import os
import shutil
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer

from web.server import BracketsApiHandler
from web.service import BracketsWebService


class TestProjectReorderPersistence(unittest.TestCase):
    """Verifica que el orden personalizado de proyectos persiste en YAML, overview, hub y API."""

    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.mkdtemp(prefix="brackets_proj_reorder_")
        cls.vault_dir = os.path.join(cls.temp_dir, "ReorderVault")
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

    def test_reorder_projects_persists_across_overview_hub_and_reload(self):
        mgr = self.service.get_entity_manager(self.vault_dir)
        mgr.ensure_project("ALPHA", name="Alpha")
        mgr.ensure_project("BETA", name="Beta")
        mgr.ensure_project("GAMMA", name="Gamma")
        mgr.save_projects()

        # Reordenar via POST /api/reorder con type="projects"
        desired = ["GAMMA", "ALPHA", "BETA"]
        req = urllib.request.Request(
            f"{self.base_url}/api/reorder",
            data=json.dumps({
                "vault": "ReorderVault",
                "type": "projects",
                "ids": desired,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req) as resp:
            self.assertEqual(resp.status, 200)
            res_body = json.loads(resp.read().decode("utf-8"))

        self.assertTrue(res_body["success"])
        self.assertEqual(res_body["ids"], desired)

        # 1. Overview mantiene el orden
        overview = self.service.get_projects_overview("ReorderVault")
        self.assertEqual([p["id"] for p in overview["projects"]], desired)

        # 2. Hub data (usado por los selectores de proyecto de las tareas) mantiene el orden
        hub = self.service.get_hub_data("ReorderVault", year=2026, week_number=40)
        self.assertEqual([p["id"] for p in hub["projects"]], desired)

        # 3. Recarga desde disco mantiene el orden
        reloaded_mgr = self.service.get_entity_manager(self.vault_dir)
        self.assertEqual([p.id for p in reloaded_mgr.list_projects()], desired)


if __name__ == "__main__":
    unittest.main()
