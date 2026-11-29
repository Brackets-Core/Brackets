#!/usr/bin/env python3
"""Tests unitarios para la sección de resumen mensual por semanas en MonthConsolidator."""

import os
import tempfile
import unittest

from consolidators.month import MonthConsolidator


class TestMonthSummary(unittest.TestCase):
    """Valida el resumen semanal, métricas globales y desglose por proyecto en [YYYY][MM].md."""

    def test_consolidate_month_includes_weekly_summary_and_projects(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            month_topics_path = os.path.join(tmpdir, "[2026][09]MonthTopics.md")
            with open(month_topics_path, "w", encoding="utf-8") as f:
                f.write("# 📋 Temas de Septiembre\n\n- Cerrar migración #[CORE]\n")

            w36_path = os.path.join(tmpdir, "[2026][09]Week36.md")
            with open(w36_path, "w", encoding="utf-8") as f:
                f.write(
                    """# 🗓️Week 36

## 📋 Week Tasks
  - [x] Diseñar esquema #[CORE]
    - Subtarea de detalle no debe contar aparte
  - [ ] Revisar backlog #[DOCS]

## 🏠01
  - [x] 🫱🏼‍🫲🏽 Daily de arranque #[CORE]
  - [ ] ~~Tarea descartada #[LEGACY]~~
"""
                )

            w37_path = os.path.join(tmpdir, "[2026][09]Week37.md")
            with open(w37_path, "w", encoding="utf-8") as f:
                f.write(
                    """# 🗓️Week 37

## 📋 Week Tasks
  - [x] Publicar guía #[DOCS]

## 🏢08
  - [x] Desplegar servicio #[CORE]
  - [ ] Validar métricas sin tag
"""
                )

            consolidator = MonthConsolidator(tmpdir)
            ok = consolidator.consolidate_month(
                2026, 9, interactive=False, delete_source=False
            )
            self.assertTrue(ok)

            # Verificar que delete_source=False conserva los archivos origen
            self.assertTrue(os.path.exists(w36_path))
            self.assertTrue(os.path.exists(w37_path))
            self.assertTrue(os.path.exists(month_topics_path))

            out_path = os.path.join(tmpdir, "[2026][09].md")
            self.assertTrue(os.path.exists(out_path))

            with open(out_path, "r", encoding="utf-8") as f:
                content = f.read()

            # Ubicación del resumen: tras la cabecera/divisor y antes de Temas Mensuales y Bitácoras Semanales
            idx_header = content.index("---")
            idx_summary = content.index("## 📈 Resumen Mensual por Semanas")
            idx_topics = content.index("## 📋 Temas Mensuales")
            idx_weeks = content.index("## 🗓️ Bitácoras Semanales del Mes")
            self.assertLess(idx_header, idx_summary)
            self.assertLess(idx_summary, idx_topics)
            self.assertLess(idx_topics, idx_weeks)

            # Cabecera de tabla esperada
            self.assertIn(
                "| Semana | ✅ Completadas | ⏳ Pendientes | 🚫 Canceladas | Total | % Logro |",
                content,
            )

            # Orden cronológico en la tabla: Semana 36 antes que Semana 37
            row_w36 = "| Semana 36 | 2 | 1 | 1 | 4 | 66.7% |"
            row_w37 = "| Semana 37 | 2 | 1 | 0 | 3 | 66.7% |"
            row_total = "| **Total Global** | **4** | **2** | **1** | **7** | **66.7%** |"
            self.assertIn(row_w36, content)
            self.assertIn(row_w37, content)
            self.assertIn(row_total, content)
            self.assertLess(content.index(row_w36), content.index(row_w37))
            self.assertLess(content.index(row_w37), content.index(row_total))

            # Desglose por proyecto detectado mediante #[PROJECT]
            self.assertIn("### 📂 Desglose por Proyecto", content)
            self.assertIn(
                "- **CORE**: 3 tareas (3 completadas, 0 pendientes — 100.0% logro)",
                content,
            )
            self.assertIn(
                "- **DOCS**: 2 tareas (1 completadas, 1 pendientes — 50.0% logro)",
                content,
            )
            self.assertIn(
                "- **LEGACY**: 1 tareas (0 completadas, 0 pendientes, 1 canceladas — 0.0% logro)",
                content,
            )

    def test_consolidate_month_without_projects_omits_project_breakdown(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            w40_path = os.path.join(tmpdir, "[2026][10]Week40.md")
            with open(w40_path, "w", encoding="utf-8") as f:
                f.write(
                    """# 🗓️Week 40

## 🏠01
  - [x] Tarea simple completada
"""
                )

            consolidator = MonthConsolidator(tmpdir)
            ok = consolidator.consolidate_month(
                2026, 10, interactive=False, delete_source=False
            )
            self.assertTrue(ok)

            with open(os.path.join(tmpdir, "[2026][10].md"), "r", encoding="utf-8") as f:
                content = f.read()

            self.assertIn("## 📈 Resumen Mensual por Semanas", content)
            self.assertIn("| Semana 40 | 1 | 0 | 0 | 1 | 100.0% |", content)
            self.assertIn("| **Total Global** | **1** | **0** | **0** | **1** | **100.0%** |", content)
            self.assertNotIn("### 📂 Desglose por Proyecto", content)

    def test_consolidate_month_only_topics_no_weekly_files_omits_summary(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            month_topics_path = os.path.join(tmpdir, "[2026][11]MonthTopics.md")
            with open(month_topics_path, "w", encoding="utf-8") as f:
                f.write("# 📋 Temas de Noviembre\n\n- Planificación anual\n")

            consolidator = MonthConsolidator(tmpdir)
            ok = consolidator.consolidate_month(
                2026, 11, interactive=False, delete_source=False
            )
            self.assertTrue(ok)

            with open(os.path.join(tmpdir, "[2026][11].md"), "r", encoding="utf-8") as f:
                content = f.read()

            self.assertNotIn("## 📈 Resumen Mensual por Semanas", content)
            self.assertIn("## 📋 Temas Mensuales", content)


if __name__ == "__main__":
    unittest.main()
