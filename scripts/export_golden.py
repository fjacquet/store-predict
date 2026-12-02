#!/usr/bin/env python
"""Run the Python engine on local samples and dump per-VM expected results to web/golden/*.json.

The output is the oracle the TypeScript engines are compared against. It is gitignored:
it is derived from customer samples and holds only hashed VM names.
"""

from __future__ import annotations

import dataclasses
import hashlib
import json
import tempfile
from pathlib import Path

import pandas as pd

from store_predict.config import DRR_CSV_PATH
from store_predict.pipeline.calculation import calculate
from store_predict.pipeline.classification import RuleRegistry, build_default_rules
from store_predict.pipeline.health_checks import run_health_checks
from store_predict.pipeline.ingestion import ingest_file, ingest_two_files
from store_predict.pipeline.layout_engine import generate_all_proposals
from store_predict.pipeline.layout_models import PlacementConstraints
from store_predict.pipeline.zip_extraction import extract_liveoptics_from_zip
from store_predict.services.drr_table import DRRTable

ROOT = Path(__file__).parent.parent
SAMPLES = ROOT / "samples"
OUT = ROOT / "web" / "golden"
PERF_KEYS = ("peak_iops", "avg_iops", "peak_throughput_mbs", "iops_8k_equivalent")


def _text(row: pd.Series, col: str) -> str:
    return str(row[col]) if col in row.index and pd.notna(row[col]) else ""


def _recommend_strategy(proposals: list) -> str:
    """Copied from store_predict.ui.pages.layout_page._recommend_strategy (NiceGUI page, not importable)."""
    if not proposals:
        return "uniform"
    all_categories: set[str] = set()
    for proposal in proposals:
        for ds in proposal.datastores:
            all_categories.update(ds.workload_types)
    if len(all_categories) <= 1:
        return "consolidation"
    for proposal in proposals:
        if proposal.strategy_name == "performance" and proposal.metrics.isolation_score > 0.5:
            return "performance"
    return "uniform"


def _health(df: pd.DataFrame, cats: list[str]) -> dict:
    result = run_health_checks(df.assign(workload_category=cats))
    return {
        "total_vms_checked": result.total_vms_checked,
        "findings": [
            {
                "check_id": f.check_id,
                "severity": str(f.severity),
                "affected_count": f.affected_count,
                "cluster_h": hashlib.sha256(f.cluster.encode("utf-8")).hexdigest()[:12] if f.cluster else "",
            }
            for f in result.findings
        ],
    }


def _layout(summary) -> tuple[list[dict], str]:
    proposals = generate_all_proposals(summary, PlacementConstraints())
    layout = [
        {
            "strategy": p.strategy_name,
            "ds_count": len(p.datastores),
            "vm_counts": [ds.vm_count for ds in p.datastores],
            "used_mib": [ds.used_capacity_mib for ds in p.datastores],
            "metrics": dataclasses.asdict(p.metrics),
        }
        for p in proposals
    ]
    return layout, _recommend_strategy(proposals)


def build_case(name: str, paths: list[Path], base: Path | None = None) -> dict:
    if len(paths) == 2:
        df = ingest_two_files(paths[0], paths[1])
    elif paths[0].suffix == ".zip":
        xlsx, _ = extract_liveoptics_from_zip(paths[0].read_bytes())
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "liveoptics.xlsx"
            p.write_bytes(xlsx)
            df = ingest_file(p)
    else:
        df = ingest_file(paths[0])

    registry = RuleRegistry(build_default_rules())
    drr_table = DRRTable.from_csv(DRR_CSV_PATH)
    vms: list[dict] = []
    rows: list[dict] = []
    for i, (_, row) in enumerate(df.iterrows()):
        vm_name = _text(row, "vm_name")
        res = registry.classify(vm_name, _text(row, "os_name"), _text(row, "vm_description"), _text(row, "vm_folder"))
        drr = drr_table.get_ratio(res.category, res.subcategory)
        calc_row = {
            "vm_name": vm_name,
            "workload_category": res.category,
            "provisioned_mib": row["provisioned_mib"],
            "in_use_mib": row["in_use_mib"],
            "drr": drr,
            "num_cpus": row.get("num_cpus"),
            "memory_mib": row.get("memory_mib"),
            **{k: row.get(k) for k in PERF_KEYS},
        }
        rows.append(calc_row)
        vms.append(
            {
                "i": i,
                "h": hashlib.sha256(vm_name.encode("utf-8")).hexdigest()[:12],
                "cat": res.category,
                "sub": res.subcategory,
                "rule": res.rule_name,
                "conf": res.confidence,
                "drr": drr,
            }
        )
    summary = calculate(rows)
    for vm, calc in zip(vms, summary.vm_calculations, strict=True):
        vm["prov"] = calc.provisioned_mib
        vm["inuse"] = calc.in_use_mib
        vm["req"] = calc.required_mib
    layout, recommended = _layout(summary)
    return {
        "case": name,
        "inputs": [p.relative_to(base).as_posix() if base else p.name for p in paths],
        "vms": vms,
        "summary": {
            "total_vms": summary.total_vms,
            "total_provisioned_mib": summary.total_provisioned_mib,
            "total_in_use_mib": summary.total_in_use_mib,
            "total_required_mib": summary.total_required_mib,
            "weighted_avg_drr": summary.weighted_avg_drr,
            "groups": [
                [g.category, g.drr, g.vm_count, g.total_provisioned_mib, g.total_required_mib]
                for g in summary.workload_groups
            ],
        },
        "health": _health(df, [v["cat"] for v in vms]),
        "layout": layout,
        "recommended": recommended,
    }


def load_cases(manifest: Path) -> dict[str, list[Path]] | None:
    """Case id -> sample paths from the gitignored manifest (sample-relative); None if absent."""
    if not manifest.exists():
        return None
    raw = json.loads(manifest.read_text())
    cases = {k: [SAMPLES / rel for rel in v] for k, v in raw.items()}
    if "liveoptics" in cases:  # derived: both engines parse the same CSV
        csv = SAMPLES / "golden-liveoptics.csv"
        if cases["liveoptics"][0].exists():
            pd.read_excel(cases["liveoptics"][0], sheet_name="VMs").to_csv(csv, index=False)
        cases["liveoptics_csv"] = [csv]
    return cases


def main() -> None:
    cases = load_cases(SAMPLES / "golden-cases.json")
    if cases is None:
        print("skip: samples/golden-cases.json not found (maps case id -> sample-relative paths)")
        return
    OUT.mkdir(parents=True, exist_ok=True)
    for name, paths in cases.items():
        if not all(p.exists() for p in paths):
            print(f"skip {name}: missing input")
            continue
        case = build_case(name, paths, SAMPLES)
        (OUT / f"{name}.json").write_text(json.dumps(case, indent=1) + "\n")
        print(f"wrote {name}: {case['summary']['total_vms']} VMs")


if __name__ == "__main__":
    main()
