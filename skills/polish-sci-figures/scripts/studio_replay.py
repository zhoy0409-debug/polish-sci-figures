"""Replay embedded data and optionally compare explicit local source files."""
from __future__ import annotations

import contextlib
import hashlib
import json
import math
from pathlib import Path
import sys


_METADATA = {"data_revision", "source_file", "source_sha256", "source_sheet", "source_options",
             "font", "axis_controls", "synthetic_example", "input", "generated_at", "updated_at"}


def changes(old, new, path=""):
    if isinstance(old, dict) and isinstance(new, dict):
        for name in sorted(set(old) | set(new)):
            if not path and name in _METADATA:
                continue
            field = f"{path}.{name}" if path else name
            if name not in old or name not in new:
                yield field
            else:
                yield from changes(old[name], new[name], field)
    elif isinstance(old, list) and isinstance(new, list):
        if len(old) != len(new):
            yield f"{path}.length"
        for index, (a, b) in enumerate(zip(old, new)):
            yield from changes(a, b, f"{path}[{index}]")
    elif type(old) in (float, int) and type(new) in (float, int):
        if not math.isclose(old, new, rel_tol=1e-10, abs_tol=0):
            yield path
    elif old != new or type(old) is not type(new):
        yield path


def digest(rows):
    canonical = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode()
    return hashlib.sha256(canonical).hexdigest()


def replay_panel(asset, state, draft):
    from studio_server import regenerate, validate_table
    rows = (asset.get("table") or {}).get("rows")
    recipe = asset.get("recipe")
    if draft is not None:
        return {"status": "blocked", "reason": "There is an uncommitted data draft."}
    if not recipe or not rows:
        return {"status": "skipped", "reason": "No embedded data table and supported recipe."}
    validate_table(recipe, rows)
    key = asset["table"].get("sha256")
    record = state.get("statistics") or {}
    if record and (record.get("binding") != "current" or record.get("stale")
                   or record.get("tableKey") != key or not record.get("config")):
        return {"status": "blocked", "reason": "The statistical record needs reconfirmation."}
    source = asset["table"].get("source") or {}
    original = rows
    discovery = asset.get("discovery") or {}
    if discovery.get("tableKey") == key and discovery.get("sourceRows"):
        original = discovery["sourceRows"]
    if source.get("rowsSha256") and source["rowsSha256"] != digest(original):
        return {"status": "blocked", "reason": "Embedded source table fingerprint changed."}
    # Do not follow a stored path or command. The same allowlisted renderer
    # used by Studio works in a private temporary directory from supplied rows.
    current = regenerate(recipe, rows, record.get("config"))
    if current["table"]["rows"] != rows:
        raise ValueError("Renderer changed the submitted table")
    analysis = asset.get("analysis") or {}
    revision = analysis.get("data_revision") or {}
    if revision.get("source_sha256") and revision["source_sha256"] != current["table"]["sha256"]:
        return {"status": "blocked", "reason": "Rendered table differs from the confirmed revision."}
    fields = list(changes(analysis, current["analysis"]))
    if record:
        fields.extend(changes(record.get("analysis"), current["statistics"]["analysis"], "statistics"))
        if record.get("data_sha256") and record.get("data_sha256") != current["statistics"]["data_sha256"]:
            fields.append("statistics.data_sha256")
    if not analysis and not record:
        return {"status": "skipped", "reason": "No saved analysis to compare."}
    return {"status": "changed" if fields else "matched", "rows": len(rows) - 1,
            "rows_sha256": digest(rows), "source_sha256": source.get("sha256") or key,
            "statistics_replayed": bool(record), "changed_count": len(fields), "changed_fields": fields[:24]}


def replay(payload):
    if not isinstance(payload, dict):
        raise ValueError("Expected a Studio project")
    project = payload.get("project", payload)
    if not isinstance(project, dict) or project.get("schema") != "figure-studio/1":
        raise ValueError("Unsupported project schema")
    state = payload.get("state", project.get("initialState"))
    drafts = payload.get("dataDrafts", {})
    if not isinstance(state, dict) or not isinstance(drafts, dict) or not isinstance(state.get("panels"), dict):
        raise ValueError("Invalid project state")
    order = state.get("order")
    panels = project.get("panels")
    if (not isinstance(order, list) or not 1 <= len(order) <= 24 or not all(isinstance(k, str) for k in order)
            or len(set(order)) != len(order) or not isinstance(panels, list)
            or not all(isinstance(p, dict) and isinstance(p.get("id"), str) for p in panels)):
        raise ValueError("Invalid project panel list")
    by_id = {p["id"]: p for p in panels}
    if len(by_id) != len(panels) or not all(k in by_id and isinstance(state["panels"].get(k), dict) for k in order):
        raise ValueError("Missing or duplicate panel")
    results = []
    with contextlib.redirect_stdout(sys.stderr):
        for key in order:
            try:
                result = replay_panel(by_id[key], state["panels"][key], drafts.get(key))
            except (ValueError, TypeError, KeyError, IndexError, AttributeError, OSError, ArithmeticError) as exc:
                result = {"status": "blocked", "reason": str(exc)[:300]}
            results.append({"id": key, **result})
    return results


def check_external(payload, path):
    """Compare an explicitly supplied local file with the relevant active panels.

    This report never follows filenames from the project, emits cell contents
    or substitutes fresh rows into the analysis being replayed.
    """
    from table_input import Worksheet, read_rows
    if not path.is_file() or path.stat().st_size > 2_000_000 or path.suffix.lower() not in {".xlsx", ".csv", ".tsv"}:
        raise ValueError("Choose a local CSV, TSV or XLSX file up to 2 MB.")
    raw = path.read_bytes()
    file_hash = hashlib.sha256(raw).hexdigest()
    project = payload.get("project", payload)
    state = payload.get("state", project.get("initialState"))
    active = {a["id"]: a for a in project["panels"] if a["id"] in state["order"]}
    checks = []
    reads = {}
    for panel_id in state["order"]:
        asset = active[panel_id]
        table = asset.get("table") or {}
        src = table.get("source")
        # Earlier projects stored the file digest directly on the table.
        # Never infer workbook read settings, overwrite rows, or follow a saved path.
        if src is None and table and (table.get("name") == path.name or table.get("sha256") == file_hash):
            same_file = table.get("sha256") == file_hash
            check = {"panel": panel_id, "file_matches": same_file, "legacy": True,
                     "status": "metadata_missing"}
            checks.append(check)
            if path.suffix.lower() not in (".csv", ".tsv") or not table.get("sha256"):
                continue
            try:
                rows = read_rows(path, raw=raw)[0]
                original = table.get("rows")
                if original and rows:
                    check["rows_match"] = rows == original
                    check["status"] = ("matched" if same_file else "file_changed") if rows == original else "changed"
            except (OSError, ValueError, TypeError, IndexError):
                check["status"] = "blocked"
            continue
        if not isinstance(src, dict) or src.get("kind") not in ("csv", "tsv", "xlsx"):
            continue
        same_file = src.get("sha256") == file_hash
        if not same_file and src.get("name") != path.name:
            continue
        check = {"panel": panel_id, "file_matches": same_file}
        checks.append(check)
        try:
            if src["kind"] != path.suffix[1:].lower():
                raise ValueError("Unexpected file type.")
            sheet = None
            options = {}
            if src["kind"] == "xlsx":
                sheet = src["sheet"]
                options = {"headerRow": src["headerRow"], "choices": src.get("choices", {})}
                if not isinstance(sheet, str) or not isinstance(options["choices"], dict):
                    raise ValueError("Invalid workbook settings.")
            key = json.dumps([sheet, options], sort_keys=True)
            if key not in reads:
                reads[key] = read_rows(path, Worksheet(sheet, options), raw=raw)[0]
            rows = reads[key]
            mapped = src.get("mapping")
            if mapped is not None:
                targets, indices = mapped["targets"], mapped["indices"]
                if (rows[0] != mapped["headers"] or not isinstance(indices, list)
                        or not isinstance(targets, list) or not targets or len(indices) != len(targets)
                        or not all(isinstance(v, str) and v.strip() for v in targets)
                        or len(set(targets)) != len(targets)
                        or not all(type(i) is int and 0 <= i < len(rows[0]) for i in indices)
                        or len(set(indices)) != len(indices)):
                    raise ValueError("Review source mapping.")
                rows = [targets, *([row[i] for i in indices] for row in rows[1:])]
            discovery = asset.get("discovery") or {}
            original = table["rows"]
            if discovery.get("tableKey") == table.get("sha256") and discovery.get("sourceRows"):
                original = discovery["sourceRows"]
            if not original or original[0] != rows[0] or src.get("rowsSha256") != digest(original):
                raise ValueError("Inconsistent source or headers.")
            check["rows_match"] = rows == original
            check["source_rows"] = len(rows) - 1
            check["embedded_rows"] = len(original) - 1
            if rows != original:
                check["status"] = "changed"
            else:
                check["status"] = "matched" if same_file else "file_changed"
        except (ValueError, KeyError, AttributeError, TypeError, IndexError, ArithmeticError, OSError):
            check["status"] = "blocked"
    return checks or [{"panel": None, "status": "unmatched"}]


def run(args, emit, finding):
    path = Path(args.project)
    if path.stat().st_size > 200_000_000:
        raise ValueError("Project exceeds 200 MB")
    payload = json.loads(path.read_text(encoding="utf-8-sig"))
    results = replay(payload)
    items = []
    for result in results:
        status = result["status"]
        message = result.get("reason") or ("Changed fields: " + ", ".join(result["changed_fields"])
                                           if status == "changed" else "Analysis records match")
        items.append(finding({"matched": "PASS", "skipped": "MANUAL_REVIEW"}.get(status, "FAIL"),
                             "REPLAY_" + status.upper(), result["id"], message, manual_review=status == "skipped"))
    if all(r["status"] == "skipped" for r in results):
        items.append(finding("FAIL", "REPLAY_EMPTY", "Project", "No comparable analyses"))
    extra = {"panels": results, "scope": "active embedded recipes and analysis records"}
    if getattr(args, "source", None):
        descriptions = {
            "matched": ("PASS", "Source file and mapped cells match."),
            "file_changed": ("WARN", "File bytes changed but mapped cells match. Review import choices."),
            "changed": ("FAIL", "Source cells differ from the saved project. Check local edits and refresh."),
            "blocked": ("FAIL", "Unable to verify. Review headers, mapping and workbook choices in Studio."),
            "metadata_missing": ("FAIL", "Legacy table lacks verified import settings. Review and re-link a copy in Studio."),
            "unmatched": ("FAIL", "No active source matches this filename or file fingerprint."),
        }
        extra["sources"] = []
        for index, supplied in enumerate(args.source, 1):
            for check in check_external(payload, Path(supplied)):
                level, message = descriptions[check["status"]]
                label = f"Source {index}" + (" / " + check["panel"] if check["panel"] else "")
                items.append(finding(level, "SOURCE_" + check["status"].upper(), label, message,
                                     manual_review=level != "PASS"))
                extra["sources"].append({"input": index, **check})
    return emit(items, args.json, extra)
