#!/usr/bin/env python3
"""Mixins de servicio modulares para BracketsWebService."""

from web.services.weeks_mixin import WeeksServiceMixin
from web.services.planning_mixin import PlanningServiceMixin
from web.services.calendar_consolidate_mixin import CalendarConsolidateServiceMixin

__all__ = [
    "WeeksServiceMixin",
    "PlanningServiceMixin",
    "CalendarConsolidateServiceMixin",
]
