"""Read-only comparison of active project recipes using embedded tables only."""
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


def run(args, emit, finding):
    path = Path(args.project)
    if path.stat().st_size > 200_000_000:
        raise ValueError("Project exceeds 200 MB")
    results = replay(json.loads(path.read_text(encoding="utf-8-sig")))
    items = []
    for result in results:
        status = result["status"]
        message = result.get("reason") or ("Changed fields: " + ", ".join(result["changed_fields"])
                                           if status == "changed" else "Analysis records match")
        items.append(finding({"matched": "PASS", "skipped": "MANUAL_REVIEW"}.get(status, "FAIL"),
                             "REPLAY_" + status.upper(), result["id"], message, manual_review=status == "skipped"))
    if all(r["status"] == "skipped" for r in results):
        items.append(finding("FAIL", "REPLAY_EMPTY", "Project", "No comparable analyses"))
    return emit(items, args.json, {"panels": results, "scope": "active embedded recipes and analysis records"})
