#!/usr/bin/env python3
"""
Smoke test end-to-end para validar un vault recién creado con create_new_vault()
y su flujo completo a través de BracketsWebService.
"""

import contextlib
import io
import os
import shutil
import tempfile
import unittest
from unittest.mock import patch

from utils.vault_creator import create_new_vault
from web.service import BracketsWebService


class TestNewVaultSmoke(unittest.TestCase):
    """Valida creación de vault nuevo y flujo completo Hub/CRUD/Sync/Consolidación."""

    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="brackets_new_vault_smoke_")

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_new_vault_end_to_end_flow(self):
        """Crea un vault nuevo y valida get_hub_data, CRUD, sync_week y consolidate_month."""
        prompt_answers = [
            "SmokeTestVault",          # 1. Nombre del vault
            "Vault de smoke test",     # 2. Descripción breve
            "1",                       # 3. Tipo de vault: 1 (work)
            "s",                       # 4. Activar bitácoras: Sí
            "s",                       # 5. Confirmar creación: Sí
            "",                        # 6. Presiona Enter para continuar...
        ]

        with patch("builtins.input", side_effect=prompt_answers):
            with contextlib.redirect_stdout(io.StringIO()):
                vault_path = create_new_vault(self.temp_dir)

        self.assertIsNotNone(vault_path, "create_new_vault debe devolver la ruta del vault creado")
        self.assertTrue(os.path.isdir(vault_path))
        self.assertTrue(os.path.exists(os.path.join(vault_path, "data", "config.yaml")))
        self.assertTrue(os.path.exists(os.path.join(self.temp_dir, "vaults.yaml")))

        service = BracketsWebService(workspace_root=self.temp_dir)
        resolved = service.resolve_vault_path("SmokeTestVault")
        self.assertEqual(os.path.abspath(resolved), os.path.abspath(vault_path))
        self.assertTrue(any(v["name"] == "SmokeTestVault" for v in service.list_vaults()))

        # 1. get_hub_data: auto-crea semana inicial + expone feature_flags y location_options
        hub = service.get_hub_data(vault_path)
        self.assertIn("week", hub)
        week_year = hub["week"]["year"]
        week_number = hub["week"]["week_number"]
        week_month = hub["week"]["month"]
        self.assertGreater(len(hub["week"]["days"]), 0)
        self.assertIn("feature_flags", hub)
        self.assertIsInstance(hub["feature_flags"], dict)
        for flag_key in ("bitacoras_enabled", "weight", "location", "pomodoro"):
            self.assertIn(flag_key, hub["feature_flags"])
        self.assertIn("location_options", hub)
        self.assertIsInstance(hub["location_options"], list)
        self.assertGreater(len(hub["location_options"]), 0)
        for option in hub["location_options"]:
            self.assertIn("emoji", option)
            self.assertIn("label", option)

        week_yaml = os.path.join(vault_path, "data", "weeks", f"{week_year}-W{week_number:02d}.yaml")
        week_md = os.path.join(vault_path, f"[{week_year}][{week_month:02d}]Week{week_number:02d}.md")
        self.assertTrue(os.path.exists(week_yaml), "Debe persistirse el YAML de la semana inicial")
        self.assertTrue(os.path.exists(week_md), "Debe renderizarse el Markdown de la semana inicial")

        # 2. create_project & update_project (active -> resolved -> active)
        proj_res = service.create_project(
            vault_path,
            project_id="PROJ",
            name="Proyecto Smoke",
            description="Proyecto de prueba end-to-end",
        )
        self.assertTrue(proj_res["success"])
        self.assertEqual(proj_res["project"]["id"], "PROJ")
        self.assertEqual(proj_res["project"]["status"], "active")

        upd_resolved = service.update_project(vault_path, project_id="PROJ", status="resolved")
        self.assertTrue(upd_resolved["success"])
        self.assertEqual(upd_resolved["project"]["status"], "resolved")

        upd_active = service.update_project(vault_path, project_id="PROJ", status="active")
        self.assertTrue(upd_active["success"])
        self.assertEqual(upd_active["project"]["status"], "active")

        # 3. create_topic
        topic_res = service.create_topic(
            vault_path,
            title="Arquitectura base #[PROJ]",
            year=week_year,
            week_number=week_number,
        )
        self.assertTrue(topic_res["success"])
        topic_id = topic_res["topic"]["id"]
        self.assertEqual(topic_res["topic"]["project_id"], "PROJ")

        # 4. create_task con descripción multilínea y subtarea '[ ] Paso 1' + toggle_task
        active_day_num = hub["active_day"]["day_number"]
        task_res = service.create_task(
            vault_path,
            title="Implementar smoke end-to-end #[PROJ]",
            target=f"day:{active_day_num}",
            description="Contexto inicial de la tarea\n[ ] Paso 1",
            topic_id=topic_id,
            year=week_year,
            week_number=week_number,
        )
        self.assertTrue(task_res["success"])
        task_id = task_res["task"]["id"]
        self.assertEqual(task_res["task"]["project_id"], "PROJ")
        self.assertEqual(task_res["task"]["status"], "pending")
        self.assertIn("[ ] Paso 1", task_res["task"]["description"])

        toggled_done = service.toggle_task(
            vault_path,
            task_id=task_id,
            year=week_year,
            week_number=week_number,
        )
        self.assertTrue(toggled_done["success"])
        self.assertEqual(toggled_done["new_status"], "done")

        toggled_pending = service.toggle_task(
            vault_path,
            task_id=task_id,
            year=week_year,
            week_number=week_number,
        )
        self.assertTrue(toggled_pending["success"])
        self.assertEqual(toggled_pending["new_status"], "pending")

        # 5. create_note & create_definition
        note_res = service.create_note(
            vault_path,
            title="Decisiones técnicas #[PROJ]",
            content="Primera decisión\nSegunda decisión",
            topic_id=topic_id,
            year=week_year,
            week_number=week_number,
        )
        self.assertTrue(note_res["success"])
        self.assertEqual(note_res["note"]["project_id"], "PROJ")

        def_res = service.create_definition(
            vault_path,
            code_or_id="[🔗DOCS]",
            url="https://example.com/docs",
            title="Documentación Smoke",
            year=week_year,
            week_number=week_number,
        )
        self.assertTrue(def_res["success"])
        self.assertEqual(def_res["definition"]["id"], "[🔗DOCS]")

        # 6. sync_week: roundtrip MD <-> YAML preserva subtarea '[ ] Paso 1' y tag '#[PROJ]'
        with open(week_md, "r", encoding="utf-8") as f:
            md_before = f.read()
        self.assertIn("[ ] Paso 1", md_before)
        self.assertIn("#[PROJ]", md_before)

        sync_res = service.sync_week(vault_path, year=week_year, week_number=week_number)
        self.assertEqual(sync_res.get("status"), "ok")

        with open(week_md, "r", encoding="utf-8") as f:
            md_after = f.read()
        self.assertIn("[ ] Paso 1", md_after)
        self.assertIn("#[PROJ]", md_after)
        self.assertIn("[🔗DOCS]: https://example.com/docs", md_after)

        hub_after = service.get_hub_data(vault_path, year=week_year, week_number=week_number)
        synced_tasks = [
            t
            for d in hub_after["days"]
            for t in d.get("tasks", [])
            if t["id"] == task_id
        ]
        self.assertEqual(len(synced_tasks), 1)
        synced_task = synced_tasks[0]
        self.assertEqual(synced_task["project_id"], "PROJ")
        self.assertIn("Contexto inicial de la tarea", synced_task["description"])
        self.assertIn("[ ] Paso 1", synced_task["description"])

        # 7. consolidate_month: genera [YYYY][MM].md limpiamente
        cons_res = service.consolidate_month(vault_path, year=week_year, month=week_month)
        self.assertTrue(cons_res["success"])
        expected_monthly_name = f"[{week_year}][{week_month:02d}].md"
        self.assertEqual(cons_res["file"], expected_monthly_name)

        consolidated_path = os.path.join(vault_path, expected_monthly_name)
        self.assertTrue(os.path.exists(consolidated_path))
        with open(consolidated_path, "r", encoding="utf-8") as f:
            consolidated_content = f.read()
        self.assertIn("Implementar smoke end-to-end", consolidated_content)
        self.assertIn("[🔗DOCS]: https://example.com/docs", consolidated_content)


if __name__ == "__main__":
    unittest.main()
