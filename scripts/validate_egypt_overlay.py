#!/usr/bin/env python3
"""
Task 2 (Updated v1.1.0): 7-Line Egyptian Standalone Visual Chart Validator & Manifest Updater.

Validates app/data/egypt_overlay_guide.json:
  - Enforces metadata.display_only === true and metadata.alert_eligible === false
  - Enforces 7 full percentile lines (p3, p10, p25, p50, p75, p90, p97) for WFA/LFA/HFA/WFL/HCFA
    and 9 lines (adding p85, p95) for BMIFA
  - Enforces strictly ascending x_value, strict percentile ordering without crossings,
    and age clipping at 18 years (216 months)
  - Updates app/data/data_manifest.json with SHA-256 checksum while preserving WHO/CDC entries
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import math
import sys
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

EXPECTED_METRICS: dict[str, dict[str, Any]] = {
    "wfa": {"cols": 8, "p50_idx": 3, "min_x": 0, "max_x": 216, "max_step_delta": 12.0, "monotonic_p50": True},
    "lfa": {"cols": 8, "p50_idx": 3, "min_x": 0, "max_x": 24, "max_step_delta": 10.0, "monotonic_p50": True},
    "hfa": {"cols": 8, "p50_idx": 3, "min_x": 24, "max_x": 216, "max_step_delta": 10.0, "monotonic_p50": True},
    "wfl": {"cols": 8, "p50_idx": 3, "min_x": 47, "max_x": 91, "max_step_delta": 2.5, "monotonic_p50": True},
    "hcfa": {"cols": 8, "p50_idx": 3, "min_x": 0, "max_x": 36, "max_step_delta": 6.0, "monotonic_p50": True},
    "bmifa": {"cols": 10, "p50_idx": 3, "min_x": 24, "max_x": 216, "max_step_delta": 2.5, "monotonic_p50": False},
}


def validate_percentile_ordering(payload: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    tables = payload.get("tables")
    if not isinstance(tables, dict):
        return ["Missing or invalid top-level 'tables' object."]

    for metric, spec in EXPECTED_METRICS.items():
        metric_obj = tables.get(metric)
        if not isinstance(metric_obj, dict):
            errors.append(f"Missing metric table '{metric}'.")
            continue

        expected_cols = spec["cols"]
        p50_idx = spec["p50_idx"]
        max_step = spec["max_step_delta"]
        monotonic_p50 = spec["monotonic_p50"]

        for sex in ("male", "female"):
            rows = metric_obj.get(sex)
            if not isinstance(rows, list) or len(rows) < 2:
                errors.append(f"{metric}/{sex}: expected a list with at least 2 rows.")
                continue

            prev_x: float | None = None
            prev_vals: list[float] | None = None

            for idx, row in enumerate(rows):
                if not isinstance(row, list) or len(row) != expected_cols:
                    errors.append(f"{metric}/{sex}[{idx}]: expected {expected_cols} columns, got {len(row) if isinstance(row, list) else row}.")
                    continue
                if not all(isinstance(v, (int, float)) and math.isfinite(v) for v in row):
                    errors.append(f"{metric}/{sex}[{idx}]: contains non-finite value.")
                    continue

                x_val = float(row[0])
                p_vals = [float(v) for v in row[1:]]

                if any(v <= 0.0 for v in p_vals):
                    errors.append(f"{metric}/{sex}[{idx}] (x={x_val}): values must be > 0.")
                if prev_x is not None and x_val <= prev_x:
                    errors.append(f"{metric}/{sex}[{idx}]: x={x_val} is not strictly greater than {prev_x}.")
                for j in range(1, len(p_vals)):
                    if p_vals[j] <= p_vals[j - 1]:
                        errors.append(f"{metric}/{sex}[{idx}] (x={x_val}): percentile crossing detected in {p_vals}.")

                if prev_vals is not None:
                    if monotonic_p50 and p_vals[p50_idx] < prev_vals[p50_idx]:
                        errors.append(f"{metric}/{sex}[{idx}] (x={x_val}): p50 decreased from {prev_vals[p50_idx]} to {p_vals[p50_idx]}.")
                    for j, (cur_v, old_v) in enumerate(zip(p_vals, prev_vals)):
                        if abs(cur_v - old_v) > max_step:
                            errors.append(f"{metric}/{sex}[{idx}] (x={x_val}): sudden jump {abs(cur_v - old_v):.2f} > {max_step} at col {j + 1}.")

                prev_x = x_val
                prev_vals = p_vals

    return errors


def validate_age_clipping_18y(payload: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    meta = payload.get("metadata")
    if not isinstance(meta, dict):
        return ["Missing or invalid 'metadata' object."]

    if meta.get("display_only") is not True:
        errors.append("Firewall violation: metadata.display_only MUST be true.")
    if meta.get("alert_eligible") is not False:
        errors.append("Firewall violation: metadata.alert_eligible MUST be false.")
    if meta.get("max_age_months") != 216:
        errors.append(f"metadata.max_age_months must be 216, got {meta.get('max_age_months')}.")

    tables = payload.get("tables", {})
    for metric, spec in EXPECTED_METRICS.items():
        metric_obj = tables.get(metric, {})
        for sex in ("male", "female"):
            rows = metric_obj.get(sex)
            if not isinstance(rows, list) or not rows:
                continue
            if rows[0][0] != spec["min_x"]:
                errors.append(f"{metric}/{sex}: expected start x={spec['min_x']}, got {rows[0][0]}.")
            if rows[-1][0] != spec["max_x"]:
                errors.append(f"{metric}/{sex}: expected clipped end x={spec['max_x']}, got {rows[-1][0]}.")
            if metric != "wfl" and rows[-1][0] > 216:
                errors.append(f"{metric}/{sex}: exceeds 216m clip boundary.")
    return errors


def _sha256_file(filepath: Path) -> str:
    h = hashlib.sha256()
    with filepath.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def update_manifest(overlay_path: Path, manifest_path: Path, payload: dict[str, Any]) -> Path:
    now_iso = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    manifest: dict[str, Any] = {"schema_version": payload.get("schema_version", "1.1.0"), "updated_at": now_iso, "files": {}}
    if manifest_path.exists():
        loaded = json.loads(manifest_path.read_text(encoding="utf-8"))
        if isinstance(loaded, dict):
            manifest = loaded
            if not isinstance(manifest.get("files"), dict):
                manifest["files"] = {}

    row_counts = {
        metric: {sex: len(rows) for sex, rows in sexes.items()}
        for metric, sexes in payload["tables"].items()
    }
    manifest["updated_at"] = now_iso
    manifest["files"][overlay_path.name] = {
        "standard": "Egyptian Growth Charts (7-Line Standalone Visual Reference Only)",
        "display_only": True,
        "alert_eligible": False,
        "sha256": _sha256_file(overlay_path),
        "generated_at": now_iso,
        "source_files": ["Growth Charts_261226_145500.pdf (12 scanned panels)"],
        "row_counts": row_counts,
    }
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate 7-line egypt_overlay_guide.json.")
    parser.add_argument("--overlay-file", type=Path, default=Path("app/data/egypt_overlay_guide.json"))
    parser.add_argument("--manifest-file", type=Path, default=Path("app/data/data_manifest.json"))
    parser.add_argument("--no-manifest-update", action="store_true")
    args = parser.parse_args()

    payload = json.loads(args.overlay_file.read_text(encoding="utf-8"))
    errs = validate_percentile_ordering(payload) + validate_age_clipping_18y(payload)
    if errs:
        print(f"[FAIL] {len(errs)} error(s):", file=sys.stderr)
        for e in errs:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print("[PASS] 7-line Egyptian chart data validated cleanly (display_only=True, clipped <= 18y).")
    if not args.no_manifest_update:
        update_manifest(args.overlay_file, args.manifest_file, payload)
        print(f"[OK] Updated checksum in {args.manifest_file}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
