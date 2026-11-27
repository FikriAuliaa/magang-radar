"""Guards the files shared with web/ against drift from the Python implementation."""

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import export_shared


def test_skill_aliases_json_matches_python():
    if not export_shared.ALIASES_JSON.exists():
        pytest.skip("web/ not checked out")
    shared = json.loads(export_shared.ALIASES_JSON.read_text())
    assert shared == export_shared._SKILL_ALIASES, "run: uv run python scripts/export_shared.py"


def test_text_cases_json_matches_python():
    stored = json.loads(export_shared.TEXT_CASES_JSON.read_text())
    assert stored == export_shared.build_text_cases(), "run: uv run python scripts/export_shared.py"
