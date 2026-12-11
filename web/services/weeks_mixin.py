#!/usr/bin/env python3
"""Mixin de gestión de bitácoras semanales para BracketsWebService."""

from __future__ import annotations

import os
import re
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

import yaml

from generators.bitacora_renderer import BitacoraRenderer
from managers.entity_manager import EntityManager
from managers.markdown_sync_service import MarkdownSyncService
from managers.settings_manager import SettingsManager
from models.entities import DaySchedule, WeekSchedule
from utils.legacy_utils import generate_filename


class WeeksServiceMixin:
    """Operaciones de creación, importación, consulta y sincronización de semanas."""

    def _find_week_markdown_path(self, vault_path: str, year: int, week_number: int) -> Optional[str]:
        """Busca un archivo [YYYY][MM]WeekXX.md existente en el vault para el año y semana dados."""
        if not os.path.exists(vault_path):
            return None
        pattern = re.compile(rf"^\[{year}\]\[(\d{{2}})\]Week{week_number:02d}\.md$")
        for fname in sorted(os.listdir(vault_path)):
            if pattern.match(fname):
                return os.path.join(vault_path, fname)
        return None

    def _build_week_skeleton(
        self,
        vault_path: str,
        target_year: int,
        target_week: int,
        weight: Optional[float] = None,
        topic_ids: Optional[List[str]] = None,
    ) -> WeekSchedule:
        """Construye un WeekSchedule vacío con los días y ubicaciones configurados para el vault."""
        config_path = os.path.join(vault_path, "data", "config.yaml")
        days_count = 5
        if os.path.exists(config_path):
            try:
                with open(config_path, "r", encoding="utf-8") as f:
                    cfg = yaml.safe_load(f) or {}
                    vault_type = cfg.get("vault_type", "work")
                    days_count = cfg.get("days_per_week", 7 if vault_type == "personal" else 5)
            except Exception:
                pass

        settings = SettingsManager(vault_path)

        first_day = datetime.fromisocalendar(target_year, target_week, 1)
        days = []
        for d_idx in range(days_count):
            cur_date = first_day + timedelta(days=d_idx)
            loc, note = settings.get_location_for_date(cur_date, target_week)
            days.append(DaySchedule(
                day_number=cur_date.day,
                location_emoji=loc or "🏠",
                location_note=note,
                task_ids=[]
            ))

        return WeekSchedule(
            year=target_year,
            week_number=target_week,
            month=first_day.month,
            weight=weight,
            days=days,
            week_task_ids=[],
            topic_ids=list(topic_ids) if topic_ids else [],
            note_ids=[]
        )

    def _import_markdown_week(
        self,
        vault_path: str,
        mgr: EntityManager,
        year: int,
        week_number: int,
        md_path: str,
    ) -> WeekSchedule:
        """Registra el esqueleto YAML de una semana y absorbe el contenido de su Markdown existente."""
        week = self._build_week_skeleton(vault_path, year, week_number)
        mgr.save_week(week)
        sync_service = MarkdownSyncService(mgr, vault_path)
        sync_service.sync_week_from_markdown(md_path, year, week_number)
        return mgr.load_week(year, week_number, reload=True) or week

    def _load_previous_two_weeks(
        self,
        vault_path: str,
        mgr: EntityManager,
        target_year: int,
        target_week: int,
    ) -> tuple[Optional[WeekSchedule], Optional[WeekSchedule]]:
        """Carga las dos semanas inmediatamente anteriores a (target_year, target_week)."""
        available = [
            item for item in self._collect_available_weeks(vault_path, mgr)
            if (item["year"], item["week_number"]) < (target_year, target_week)
        ]
        prev_week: Optional[WeekSchedule] = None
        prev_prev_week: Optional[WeekSchedule] = None

        if available:
            latest = available[0]
            prev_week = mgr.load_week(latest["year"], latest["week_number"], reload=True)
            if prev_week:
                self._sync_week_from_markdown_if_exists(vault_path, prev_week, mgr)
            else:
                prev_md = self._find_week_markdown_path(vault_path, latest["year"], latest["week_number"])
                if prev_md:
                    prev_week = self._import_markdown_week(
                        vault_path, mgr, latest["year"], latest["week_number"], prev_md
                    )

            if len(available) > 1:
                second = available[1]
                prev_prev_week = mgr.load_week(second["year"], second["week_number"], reload=True)

        return prev_week, prev_prev_week

    def _get_or_create_week(
        self,
        vault_path: str,
        mgr: EntityManager,
        year: Optional[int] = None,
        week_number: Optional[int] = None
    ) -> WeekSchedule:
        """Obtiene la semana solicitada o actual, importándola desde Markdown o creándola con rollover si no existe."""
        now = datetime.now()
        iso_year, iso_week, _ = now.isocalendar()
        target_year = year or iso_year
        target_week = week_number or iso_week

        week = mgr.load_week(target_year, target_week, reload=True)
        existing_md_path = self._find_week_markdown_path(vault_path, target_year, target_week) if not week else None

        if not week and not existing_md_path and (year is None and week_number is None):
            # Si no existe la semana actual ni en YAML ni en MD, crearla automáticamente con rollover desde la anterior
            pass

        if not week:
            if existing_md_path:
                # Preservar el Markdown existente: registrar el esqueleto y absorber su contenido hacia YAML
                week = self._import_markdown_week(vault_path, mgr, target_year, target_week, existing_md_path)
            else:
                prev_week, prev_prev_week = self._load_previous_two_weeks(vault_path, mgr, target_year, target_week)
                week = self._build_week_skeleton(
                    vault_path,
                    target_year,
                    target_week,
                    topic_ids=prev_week.topic_ids if prev_week and prev_week.topic_ids else None,
                )
                if prev_week:
                    mgr.rollover_week_to_new_week(prev_week, week, prev_prev_week=prev_prev_week)
                mgr.apply_recurring_tasks(week)
                mgr.prune_tasks_older_than_two_weeks(week)
                mgr.save_week(week)
                self._render_and_save_week_md(vault_path, week, mgr)
                backlog_path = os.path.join(vault_path, "[📋PROJECTS]✅BackLog.md")
                BitacoraRenderer.render_and_save_backlog(
                    mgr, backlog_path, scheduled_task_ids=mgr.get_scheduled_task_ids()
                )

        return week

    def _collect_available_weeks(self, vault_path: str, mgr: EntityManager) -> List[Dict[str, Any]]:
        """Escanea las semanas disponibles en YAML y Markdown en el vault."""
        weeks_map: Dict[str, Dict[str, Any]] = {}

        # 1. Archivos YAML en data/weeks/
        if os.path.exists(mgr.weeks_dir):
            for fname in os.listdir(mgr.weeks_dir):
                m = re.match(r"^(\d{4})-W(\d{2})\.yaml$", fname)
                if m:
                    y, w = int(m.group(1)), int(m.group(2))
                    key = f"{y}-W{w:02d}"
                    weeks_map[key] = {"year": y, "week_number": w, "key": key}

        # 2. Semanas cargadas en memoria
        for key, w_obj in mgr.weeks.items():
            weeks_map[key] = {"year": w_obj.year, "week_number": w_obj.week_number, "key": key}

        # 3. Archivos Markdown [YYYY][MM]WeekXX.md en la raíz del vault
        if os.path.exists(vault_path):
            for fname in os.listdir(vault_path):
                m = re.match(r"^\[(\d{4})\]\[(\d{2})\]Week(\d{2})\.md$", fname)
                if m:
                    y, mo, w = int(m.group(1)), int(m.group(2)), int(m.group(3))
                    key = f"{y}-W{w:02d}"
                    weeks_map[key] = {"year": y, "week_number": w, "month": mo, "key": key, "file": fname}

        sorted_weeks = sorted(
            weeks_map.values(),
            key=lambda item: (item["year"], item["week_number"]),
            reverse=True
        )
        return sorted_weeks

    def list_available_weeks(self, vault_identifier: Optional[str] = None) -> Dict[str, Any]:
        """Devuelve la lista de semanas disponibles en el vault."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        return {"weeks": self._collect_available_weeks(vault_path, mgr)}

    def create_next_week(
        self,
        vault_identifier: Optional[str] = None,
        weight: Optional[float] = None,
        year: Optional[int] = None,
        week_number: Optional[int] = None
    ) -> Dict[str, Any]:
        """Crea la siguiente bitácora semanal (o una específica), arrastrando pendientes e inyectando recurrentes."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)

        available = self._collect_available_weeks(vault_path, mgr)
        prev_week: Optional[WeekSchedule] = None
        prev_prev_week: Optional[WeekSchedule] = None

        if year is not None and week_number is not None:
            target_year, target_week = int(year), int(week_number)
            if available:
                latest = available[0]
                prev_week = mgr.load_week(latest["year"], latest["week_number"], reload=True)
                if len(available) > 1:
                    second = available[1]
                    prev_prev_week = mgr.load_week(second["year"], second["week_number"], reload=True)
        elif available:
            latest = available[0]
            prev_week = mgr.load_week(latest["year"], latest["week_number"], reload=True)
            if prev_week:
                self._sync_week_from_markdown_if_exists(vault_path, prev_week, mgr)
            if len(available) > 1:
                second = available[1]
                prev_prev_week = mgr.load_week(second["year"], second["week_number"], reload=True)

            # Calcular lunes de la siguiente semana ISO
            first_day_latest = datetime.fromisocalendar(latest["year"], latest["week_number"], 1)
            next_monday = first_day_latest + timedelta(days=7)
            iso_y, iso_w, _ = next_monday.isocalendar()
            target_year, target_week = iso_y, iso_w
        else:
            now = datetime.now()
            target_year, target_week, _ = now.isocalendar()

        # Verificar configuración de días por semana del vault
        config_path = os.path.join(vault_path, "data", "config.yaml")
        days_count = 5
        if os.path.exists(config_path):
            try:
                with open(config_path, "r", encoding="utf-8") as f:
                    cfg = yaml.safe_load(f) or {}
                    vault_type = cfg.get("vault_type", "work")
                    days_count = cfg.get("days_per_week", 7 if vault_type == "personal" else 5)
            except Exception:
                pass

        settings = SettingsManager(vault_path)

        first_day = datetime.fromisocalendar(target_year, target_week, 1)
        days = []
        for d_idx in range(days_count):
            cur_date = first_day + timedelta(days=d_idx)
            loc, note = settings.get_location_for_date(cur_date, target_week)
            days.append(DaySchedule(
                day_number=cur_date.day,
                location_emoji=loc or "🏠",
                location_note=note,
                task_ids=[]
            ))

        existing = mgr.load_week(target_year, target_week, reload=True)
        if existing:
            new_week = existing
            if weight is not None:
                new_week.weight = weight
        else:
            new_week = WeekSchedule(
                year=target_year,
                week_number=target_week,
                month=first_day.month,
                weight=weight,
                days=days,
                week_task_ids=[],
                topic_ids=list(prev_week.topic_ids) if prev_week and prev_week.topic_ids else [],
                note_ids=[]
            )

        rolled_count = 0
        if prev_week and (prev_week.year != new_week.year or prev_week.week_number != new_week.week_number):
            rolled_count = mgr.rollover_week_to_new_week(prev_week, new_week, prev_prev_week=prev_prev_week)

        injected_recurring = mgr.apply_recurring_tasks(new_week)
        mgr.prune_tasks_older_than_two_weeks(new_week)
        mgr.save_week(new_week)
        self._render_and_save_week_md(vault_path, new_week, mgr)

        # Actualizar archivo de Backlog si hubo tareas desagendadas
        backlog_path = os.path.join(vault_path, "[📋PROJECTS]✅BackLog.md")
        BitacoraRenderer.render_and_save_backlog(mgr, backlog_path, scheduled_task_ids=mgr.get_scheduled_task_ids())

        return {
            "success": True,
            "year": new_week.year,
            "week_number": new_week.week_number,
            "month": new_week.month,
            "rolled_tasks": rolled_count,
            "injected_recurring": injected_recurring,
            "file": os.path.basename(generate_filename(new_week.year, new_week.month, new_week.week_number, directory=vault_path))
        }

    def add_extra_day(
        self,
        vault_identifier: Optional[str] = None,
        day_number: Optional[int] = None,
        emoji: str = "🛠️",
        note: Optional[str] = "Intervención",
        year: Optional[int] = None,
        week_number: Optional[int] = None
    ) -> Dict[str, Any]:
        """Añade un día extra (ej. sábado/domingo de guardia o intervención) a la semana."""
        if day_number is None:
            raise ValueError("El número de día (1-31) es obligatorio.")
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        week = self._get_or_create_week(vault_path, mgr, year=year, week_number=week_number)
        self._sync_week_from_markdown_if_exists(vault_path, week, mgr)

        new_day = mgr.add_day_to_week(
            week=week,
            day_number=int(day_number),
            location_emoji=emoji or "🛠️",
            location_note=note.strip() if note and note.strip() else None
        )
        self._render_and_save_week_md(vault_path, week, mgr)
        return {
            "success": True,
            "day": {
                "day_number": new_day.day_number,
                "location_emoji": new_day.location_emoji,
                "location_note": new_day.location_note
            }
        }

    def set_week_weight(
        self,
        vault_identifier: Optional[str] = None,
        weight: Optional[Any] = None,
        year: Optional[int] = None,
        week_number: Optional[int] = None
    ) -> Dict[str, Any]:
        """Actualiza el peso semanal (⚖️ kg) en la semana activa."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        week = self._get_or_create_week(vault_path, mgr, year=year, week_number=week_number)
        self._sync_week_from_markdown_if_exists(vault_path, week, mgr)

        if weight is None or str(weight).strip() == "":
            week.weight = None
        else:
            try:
                week.weight = float(str(weight).replace(",", ".").strip())
            except ValueError:
                raise ValueError("El peso debe ser un valor numérico válido (ej: 81.5).")

        mgr.save_week(week)
        self._render_and_save_week_md(vault_path, week, mgr)
        return {
            "success": True,
            "year": week.year,
            "week_number": week.week_number,
            "weight": week.weight
        }

    def sync_all_weeks(self, vault_identifier: Optional[str] = None) -> Dict[str, Any]:
        """Sincroniza todas las bitácoras semanales Markdown del vault hacia YAML."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        sync_service = MarkdownSyncService(mgr, vault_path)

        synced_files = []
        if os.path.exists(vault_path):
            for fname in sorted(os.listdir(vault_path)):
                m = re.match(r"^\[(\d{4})\]\[(\d{2})\]Week(\d{2})\.md$", fname)
                if m:
                    y, _, w = int(m.group(1)), int(m.group(2)), int(m.group(3))
                    full_path = os.path.join(vault_path, fname)
                    sync_service.sync_week_from_markdown(full_path, y, w)
                    synced_files.append(fname)

        return {
            "success": True,
            "count": len(synced_files),
            "files": synced_files
        }

    def apply_calendar(
        self,
        vault_identifier: Optional[str] = None,
        year: Optional[int] = None,
        week_number: Optional[int] = None
    ) -> Dict[str, Any]:
        """Reaplica las reglas de work_calendar.yaml (festivos, vacaciones, ubicaciones) a la semana."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        week = self._get_or_create_week(vault_path, mgr, year=year, week_number=week_number)
        self._sync_week_from_markdown_if_exists(vault_path, week, mgr)

        settings = SettingsManager(vault_path)

        changed = mgr.apply_calendar_to_week(week, settings)
        mgr.save_week(week)
        self._render_and_save_week_md(vault_path, week, mgr)
        return {
            "success": True,
            "changed": changed,
            "year": week.year,
            "week_number": week.week_number
        }

    def get_week_delete_preview(
        self,
        vault_identifier: Optional[str] = None,
        year: int = 0,
        week_number: int = 0,
    ) -> Dict[str, Any]:
        """Devuelve el impacto de eliminar una semana concreta (.md, .yaml, entidades exclusivas vs compartidas)."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        return mgr.analyze_week_deletion(int(year), int(week_number), vault_root=vault_path)

    def delete_week(
        self,
        vault_identifier: Optional[str] = None,
        year: int = 0,
        week_number: int = 0,
        delete_exclusive_entities: bool = False,
    ) -> Dict[str, Any]:
        """Elimina una semana completa (.md + .yaml) y opcionalmente sus entidades exclusivas."""
        vault_path = self.resolve_vault_path(vault_identifier)
        mgr = self.get_entity_manager(vault_path)
        return mgr.delete_week(
            int(year),
            int(week_number),
            delete_exclusive_entities=bool(delete_exclusive_entities),
            vault_root=vault_path,
        )
