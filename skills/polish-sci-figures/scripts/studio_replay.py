"""Replay embedded data and optionally compare explicit local source files."""
from __future__ import annotations

import contextlib
from collections import Counter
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
    if isinstance(payload.get("candidates"), list) and "profile" in payload:
        if any(isinstance(row, dict) and row.get("renderer_status") == "rendered" for row in payload["candidates"]):
            raise ValueError("这是选图报告，请打开 figure-discovery.project.json 或从网页预览保存工程 / Use figure-discovery.project.json or save a project from the HTML preview.")
        raise ValueError("这是选图报告，请先确认研究条件并用 discover --out 生成工程 / Resolve the inputs and use discover --out to create a project.")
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


def source_key(asset, header, discovery=None):
    """Use a saved role binding, never a lucky unique column or a row number."""
    recipe = asset.get("recipe") or {}
    if discovery:
        declared = discovery.get("declarations") or {}
        roles = declared.get("roles") or {}
        if declared.get("unit_confirmed") is not True or not isinstance(roles, dict):
            return ()
        design = declared.get("design")
        names = [roles.get("unit")]
        if design == "paired" and not (roles.get("before") and roles.get("after")):
            names.append(roles.get("group"))
        elif design == "repeated":
            names.append(roles.get("time"))
        elif design not in ("independent", "paired"):
            return ()
    elif recipe.get("design") in ("independent", "paired"):
        names = [recipe.get("subject")]
        if recipe["design"] == "paired":
            names.append(recipe.get("group"))
    elif recipe.get("family") == "timecourse":
        names = [recipe.get("unit"), recipe.get("time")]
    elif (recipe.get("family") == "gallery" and isinstance(recipe.get("parameters"), dict)
          and recipe["parameters"].get("view") in ("paired_dumbbell", "compare_paired_lines", "compare_paired_change")):
        # These layouts require a wide input with one row for each object.
        names = ["unit"]
    else:
        return ()
    if any(not isinstance(k, str) or not k.strip() or header.count(k) != 1 for k in names) or len(set(names)) != len(names):
        return ()
    return tuple(header.index(k) for k in names)


def keyed_records(rows, columns):
    """Both snapshots must have complete, unique identities. Preserve leading zeros."""
    if not columns:
        return None
    records = {}
    for number, row in enumerate(rows[1:], 1):
        if len(row) != len(rows[0]):
            return None
        key = tuple(row[i] for i in columns)
        if any(not isinstance(v, str) or not v.strip() or v != v.strip() for v in key) or key in records:
            return None
        records[key] = (number, row)
    return records


def source_changes(original, rows, indices=None, *, show_values=False, key_columns=()):
    """Align verified keys first. Otherwise only compare imported positions."""
    if original[0] != rows[0]:
        return {"difference": "headers"}
    old = keyed_records(original, key_columns)
    new = keyed_records(rows, key_columns)
    if old is not None and new is not None:
        retained = [key for key in new if key in old]
        def unmatched(left, right):
            items = []
            for key in left:
                if key not in right:
                    items.append({"record": left[key][0], **({"key": list(key)} if show_values else {})})
                    if len(items) == 8:
                        break
            return items
        details = {"matching": "key", "matched_records": len(retained),
                   "key_columns": [1+(indices[i] if indices else i) for i in key_columns],
                   "reordered": retained != [key for key in old if key in new],
                   "added_count": len(new)-len(retained), "removed_count": len(old)-len(retained),
                   "added_records": unmatched(new, old), "removed_records": unmatched(old, new)}
        pairs = ((new[k][0], old[k][0], old[k][1], new[k][1], k) for k in retained)
    else:
        if len(original) != len(rows):
            return {"difference": "row_count", "matching": "position",
                    "source_rows": len(rows)-1, "embedded_rows": len(original)-1}
        if Counter(map(tuple, original[1:])) == Counter(map(tuple, rows[1:])):
            return {"difference": "row_order", "matching": "position"}
        details = {"matching": "position"}
        pairs = ((i, i, a, b, None) for i, (a, b) in enumerate(zip(original[1:], rows[1:]), 1))
    count = 0
    examples = []
    for record, previous, before, after, key in pairs:
        if len(before) != len(after):
            return {"difference": "row_width"}
        for col, (a, b) in enumerate(zip(before, after)):
            if a == b:
                continue
            count += 1
            if len(examples) < 8:
                item = {"record": record, "source_column": 1 + (indices[col] if indices else col)}
                if record != previous:
                    item["embedded_record"] = previous
                if show_values:
                    item.update(field=rows[0][col], embedded=a, supplied=b)
                    if key is not None:
                        item["key"] = list(key)
                examples.append(item)
    kind = "cells" if count else "membership" if details.get("added_count") or details.get("removed_count") else "row_order"
    return {**details, "difference": kind, "changed_cell_count": count, "positions": examples}


def describe_changes(check):
    kind = check.get("difference")
    if kind == "row_order":
        return "Same rows in a different order. Review group order and sample links."
    if kind == "row_count":
        return f"Data records: {check['embedded_rows']} embedded, {check['source_rows']} supplied."
    if kind not in ("cells", "membership"):
        return "Review the table structure."
    if check["matching"] == "key":
        order = " Order also changed." if check["reordered"] else ""
        lead = (f"Matched {check['matched_records']} by unique key.{order} "
                f"Added {check['added_count']}, removed {check['removed_count']}.")
        for field, label in (("added_records", "New"), ("removed_records", "Missing")):
            if check[field]:
                lead += f" {label} records: " + ", ".join(
                    str(r["record"]) + (f" {r['key']!r}" if "key" in r else "") for r in check[field]) + "."
    else:
        lead = "No complete unique key. Positions only, not matched samples."
    locations = []
    for cell in check["positions"]:
        label = f"record {cell['record']}, column {cell['source_column']}"
        if "embedded_record" in cell:
            label += f" (previous record {cell['embedded_record']})"
        if "key" in cell:
            label += f" key {cell['key']!r}"
        if "field" in cell:
            label += f" ({cell['field']!r}) {cell['embedded']!r} -> {cell['supplied']!r}"
        locations.append(label)
    return (f"{lead} Changed cells (header excluded): "
            f"{check['changed_cell_count']}. " + ", ".join(locations))


def check_external(payload, path, *, show_values=False):
    """Compare an explicitly supplied local file with the relevant active panels.

    The report never follows project paths or replaces embedded data.
    Cell contents are omitted unless requested for a local review.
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
                    if rows != original:
                        check.update(source_changes(original, rows, show_values=show_values,
                                                    key_columns=source_key(asset, original[0])))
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
            use_discovery = discovery.get("tableKey") == table.get("sha256") and discovery.get("sourceRows")
            if use_discovery:
                original = discovery["sourceRows"]
            if not original or original[0] != rows[0] or src.get("rowsSha256") != digest(original):
                raise ValueError("Inconsistent source or headers.")
            check["rows_match"] = rows == original
            check["source_rows"] = len(rows) - 1
            check["embedded_rows"] = len(original) - 1
            if rows != original:
                check["status"] = "changed"
                check.update(source_changes(original, rows, indices if mapped is not None else None,
                                            show_values=show_values,
                                            key_columns=source_key(asset, original[0], discovery if use_discovery else None)))
            else:
                check["status"] = "matched" if same_file else "file_changed"
        except (ValueError, KeyError, AttributeError, TypeError, IndexError, ArithmeticError, OSError):
            check["status"] = "blocked"
    return checks or [{"panel": None, "status": "unmatched"}]


def run(args, emit, finding):
    if args.show_values and not args.source:
        raise ValueError("--show-values requires --source.")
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
            for check in check_external(payload, Path(supplied), show_values=args.show_values):
                level, message = descriptions[check["status"]]
                if check["status"] == "changed":
                    message = "Source differs from the saved project. " + describe_changes(check)
                label = f"Source {index}" + (" / " + check["panel"] if check["panel"] else "")
                items.append(finding(level, "SOURCE_" + check["status"].upper(), label, message,
                                     manual_review=level != "PASS"))
                extra["sources"].append({"input": index, **check})
    return emit(items, args.json, extra)
