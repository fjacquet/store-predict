"""Golden oracle export: shape of one case built from a synthetic RVTools workbook."""

from __future__ import annotations

import importlib.util
import re
from pathlib import Path

from openpyxl import Workbook

SCRIPT = Path(__file__).parent.parent / "scripts" / "export_golden.py"


def _load():
    spec = importlib.util.spec_from_file_location("export_golden", SCRIPT)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_golden_case_shape(tmp_path):
    wb = Workbook()
    ws = wb.active
    ws.title = "vInfo"
    ws.append(["VM", "OS according to the VMware Tools", "Provisioned MiB", "In Use MiB", "Template", "Powerstate"])
    ws.append(["SQL01", "Microsoft Windows Server 2019 (64-bit)", 102400, 51200, False, "poweredOn"])
    ws.append(["host01", "Ubuntu Linux (64-bit)", 20480, 10240, False, "poweredOn"])
    ws.append(["zzz", None, 1000, 500, False, "poweredOn"])
    path = tmp_path / "rv.xlsx"
    wb.save(path)

    case = _load().build_case("synthetic", [path])

    assert case["case"] == "synthetic"
    assert case["inputs"] == ["rv.xlsx"]
    assert [v["conf"] for v in case["vms"]] == ["rule_match", "os_fallback", "default"]
    assert case["vms"][2]["drr"] == 5.0
    assert all(re.fullmatch(r"[0-9a-f]{12}", v["h"]) for v in case["vms"])
    assert case["summary"]["total_vms"] == 3
    assert sum(g[2] for g in case["summary"]["groups"]) == 3


def test_inputs_relative_to_base(tmp_path):
    wb = Workbook()
    ws = wb.active
    ws.title = "vInfo"
    ws.append(["VM", "OS according to the VMware Tools", "Provisioned MiB", "In Use MiB", "Template", "Powerstate"])
    ws.append(["a", None, 1000, 500, False, "poweredOn"])
    (tmp_path / "sub").mkdir()
    wb.save(tmp_path / "sub" / "rv.xlsx")
    case = _load().build_case("x", [tmp_path / "sub" / "rv.xlsx"], tmp_path)
    assert case["inputs"] == ["sub/rv.xlsx"]


def test_missing_manifest_returns_none(tmp_path):
    assert _load().load_cases(tmp_path / "nope.json") is None


def test_golden_case_has_health_and_layout(tmp_path):
    wb = Workbook()
    ws = wb.active
    ws.title = "vInfo"
    ws.append(["VM", "OS according to the VMware Tools", "Provisioned MiB", "In Use MiB", "Template", "Powerstate"])
    ws.append(["SQL01", "Microsoft Windows Server 2019 (64-bit)", 102400, 51200, False, "poweredOn"])
    ws.append(["host01", "Ubuntu Linux (64-bit)", 20480, 10240, False, "poweredOn"])
    ws.append(["zzz", None, 1000, 500, False, "poweredOn"])
    path = tmp_path / "rv.xlsx"
    wb.save(path)

    case = _load().build_case("synthetic", [path])

    assert isinstance(case["health"]["findings"], list)
    assert case["health"]["total_vms_checked"] == 3
    for f in case["health"]["findings"]:
        assert set(f) == {"check_id", "severity", "affected_count", "cluster_h"}
    blob = str(case["health"]) + str(case["layout"])
    assert not any(n in blob for n in ("SQL01", "host01", "zzz"))
    assert [p["strategy"] for p in case["layout"]] == ["consolidation", "performance", "uniform"]
    assert all(len(p["vm_counts"]) == p["ds_count"] == len(p["used_mib"]) for p in case["layout"])
    assert case["layout"][0]["metrics"]["total_ds_count"] == case["layout"][0]["ds_count"]
    assert case["recommended"] in {"consolidation", "performance", "uniform"}
