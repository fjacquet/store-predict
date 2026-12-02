"""Tests for scripts/export_rules.py (rules exported as data for the TS app)."""

from __future__ import annotations

import importlib.util
import re
from pathlib import Path

import pytest

from store_predict.pipeline.classification import ClassificationRule, build_default_rules

_SPEC = importlib.util.spec_from_file_location(
    "export_rules", Path(__file__).parent.parent / "scripts" / "export_rules.py"
)
assert _SPEC and _SPEC.loader
export_rules_mod = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(export_rules_mod)


def test_export_covers_all_rules() -> None:
    rules = build_default_rules()
    out = export_rules_mod.export_rules()
    assert [r["priority"] for r in out] == [r.priority for r in rules]
    assert [r["name"] for r in out] == [r.name for r in rules]
    assert any(r["name"] == "default" and r["priority"] == 999 for r in out)


def test_export_rejects_python_only_syntax() -> None:
    bad = ClassificationRule(
        name="bad-rule",
        category="c",
        subcategory="s",
        priority=1,
        vm_name_patterns=(re.compile(r"(?P<x>abc)"),),
    )
    with pytest.raises(ValueError, match="bad-rule"):
        export_rules_mod.export_rules([bad])


def test_patterns_are_pattern_source() -> None:
    out = export_rules_mod.export_rules()
    win = next(r for r in out if r["name"] == "Windows Server (OS fallback)")
    assert win["os"] == ["windows server"]
    assert win["matchMode"] == "any"
