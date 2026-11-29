#!/usr/bin/env python3
"""Mixin de calendario laboral y consolidación para BracketsWebService."""

from __future__ import annotations

import contextlib
import io
from datetime import datetime
from typing import Any, Dict, Optional

from consolidators.month import MonthConsolidator
from consolidators.year import YearConsolidator
from managers.settings_manager import SettingsManager


class CalendarConsolidateServiceMixin:
    """Operaciones de calendario laboral y consolidación mensual/anual."""

    # -------------------------------------------------------------------------
    # Calendario Laboral y Consolidación
    # -------------------------------------------------------------------------
    def get_calendar_config(self, vault_identifier: Optional[str] = None) -> Dict[str, Any]:
        """Obtiene la configuración de calendario laboral (patrón, festivos y vacaciones)."""
        vault_path = self.resolve_vault_path(vault_identifier)
        settings = SettingsManager(vault_path)
        return {
            "work_pattern": settings.data.get("work_pattern", {}),
            "locations": settings.data.get("locations", {}),
            "holidays": settings.list_holidays(),
            "vacations": settings.list_vacations(),
            "closures": settings.list_closures(),
            "intensive_workdays": settings.list_intensive_days(),
            "summary": settings.describe_work_pattern()
        }

    def add_calendar_holiday(
        self,
        vault_identifier: Optional[str] = None,
        date_str: str = "",
        name: str = ""
    ) -> Dict[str, Any]:
        """Añade o actualiza un día festivo en work_calendar.yaml."""
        vault_path = self.resolve_vault_path(vault_identifier)
        settings = SettingsManager(vault_path)
        settings.add_or_update_holiday(date_str=date_str.strip(), name=name.strip() or "Festivo")
        return {"success": True, "holidays": settings.list_holidays()}

    def delete_calendar_holiday(
        self,
        vault_identifier: Optional[str] = None,
        index: int = -1
    ) -> Dict[str, Any]:
        """Elimina un festivo por índice."""
        vault_path = self.resolve_vault_path(vault_identifier)
        settings = SettingsManager(vault_path)
        settings.delete_holiday(int(index))
        return {"success": True, "holidays": settings.list_holidays()}

    def add_calendar_vacation(
        self,
        vault_identifier: Optional[str] = None,
        start_str: str = "",
        end_str: str = "",
        name: str = ""
    ) -> Dict[str, Any]:
        """Añade o actualiza un periodo de vacaciones en work_calendar.yaml."""
        vault_path = self.resolve_vault_path(vault_identifier)
        settings = SettingsManager(vault_path)
        settings.add_or_update_vacation(
            start_str=start_str.strip(),
            end_str=end_str.strip(),
            name=name.strip() or "Vacaciones"
        )
        return {"success": True, "vacations": settings.list_vacations()}

    def delete_calendar_vacation(
        self,
        vault_identifier: Optional[str] = None,
        index: int = -1
    ) -> Dict[str, Any]:
        """Elimina un periodo de vacaciones por índice."""
        vault_path = self.resolve_vault_path(vault_identifier)
        settings = SettingsManager(vault_path)
        settings.delete_vacation(int(index))
        return {"success": True, "vacations": settings.list_vacations()}

    def update_work_pattern(
        self,
        vault_identifier: Optional[str] = None,
        defaults: Optional[Dict[str, str]] = None,
        alternating_day: Optional[str] = None,
        even_week: Optional[str] = None,
        odd_week: Optional[str] = None
    ) -> Dict[str, Any]:
        """Actualiza el patrón de trabajo semanal en work_calendar.yaml."""
        vault_path = self.resolve_vault_path(vault_identifier)
        settings = SettingsManager(vault_path)
        if defaults and isinstance(defaults, dict):
            for d_key, loc in defaults.items():
                if d_key in ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]:
                    settings.set_day_location(d_key, loc)
        if alternating_day and even_week and odd_week:
            settings.set_alternating(alternating_day, even_week, odd_week)
        return {
            "success": True,
            "work_pattern": settings.data.get("work_pattern", {}),
            "summary": settings.describe_work_pattern()
        }

    def consolidate_month(
        self,
        vault_identifier: Optional[str] = None,
        year: Optional[int] = None,
        month: Optional[int] = None,
        delete_source: bool = False
    ) -> Dict[str, Any]:
        """Consolida todas las bitácoras semanales de un mes en [YYYY][MM].md."""
        vault_path = self.resolve_vault_path(vault_identifier)
        now = datetime.now()
        target_year = int(year) if year else now.year
        target_month = int(month) if month else now.month

        consolidator = MonthConsolidator(vault_path)
        with contextlib.redirect_stdout(io.StringIO()):
            ok = consolidator.consolidate_month(
                year=target_year,
                month=target_month,
                interactive=False,
                delete_source=bool(delete_source)
            )
        if not ok:
            return {
                "success": False,
                "message": f"No se encontraron bitácoras semanales para {target_year}-{target_month:02d}."
            }
        output_file = f"[{target_year}][{target_month:02d}].md"
        return {
            "success": True,
            "file": output_file,
            "year": target_year,
            "month": target_month
        }

    def consolidate_year(
        self,
        vault_identifier: Optional[str] = None,
        year: Optional[int] = None,
        delete_source: bool = False
    ) -> Dict[str, Any]:
        """Consolida todos los archivos mensuales de un año en [YYYY].md."""
        vault_path = self.resolve_vault_path(vault_identifier)
        now = datetime.now()
        target_year = int(year) if year else now.year

        consolidator = YearConsolidator(vault_path)
        with contextlib.redirect_stdout(io.StringIO()):
            ok = consolidator.consolidate_year(
                year=target_year,
                interactive=False,
                delete_source=bool(delete_source)
            )
        if not ok:
            return {
                "success": False,
                "message": f"No se encontraron consolidados mensuales ([{target_year}][MM].md) para consolidar el año {target_year}."
            }
        output_file = f"[{target_year}].md"
        return {
            "success": True,
            "file": output_file,
            "year": target_year
        }
