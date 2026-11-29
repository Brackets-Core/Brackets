#!/usr/bin/env python3
"""
Tests unitarios para los mixins de BracketsWebService, carga de feature flags
y su exposición en get_hub_data.
"""

import os
import shutil
import tempfile
import unittest

from web.service import BracketsWebService


class TestServiceMixinsAndFlags(unittest.TestCase):
    """Verifica la interfaz de mixins de BracketsWebService y los feature flags."""

    EXPECTED_MIXIN_METHODS = (
        "create_next_week",
        "add_extra_day",
        "set_week_weight",
        "get_projects_overview",
        "create_project",
        "update_project",
        "get_backlog",
        "create_idea",
        "get_calendar_config",
        "consolidate_month",
        "consolidate_year",
    )

    def setUp(self):
        """Crear un workspace temporal con un vault mock."""
        self.temp_dir = tempfile.mkdtemp(prefix="brackets_mixins_flags_test_")
        self.vault_dir = os.path.join(self.temp_dir, "MyTestVault")
        self.data_dir = os.path.join(self.vault_dir, "data")
        tables_dir = os.path.join(self.data_dir, "tables")
        weeks_dir = os.path.join(self.data_dir, "weeks")
        os.makedirs(tables_dir, exist_ok=True)
        os.makedirs(weeks_dir, exist_ok=True)

        with open(os.path.join(self.data_dir, "config.yaml"), "w", encoding="utf-8") as f:
            f.write("vault_type: work\ndays_per_week: 5\nuser_name: Tester\n")

        with open(os.path.join(self.data_dir, "task_types.yaml"), "w", encoding="utf-8") as f:
            f.write(
                "task_types:\n"
                "  - key: meeting\n    label: Reunión\n    premoji: '🫱🏼‍🫲🏽'\n    text_prefixes: ['reunión:']\n"
            )

        with open(os.path.join(self.data_dir, "work_calendar.yaml"), "w", encoding="utf-8") as f:
            f.write(
                "default_pattern:\n"
                "  monday: 🏠\n"
                "  tuesday: 🚗\n"
                "  wednesday: 🚗\n"
                "  thursday: 🏠\n"
                "  friday: 🏠\n"
            )

        with open(os.path.join(tables_dir, "tasks.yaml"), "w", encoding="utf-8") as f:
            f.write("tasks: []\n")

        self.service = BracketsWebService(workspace_root=self.temp_dir)

    def tearDown(self):
        """Limpiar directorio temporal."""
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def _write_config(self, content: str) -> None:
        with open(os.path.join(self.data_dir, "config.yaml"), "w", encoding="utf-8") as f:
            f.write(content)

    def test_brackets_web_service_exposes_mixin_methods(self):
        """Verifica que BracketsWebService exponga todos los métodos de los mixins."""
        for method_name in self.EXPECTED_MIXIN_METHODS:
            with self.subTest(method=method_name):
                self.assertTrue(
                    hasattr(BracketsWebService, method_name),
                    f"BracketsWebService debe exponer {method_name}",
                )
                self.assertTrue(
                    callable(getattr(self.service, method_name)),
                    f"{method_name} debe ser invocable en la instancia de BracketsWebService",
                )

    def test_load_feature_flags_defaults(self):
        """Verifica los valores por defecto de _load_feature_flags sin flags extra en config.yaml."""
        flags = self.service._load_feature_flags(self.vault_dir)
        self.assertEqual(flags.get("bitacoras_enabled"), True)
        self.assertEqual(flags.get("weight"), True)
        self.assertEqual(flags.get("location"), True)
        self.assertEqual(flags.get("pomodoro"), True)

    def test_load_feature_flags_respects_overrides(self):
        """Verifica que _load_feature_flags respete overrides en data/config.yaml."""
        self._write_config(
            "vault_type: work\n"
            "days_per_week: 5\n"
            "user_name: Tester\n"
            "feature_flags:\n"
            "  weight: false\n"
            "  location: false\n"
            "  pomodoro: false\n"
        )
        flags = self.service._load_feature_flags(self.vault_dir)
        self.assertIs(flags.get("bitacoras_enabled"), True)
        self.assertIs(flags.get("weight"), False)
        self.assertIs(flags.get("location"), False)
        self.assertIs(flags.get("pomodoro"), False)

    def test_get_hub_data_includes_feature_flags_and_location_options(self):
        """Verifica que get_hub_data incluya feature_flags y location_options."""
        hub = self.service.get_hub_data(self.vault_dir, year=2026, week_number=40)
        self.assertIn("feature_flags", hub)
        self.assertIsInstance(hub["feature_flags"], dict)
        for key in ("bitacoras_enabled", "weight", "location", "pomodoro"):
            self.assertIs(hub["feature_flags"].get(key), True)

        self.assertIn("location_options", hub)
        self.assertIsInstance(hub["location_options"], list)
        self.assertGreater(len(hub["location_options"]), 0)
        for option in hub["location_options"]:
            self.assertIn("emoji", option)
            self.assertIn("label", option)

        self._write_config(
            "vault_type: work\n"
            "days_per_week: 5\n"
            "user_name: Tester\n"
            "feature_flags:\n"
            "  weight: false\n"
            "  location: false\n"
            "  pomodoro: false\n"
        )
        hub_overridden = self.service.get_hub_data(self.vault_dir, year=2026, week_number=40)
        self.assertIs(hub_overridden["feature_flags"]["weight"], False)
        self.assertIs(hub_overridden["feature_flags"]["location"], False)
        self.assertIs(hub_overridden["feature_flags"]["pomodoro"], False)


if __name__ == "__main__":
    unittest.main()
