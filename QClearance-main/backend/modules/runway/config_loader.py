"""Configuration loaders for Phase-II runway sequencing."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from backend.models.runway import PriorityConfig, RunwayConfig

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"


def load_runway_defaults() -> dict[str, Any]:
    with (DATA_DIR / "runway_config.json").open("r", encoding="utf-8") as fh:
        return json.load(fh)


def load_default_runway_config() -> RunwayConfig:
    return RunwayConfig(**load_runway_defaults()["runway"])


def load_aircraft_fuzzy_config() -> dict[str, Any]:
    with (DATA_DIR / "aircraft_fuzzy_config.json").open("r", encoding="utf-8") as fh:
        return json.load(fh)


def load_aircraft_priority_config() -> PriorityConfig:
    with (DATA_DIR / "aircraft_topsis_config.json").open("r", encoding="utf-8") as fh:
        raw = json.load(fh)
    return PriorityConfig(
        criteria=raw["criteria"],
        priority_mode=raw.get("priority_mode", "topsis_only"),
        blend_alpha=raw.get("blend_alpha", 0.35),
        emergency_threshold=raw.get("emergency_threshold", 7.0),
    )
