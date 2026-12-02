#!/usr/bin/env python
"""Export the default classification rules to web/src/data/rules.json."""

from __future__ import annotations

import json
import re
from pathlib import Path

from store_predict.pipeline.classification import ClassificationRule, build_default_rules

# Python-only regex syntax that JS (no `u` flag) cannot compile or interprets differently.
_FORBIDDEN = ("(?P", "(?i", "(?s", "(?x", "*+", "++", "?+", r"\A", r"\Z")
OUT = Path(__file__).parent.parent / "web" / "src" / "data" / "rules.json"


def export_rules(rules: list[ClassificationRule] | None = None) -> list[dict]:
    out = []
    for r in build_default_rules() if rules is None else rules:
        groups = {
            "vmName": r.vm_name_patterns,
            "os": r.os_patterns,
            "folder": r.folder_patterns,
        }
        for p in (p for ps in groups.values() for p in ps):
            if p.flags != (re.IGNORECASE | re.UNICODE):
                raise ValueError(
                    f"rule {r.name!r}: pattern compiled with flags {p.flags!r}, expected IGNORECASE|UNICODE"
                )
        sources = {k: [p.pattern for p in ps] for k, ps in groups.items()}
        for src in (s for ss in sources.values() for s in ss):
            bad = next((f for f in _FORBIDDEN if f in src), None)
            if bad:
                raise ValueError(f"rule {r.name!r}: pattern {src!r} uses unsupported syntax {bad!r}")
        out.append(
            {
                "name": r.name,
                "category": r.category,
                "subcategory": r.subcategory,
                "priority": r.priority,
                **sources,
                "matchMode": r.match_mode,
                "matchDescription": r.match_description,
            }
        )
    return out


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    data = export_rules()
    OUT.write_text(json.dumps(data, indent=2, sort_keys=True, ensure_ascii=False) + "\n")
    print(f"wrote {len(data)} rules to {OUT}")


if __name__ == "__main__":
    main()
