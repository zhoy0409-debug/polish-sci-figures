#!/usr/bin/env python3
"""Safe unified entry point for the SCI Figure Skills suite."""
from __future__ import annotations

import argparse, contextlib, importlib, json, os, platform, re, shlex, shutil, subprocess, sys, tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
SKILLS = ROOT / "skills"
MAKE, STANDARDIZE, POLISH = (SKILLS / n for n in ("make-sci-data-figures", "standardize-sci-images", "polish-sci-figures"))
SUPPORTED_PYTHON = ((3, 10), (3, 14))
CORE = {"matplotlib": "matplotlib", "numpy": "numpy", "openpyxl": "openpyxl", "pandas": "pandas", "Pillow": "PIL", "scipy": "scipy"}
OPTIONAL = {"PyMuPDF": "pymupdf", "python-docx": "docx", "python-pptx": "pptx", "tifffile": "tifffile"}

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

def finding(status: str, code: str, name: str, detail: str, *, path: str | None = None,
            blocking: bool | None = None, manual_review: bool = False) -> dict[str, Any]:
    return {"status": status, "code": code, "name": name, "detail": detail, "path": path,
            "blocking": status in {"FAIL", "UNSAFE"} if blocking is None else blocking,
            "manual_review": manual_review}

def emit(items: list[dict[str, Any]], json_mode: bool, extra: dict[str, Any] | None = None) -> int:
    blocking = sum(bool(x["blocking"]) for x in items)
    warnings = sum(x["status"] in {"WARN", "NEEDS_CONFIRMATION", "MANUAL_REVIEW"} for x in items)
    manual = sum(bool(x["manual_review"]) for x in items)
    code = 2 if blocking else 0
    payload = {"schema_version": "1.3.3", "results": items,
               "summary": {"total": len(items), "blocking": blocking, "warnings": warnings,
                           "manual_review": manual, "exit_code": code}}
    payload.update(extra or {})
    if json_mode:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
    else:
        for x in items:
            print(f"[{x['status']}] {x['name']}" + (f": {x['detail']}" if x["detail"] else ""))
        print(f"[SUMMARY] blocking={blocking}, warnings={warnings}, manual_review={manual}, exit_code={code}")
    return code

def parse_sheet(value: str | int) -> str | int:
    if value is None: return 0
    if isinstance(value, int): return value
    value = value.strip()
    return int(value) if re.fullmatch(r"[+-]?\d+", value) else value

def read_table(path: Path, sheet: str | int = 0, *, preserve_text: bool = False,
               text_columns: tuple[str, ...] = (), excel_options_file=None):
    sys.path.insert(0, str(MAKE / "scripts"))
    try:
        from table_input import read_frame, Worksheet, excel_options
    finally:
        sys.path.pop(0)
    selection = Worksheet(None if sheet is None else parse_sheet(sheet), excel_options(excel_options_file))
    return read_frame(path, selection, preserve_text=preserve_text, text_columns=text_columns)

def ensure_mpl_config() -> tuple[bool, str]:
    requested = Path(os.environ.get("MPLCONFIGDIR", ROOT / ".cache" / "matplotlib"))
    for path in (requested, Path(tempfile.gettempdir()) / "polish-sci-figures-mplconfig"):
        try:
            path.mkdir(parents=True, exist_ok=True); probe = path / ".write-test"
            probe.write_text("ok", encoding="utf-8"); probe.unlink(); os.environ["MPLCONFIGDIR"] = str(path)
            return True, str(path)
        except OSError: pass
    return False, "No writable Matplotlib cache directory is available"

def version_of(name: str) -> str:
    # Third-party import banners must never corrupt machine-readable stdout.
    with contextlib.redirect_stdout(sys.stderr): module = importlib.import_module(name)
    return str(getattr(module, "__version__", "installed"))

def doctor(args) -> int:
    items = []
    node = shutil.which("node")
    try:
        node_version = subprocess.run([node, "--version"], capture_output=True, check=True, text=True,
                                      timeout=5).stdout.strip() if node else ""
        usable = bool(re.fullmatch(r"v?\d+\.\d+\.\d+", node_version)) and int(node_version.lstrip("v").split(".")[0]) >= 18
    except (OSError, subprocess.SubprocessError, UnicodeError):
        node_version, usable = "", False
    items.append(finding("PASS" if usable else "WARN", "NODE_RUNTIME", "Node.js 18+",
                         (node_version + " · discover / project-ops available") if usable else
                         "Install Node.js 18+ for discover and project-ops. Python-only plotting remains available.",
                         blocking=False))
    cache_ok, cache_detail = ensure_mpl_config()
    current, (low, high) = sys.version_info[:2], SUPPORTED_PYTHON
    ok = low <= current <= high
    items.append(finding("PASS" if ok else "FAIL", "PYTHON_VERSION", "Python version", platform.python_version()))
    for label, module in CORE.items():
        try: items.append(finding("PASS", "CORE_DEPENDENCY", f"core dependency {label}", version_of(module)))
        except Exception as exc: items.append(finding("FAIL", "CORE_DEPENDENCY_MISSING", f"core dependency {label}", str(exc)))
    for label, module in OPTIONAL.items():
        try: items.append(finding("PASS", "OPTIONAL_DEPENDENCY", f"optional dependency {label}", version_of(module)))
        except Exception: items.append(finding("WARN", "OPTIONAL_DEPENDENCY_MISSING", f"optional dependency {label}", "not installed", blocking=False))
    items.append(finding("PASS" if cache_ok else "FAIL", "MPL_CACHE", "Matplotlib writable cache", cache_detail))
    try:
        from matplotlib import font_manager
        path = font_manager.findfont(font_manager.FontProperties(family=args.font), fallback_to_default=False)
        items.append(finding("PASS", "FONT_AVAILABLE", f"font {args.font}", path))
    except Exception as exc: items.append(finding("FAIL", "FONT_MISSING", f"font {args.font}", str(exc)))
    for code, name, commands in (("LIBREOFFICE", "LibreOffice", ("soffice", "libreoffice")),
                                 ("PDF_RENDERER", "PDF renderer", ("pdftoppm", "mutool", "gs")),
                                 ("PDF_FONTS", "pdffonts", ("pdffonts",))):
        found = next((p for c in commands if (p := shutil.which(c))), None)
        items.append(finding("PASS" if found else "WARN", code, name, found or "not found", blocking=False,
                             manual_review=(code == "PDF_FONTS" and not found)))
    for skill in (MAKE, STANDARDIZE, POLISH):
        # Upload hosts allow one SKILL.md for the entire archive; nested guides
        # retain their paths/content under WORKFLOW.md in the portable package.
        guide = skill / "SKILL.md"
        if not guide.is_file() and (skill / "WORKFLOW.md").is_file():
            guide = skill / "WORKFLOW.md"
        missing = [str(p.relative_to(skill)) for p in (guide, skill / "agents" / "openai.yaml") if not p.is_file()]
        items.append(finding("PASS" if not missing else "FAIL", "SKILL_STRUCTURE", f"skill {skill.name}", "complete" if not missing else str(missing)))
    return emit(items, args.json)

def tokenize(name: str) -> list[str]:
    name = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", name)
    return [x.casefold() for x in re.findall(r"[^\W_]+", name, flags=re.UNICODE)]

TOKENS = {
 "group":{"group","condition","treatment","cohort","arm","class"}, "value":{"value","response","signal","count","intensity","score","measurement","abundance"},
 "unit":{"unit","sample","subject","patient","mouse","participant","specimen","animal","id"}, "sample":{"sample","specimen"},
 "time":{"time","day","week","month","followup","follow up","visit"},
 "category":{"category","celltype","cell type","term","pathway","feature","class"}, "x":{"x","dose","exposure","concentration"}, "y":{"y","response","signal","value"},
 "dose":{"dose","concentration"}, "response":{"response","signal"}, "term":{"term","feature","label"},
 "row":{"row","pathway","gene","feature","term"}, "column":{"column","condition","sample","time","group"}, "event":{"event","status","death","censor"},
 "outcome":{"outcome","truth","observed","label"}, "score":{"score","probability","prediction","risk"}, "estimate":{"estimate","effect","coefficient","ratio"},
 "low":{"low","lower","lcl"}, "high":{"high","upper","ucl"}}

def column_profiles(frame) -> dict[str, dict[str, Any]]:
    out = {}; rows = len(frame)
    for raw in frame.columns:
        s, name = frame[raw], str(raw); nonmissing = int(s.notna().sum()); unique = int(s.nunique(dropna=True))
        out[name] = {"tokens": tokenize(name), "dtype": str(s.dtype), "numeric": bool(s.dtype.kind in "biufc"),
                     "missing": rows-nonmissing, "unique": unique, "unique_fraction": unique/nonmissing if nonmissing else 0.0,
                     "has_repeats": unique < nonmissing}
    return out

def role_candidates(frame) -> dict[str, list[dict[str, Any]]]:
    profiles = column_profiles(frame); out = {role: [] for role in TOKENS}
    for role, aliases in TOKENS.items():
        for column, p in profiles.items():
            token_set=set(p["tokens"]); phrase=" ".join(p["tokens"])
            matched = sorted(alias for alias in aliases if (" " in alias and alias==phrase) or (" " not in alias and alias in token_set))
            if not matched: continue
            score = .62 + min(.18, .06*len(matched)); evidence = ["name token(s): " + ", ".join(matched)]
            if role == "unit":
                if p["numeric"] and matched == ["id"]: score -= .18; evidence.append("numeric ID is ambiguous")
                if p["unique_fraction"] >= .8: score += .12; evidence.append("mostly unique values")
                elif p["has_repeats"]: evidence.append("repeated values may encode repeated measures")
            elif role == "sample":
                if p["has_repeats"]: score += .12; evidence.append("repeated sample IDs are expected in long-form data")
                elif p["unique_fraction"] >= .8: score += .08; evidence.append("mostly unique sample IDs")
            elif role in {"value","x","y","dose","response","time","event","score","estimate","low","high"}:
                score += .12 if p["numeric"] else -.2; evidence.append("numeric dtype" if p["numeric"] else "non-numeric dtype")
            elif role in {"group","category","row","column","outcome"} and p["has_repeats"]: score += .08; evidence.append("repeated levels")
            score = max(0., min(score, .98)); out[role].append({"column":column,"confidence":round(score,2),"evidence":evidence,"ambiguous":score<.75})
        out[role].sort(key=lambda x:(-x["confidence"],x["column"].casefold()))
    return out

REQUIRED = {"group-comparison":["group","value","unit","design"], "relationship":["x","y","unit"],
 "timecourse":["time","value","group","unit"], "composition":["sample","category","value"], "matrix":["row","column","value"],
 "survival":["time","event","group","unit"], "dose-response":["dose","response","group"], "roc-pr":["outcome","score","unit"],
 "supplied-results":["term","estimate","low","high"]}

def candidates_for_routes(c):
    mapping={"group-comparison":["group","value","unit"],"relationship":["x","y","unit"],"timecourse":["time","value","group","unit"],
             "composition":["sample","category","value"],"matrix":["row","column","value"],"survival":["time","event","group","unit"],
             "dose-response":["dose","response","group"],"roc-pr":["outcome","score","unit"],"supplied-results":["term","estimate","low","high"]}
    out=[]
    for name, roles in mapping.items():
        present=[r for r in roles if len(c.get(r,[]))==1 and not c[r][0]["ambiguous"]]
        if len(present)==len(roles):
            out.append({"structure":name,"confidence":1.0,"evidence":present,"missing":[],"ambiguous":False})
    return sorted(out,key=lambda x:(-x["confidence"],x["structure"]))

ROUTE_QUESTIONS = {
    "group-comparison": ["Confirm the experimental unit and whether the outcome is continuous, binary, a count or ordinal.", "Declare independent, paired, repeated, nested, or technical-replicate design.", "Confirm group order and reference group."],
    "relationship": ["Confirm the scientific meaning of x and y and the experimental-unit column.", "Confirm whether units have repeated observations.", "Declare association or prediction intent; do not imply causation from association."],
    "timecourse": ["Confirm the experimental-unit column and repeated-measures structure.", "Confirm the time unit, ordering, and any missing time points."],
    "composition": ["Confirm the sample and category columns.", "Declare whether values are counts, fractions, or percentages and whether within-sample normalization is required."],
    "matrix": ["Confirm row and column identities, value meaning, ordering, and any intended normalization."],
    "survival": ["Define event coding explicitly: event must be 0/1 and state whether 0 is censoring or event.", "Confirm follow-up time units and that each experimental unit has one row."],
    "dose-response": ["Confirm dose units, response meaning, group identity, and whether a log-dose scale is scientifically valid."],
    "roc-pr": ["Confirm the positive class and whether score is a probability or continuous discrimination score.", "Declare whether the cohort is internal, cross-validated, or external and confirm one prediction per experimental unit."],
    "supplied-results": ["Confirm term meaning, estimate scale, interval type, reference level, and whether ratios require a log scale."],
}

def questions_for(structure=None, candidate_count=0):
    if structure: return ROUTE_QUESTIONS[structure]
    questions=["Confirm the biological experimental-unit column where applicable."]
    if candidate_count!=1: questions.append("Confirm which scientific structure matches the intended claim.")
    return questions

def excel_warnings(path, sheet, rules=None):
    source = Path(path)
    if source.suffix.lower() != '.xlsx':
        return []
    sys.path.insert(0, str(POLISH / 'scripts'))
    try:
        from studio_discovery import workbook_warnings
        return workbook_warnings(source, parse_sheet(sheet), rules=rules)
    finally:
        sys.path.pop(0)


def inspect_payload(path, sheet, frame):
    c=role_candidates(frame); routes=candidates_for_routes(c)
    suggested=routes[0]["structure"] if len(routes)==1 else None
    questions=questions_for(suggested,candidate_count=len(routes))
    return {"file":path,"sheet":parse_sheet(sheet),"rows":int(len(frame)),"columns":column_profiles(frame),"duplicate_rows":int(frame.duplicated().sum()),
            "candidate_roles":c,"candidate_routes":routes,"candidate_structures":[r["structure"] for r in routes],
            "risks":["Column names and data profiles are suggestions, not experimental-design declarations."],"questions":questions,
            "next_step":"Run route with explicit --structure and required field/design declarations."}

def inspect_data(args):
    frame=read_table(Path(args.input),args.sheet,excel_options_file=args.excel_options)
    payload=inspect_payload(args.input,args.sheet,frame)
    payload["source"] = frame.attrs["data_source"]
    warnings = excel_warnings(args.input, args.sheet, payload["source"])
    payload['risks'].extend(warnings)
    if args.json: print(json.dumps(payload,indent=2,ensure_ascii=False))
    else:
        print(f"Rows: {payload['rows']}; duplicate rows: {payload['duplicate_rows']}")
        for warning in warnings: print(f"[WORKBOOK REVIEW] {warning}")
        for r in payload["candidate_routes"]: print(f"[SUGGESTION] {r['structure']}: confidence={r['confidence']}, missing={r['missing']}")
        for q in payload["questions"]: print(f"[NEEDS_CONFIRMATION] {q}")
    return 0

def ps_quote(v): return v if re.fullmatch(r"[A-Za-z0-9_./:\\-]+",v) else "'"+v.replace("'","''")+"'"
def format_command(argv, target=None):
    target=target or ("windows" if os.name=="nt" else "posix")
    return " ".join(ps_quote(x) for x in argv) if target=="windows" else shlex.join(argv)
def top(c, role):
    items=c.get(role,[]); return items[0]["column"] if len(items)==1 and not items[0]["ambiguous"] else None

def route_top(c, role, structure):
    items=c.get(role,[])
    if len(items)==1 and (not items[0]["ambiguous"] or (structure=="timecourse" and role=="unit")):
        return items[0]["column"]
    return None

def normalize_class_label(value):
    """Match downstream class labels without merging distinct text labels."""
    import numbers
    if isinstance(value, numbers.Real) and not isinstance(value, (bool,)):
        number=float(value)
        if number.is_integer(): return str(int(number))
    return str(value).strip()

def route_argv(structure, path, fields, outdir):
    if structure == "group-comparison":
        script, command = "figure_workbench.py", "generate"
    elif structure in {"relationship", "timecourse", "composition", "matrix"}:
        script, command = "data_family_workbench.py", structure
    else:
        script = "advanced_template_workbench.py"
        command = {"roc-pr": "roc", "supplied-results": "forest"}.get(structure, structure)
    argv = ["python", f"skills/make-sci-data-figures/scripts/{script}", command, path]
    for name in REQUIRED[structure]:
        argv.extend(["--" + name, fields[name]])
    if structure == "group-comparison":
        argv.extend(["--order", fields["order"], "--outcome-type", fields["outcome_type"]])
    if structure == "roc-pr":
        argv.extend(["--positive", fields["positive"]])
    return argv + ["--outdir", outdir]


def group_outcome(values, fields):
    """Withhold continuous recipes when the measurement scale needs review."""
    declared = fields.get("outcome_type")
    if declared and declared != "continuous":
        return [finding("NEEDS_CONFIRMATION", "SPECIALIST_OUTCOME_REQUIRED", "Group outcome",
                        f"The continuous comparison cannot analyse {declared} outcomes. "
                        "Use a model for that outcome and supply its estimates and intervals.")]
    levels = values.dropna().unique()
    binary_codes = len(levels) > 0 and all(v in (0, 1) for v in levels)
    if binary_codes and declared:
        return [finding("FAIL", "ROUTE_BINARY_CONTINUOUS_CONFLICT", "Group outcome",
                        "Only 0/1 codes were observed. Check the outcome column and coding "
                        "before fitting a continuous model.")]
    if declared:
        return []
    if binary_codes:
        reason = "Only 0/1 codes were observed. Check for a binary outcome."
    elif len(levels) <= 2:
        reason = "At most two observed levels. Check for category codes."
    elif min(levels) >= 0 and all(float(x).is_integer() for x in levels):
        # Spreadsheets may serialize the same count as 1, 1.0 or 1e0.
        reason = "Nonnegative whole numbers may represent counts."
    else:
        # Preserve the established command for ordinary continuous measurements.
        fields["outcome_type"] = "continuous"
        return []
    hint = ("Use --outcome-type binary for events or select the measured continuous column."
            if binary_codes else "Set --outcome-type to continuous, binary, count or ordinal after checking the measurement.")
    return [finding("NEEDS_CONFIRMATION", "ROUTE_OUTCOME_TYPE_REQUIRED", "Group outcome", reason + " " + hint)]


def preflight_groups(frame, fields, values):
    """Validate subject identity and order before handing a comparison to the renderer."""
    unit, group, value = (fields[k] for k in ("unit", "group", "value"))
    paired = fields["design"] == "paired"

    def issue(code, detail, *, confirm=False):
        status = "NEEDS_CONFIRMATION" if confirm else "FAIL"
        return [finding(status, code, "Group comparison", detail)]

    # Check assignments before excluding missing outcomes. A missing measurement
    # cannot turn repeated observations into an independent design.
    assigned = frame[[unit, group]].dropna()
    memberships = assigned.groupby(unit)[group].nunique()
    if paired:
        if memberships.empty or memberships.max() < 2:
            return issue("ROUTE_NO_VALID_PAIRS", "Paired design requires units observed in multiple groups.")
        if (memberships < assigned[group].nunique()).any():
            return issue("ROUTE_INCOMPLETE_PAIRS", "Confirm how to handle incomplete pairs.", confirm=True)
    elif (memberships > 1).any():
        return issue("ROUTE_INDEPENDENT_UNIT_CROSSES_GROUPS", "Independent units must not appear in multiple groups.")

    used = frame[[unit, group, value]].dropna(subset=[group, value])
    labels = frame[group].dropna().astype(str).drop_duplicates().tolist()
    units = used[unit]
    if units.isna().any() or units.astype(str).str.strip().eq("").any():
        return issue("ROUTE_EMPTY_UNIT", "Every included observation needs an experimental-unit ID.")
    if paired:
        if len(labels) != 2 or used.duplicated([unit, group]).any():
            return issue("ROUTE_PAIR_STRUCTURE", "Paired rendering requires two groups and one observation per unit and group.")
        if used.groupby(unit)[group].nunique().ne(2).any():
            return issue("ROUTE_INCOMPLETE_PAIRS", "Resolve incomplete pairs after removing missing outcomes.", confirm=True)
    elif units.duplicated().any():
        return issue("ROUTE_DUPLICATE_UNIT", "Resolve duplicate experimental units before independent analysis.")

    sizes = used[group].astype(str).value_counts()
    if len(labels) < 2 or any(sizes.get(label, 0) < 3 for label in labels):
        return issue("ROUTE_GROUP_SIZE", "This workbench requires two or more groups with at least three units each.")
    outcome = group_outcome(values.loc[frame[group].notna()], fields)
    if not fields.get("order"):
        return issue("ROUTE_ORDER_REQUIRED", f"Confirm --order with the reference group first. Observed labels: {labels}", confirm=True) + outcome
    order = [label.strip() for label in fields["order"].split(",")]
    if len(order) != len(labels) or set(order) != set(labels):
        return issue("ROUTE_INVALID_ORDER", f"Supply every group exactly once with --order. Observed labels: {labels}")
    return outcome


def preflight_route(frame, structure, fields):
    import pandas as pd
    findings=[]; available=[str(x) for x in frame.columns]
    column_args=set().union(*(set(x) for x in REQUIRED.values()))-{"design"}
    supplied={name:value for name,value in fields.items() if name in column_args}
    missing=sorted({value for value in supplied.values() if value not in available})
    if missing:
        return [finding("FAIL","ROUTE_COLUMN_NOT_FOUND","Route columns",f"Missing columns: {missing}; available columns: {available}")]
    conflict_groups={
        "group-comparison":[["group","value","unit"]], "relationship":[["x","y"]],
        "timecourse":[["time","value"]], "composition":[["sample","category","value"]],
        "matrix":[["row","column"]], "survival":[["time","event"]],
        "dose-response":[["dose","response","group"]], "roc-pr":[["outcome","score"]],
        "supplied-results":[["estimate","low","high"]],
    }
    for roles in conflict_groups[structure]:
        values=[fields[x] for x in roles]
        if len(values)!=len(set(values)):
            findings.append(finding("UNSAFE","ROUTE_ROLE_CONFLICT","Route role conflict",f"These roles must use distinct columns: {roles}; received {values}"))
    if findings: return findings
    numeric={
        "group-comparison":["value"], "relationship":["x","y"], "timecourse":["time","value"],
        "composition":["value"], "matrix":["value"], "survival":["time"],
        "dose-response":["dose","response"], "roc-pr":["score"],
        "supplied-results":["estimate","low","high"],
    }[structure]
    converted={}
    for role in numeric:
        series=frame[fields[role]]; values=pd.to_numeric(series,errors="coerce")
        if series.notna().any() and values[series.notna()].isna().any():
            findings.append(finding("FAIL","ROUTE_NON_NUMERIC",f"Route {role}",f"Column {fields[role]!r} must be numeric or numeric-convertible"))
        elif not values.notna().any():
            findings.append(finding("FAIL","ROUTE_EMPTY_COLUMN",f"Route {role}",f"Column {fields[role]!r} has no usable values"))
        elif values.isin([float("inf"), -float("inf")]).any():
            findings.append(finding("FAIL", "ROUTE_NON_FINITE", f"Route {role}", f"Column {fields[role]!r} contains infinite values"))
        converted[role]=values
    for role in ({"group","category","row","column","unit","sample"}&set(REQUIRED[structure])):
        if not frame[fields[role]].notna().any():
            findings.append(finding("FAIL","ROUTE_EMPTY_COLUMN",f"Route {role}",f"Column {fields[role]!r} is entirely empty"))
    if findings: return findings
    if structure=="dose-response" and (converted["dose"].dropna()<=0).any():
        findings.append(finding("FAIL","ROUTE_NONPOSITIVE_DOSE","Dose-response preflight","Dose values must be positive"))
    if structure=="composition" and (converted["value"].dropna()<0).any():
        findings.append(finding("FAIL","ROUTE_NEGATIVE_COMPOSITION","Composition preflight","Composition values must be non-negative"))
    if structure=="survival":
        if (converted["time"].dropna()<0).any(): findings.append(finding("FAIL","ROUTE_NEGATIVE_TIME","Survival preflight","Survival time must be non-negative"))
        raw_event=frame[fields["event"]].dropna()
        numeric_event=pd.to_numeric(raw_event,errors="coerce")
        observed=sorted({normalize_class_label(x) for x in raw_event})
        valid_event=(not raw_event.empty and not numeric_event.isna().any()
                     and not pd.api.types.is_bool_dtype(raw_event.dtype)
                     and set(numeric_event.astype(float).unique())=={0.0,1.0})
        if not valid_event:
            findings.append(finding("FAIL","ROUTE_EVENT_NOT_ZERO_ONE","Survival preflight",f"Observed event values: {observed}. The downstream survival workbench requires both numeric 0 and 1; re-encode only after the authoritative event/censor definition is known."))
        unit=frame[fields["unit"]]
        if unit.isna().any(): findings.append(finding("FAIL","ROUTE_EMPTY_UNIT","Survival preflight","Every survival row must identify an experimental unit"))
        elif unit.duplicated().any(): findings.append(finding("FAIL","ROUTE_SURVIVAL_DUPLICATE_UNIT","Survival preflight","Survival input requires exactly one row per experimental unit; route will not aggregate or remove duplicates"))
        group=frame[fields["group"]]
        if group.isna().any(): findings.append(finding("FAIL","ROUTE_EMPTY_GROUP","Survival preflight","Every survival row must identify a group"))
        group_count=group.dropna().astype(str).nunique()
        if not 1<=group_count<=6: findings.append(finding("FAIL","ROUTE_SURVIVAL_GROUP_COUNT","Survival preflight",f"Observed {group_count} groups; downstream publication-size survival display supports 1-6"))
    if structure=="roc-pr":
        outcome=frame[fields["outcome"]].dropna()
        labels=[]
        for value in outcome:
            label=normalize_class_label(value)
            if label not in labels: labels.append(label)
        if len(labels)!=2:
            findings.append(finding("FAIL","ROUTE_OUTCOME_NOT_BINARY","ROC/PR preflight",f"Outcome must contain exactly two non-missing classes; observed: {labels}"))
        else:
            requested=fields.get("positive")
            if requested is None and set(labels)=={"0","1"}:
                fields["positive"]="1"
            elif requested is None:
                findings.append(finding("NEEDS_CONFIRMATION","ROUTE_POSITIVE_CLASS_REQUIRED","ROC/PR preflight",f"Observed outcome classes: {labels}. Supply --positive explicitly; route will not guess the positive class.",blocking=False))
            else:
                positive=normalize_class_label(requested)
                if positive not in labels:
                    findings.append(finding("FAIL","ROUTE_POSITIVE_CLASS_NOT_FOUND","ROC/PR preflight",f"Positive class {requested!r} was not found in observed classes: {labels}"))
                else: fields["positive"]=positive
        unit=frame[fields["unit"]]
        if unit.isna().any(): findings.append(finding("FAIL","ROUTE_EMPTY_UNIT","ROC/PR preflight","Every ROC/PR row must identify an experimental unit"))
        elif unit.duplicated().any(): findings.append(finding("FAIL","ROUTE_ROC_DUPLICATE_UNIT","ROC/PR preflight","ROC/PR input requires one prediction per experimental unit"))
    if structure=="timecourse":
        unit=frame[fields["unit"]]; time=frame[fields["time"]]
        if unit.isna().any(): findings.append(finding("FAIL","ROUTE_EMPTY_UNIT","Timecourse preflight","Every timecourse row must identify an experimental unit"))
        if frame[fields["group"]].isna().any(): findings.append(finding("FAIL","ROUTE_EMPTY_GROUP","Timecourse preflight","Every timecourse row must identify a group"))
        if frame.duplicated([fields["unit"],fields["time"]]).any():
            findings.append(finding("FAIL","ROUTE_DUPLICATE_UNIT_TIME","Timecourse preflight","Each experimental unit-time cell must be unique; route will not aggregate duplicates"))
        observations=frame.loc[unit.notna()&time.notna()].groupby(fields["unit"])[fields["time"]].nunique()
        if not observations.empty and (observations<2).any():
            findings.append(finding("NEEDS_CONFIRMATION","ROUTE_NOT_LONGITUDINAL","Timecourse preflight","Some experimental units occur at fewer than two time points; confirm that the data are longitudinal",blocking=False))
    if structure=="supplied-results":
        valid=converted["low"].notna()&converted["estimate"].notna()&converted["high"].notna()
        if ((converted["low"][valid]>converted["estimate"][valid])|(converted["estimate"][valid]>converted["high"][valid])).any():
            findings.append(finding("FAIL","ROUTE_INTERVAL_ORDER","Supplied-results preflight","Require low <= estimate <= high for every complete row"))
    if structure == "group-comparison":
        return preflight_groups(frame, fields, converted["value"])
    return findings


def route_text_columns(structure, fields):
    """Preserve identity strings such as 001 and 1 in the same roles as the renderer."""
    roles = ("unit", "group", "sample", "category", "row", "column", "term", "feature", "outcome")
    return tuple(fields[k] for k in roles if k in REQUIRED.get(structure, ()) and k in fields)


def route(args):
    path = Path(args.input)
    selected = args.structure
    fields = {k: v for k, v in vars(args).items() if isinstance(v, str) and v}
    declared = route_text_columns(selected, fields)
    frame = read_table(path, args.sheet, text_columns=declared, excel_options_file=args.excel_options)
    payload = inspect_payload(args.input, args.sheet, frame)
    routes = payload["candidate_routes"]
    if not selected and len(routes) == 1 and not routes[0]["ambiguous"]:
        selected = routes[0]["structure"]
    if selected:
        for name in REQUIRED[selected]:
            if name not in fields:
                inferred = route_top(payload["candidate_roles"], name, selected)
                if inferred:
                    fields[name] = inferred
    missing = ["structure"] if not selected else [x for x in REQUIRED[selected] if x not in fields]
    unsupported_design = selected == "group-comparison" and fields.get("design") in {"repeated", "nested", "technical-replicate"}
    if unsupported_design:
        items=[finding("NEEDS_CONFIRMATION","SPECIALIST_DESIGN_REQUIRED","Route selection",
                       f"Design {fields['design']!r} is declared but is not fitted by the independent/paired workbench; supply specialist results or a validated model workflow.",blocking=False)]
        argv=command=None
    elif missing: items=[finding("NEEDS_CONFIRMATION","ROUTE_FIELDS_MISSING","Route selection","Required declarations: "+", ".join(missing),blocking=False)]; argv=command=None
    else:
        # Only inferred identifier columns may need another read. Converting a
        # number to text after parsing cannot restore its original leading zeros.
        labels = route_text_columns(selected, fields)
        if labels != declared:
            frame = read_table(path, args.sheet, text_columns=labels, excel_options_file=args.excel_options)
        items = preflight_route(frame, selected, fields)
        if any(item["code"] == "ROUTE_ORDER_REQUIRED" for item in items):
            missing.append("order")
        if any(item["code"] == "ROUTE_OUTCOME_TYPE_REQUIRED" for item in items):
            missing.append("outcome_type")
        if items:
            argv = command = None
        else:
            argv = route_argv(selected, args.input, fields, args.outdir)
            if path.suffix.lower() == ".xlsx":
                argv.extend(["--sheet", str(parse_sheet(args.sheet))])
                if args.excel_options:
                    argv.extend(["--excel-options", args.excel_options])
            if args.font:
                argv.extend(["--font", args.font])
            command = format_command(argv, args.command_platform)
            items=[finding("CONFIRMED","ROUTE_CONFIRMED",f"Route {selected}","Required declarations, columns, role separation, data preflight, and design checks passed.")]
    for warning in excel_warnings(path, args.sheet, frame.attrs["data_source"]):
        items.append(finding("MANUAL_REVIEW", "WORKBOOK_REVIEW", "Excel", warning, manual_review=True))
    extra={"candidate_routes":payload["candidate_routes"],"selected_structure":selected,"missing_declarations":missing,"questions":questions_for(selected,len(payload["candidate_routes"])),"effective_positive_class":fields.get("positive") if selected=="roc-pr" else None,"command":command,"argv":argv}
    extra["source"] = frame.attrs["data_source"]
    code=emit(items,args.json,extra)
    if not args.json: print(command or "Command template withheld until the missing declarations are confirmed.")
    return code

def parse_pdffonts(output):
    lines=[x for x in output.splitlines() if x.strip()]; idx=next((i for i,x in enumerate(lines) if "name" in x.lower() and "emb" in x.lower()),-1)
    if idx<0: raise ValueError("pdffonts output did not contain a recognizable header")
    rows=[]
    tail=re.compile(r"^(?P<prefix>.+?)\s+(?P<emb>yes|no)\s+(?P<sub>yes|no)\s+(?P<uni>yes|no)\s+(?P<object>\d+)\s+(?P<generation>\d+)\s*$",re.I)
    for line in lines[idx+1:]:
        if set(line.strip())<={"-"," "}: continue
        match=tail.match(line)
        if not match: raise ValueError(f"could not parse pdffonts data row: {line}")
        prefix=match.group("prefix").split()
        if len(prefix)<3: raise ValueError(f"pdffonts row lacks name/type/encoding fields: {line}")
        rows.append({"name":prefix[0],"emb":match.group("emb").lower(),"sub":match.group("sub").lower(),
                     "uni":match.group("uni").lower(),"object":match.group("object"),"generation":match.group("generation")})
    return rows

def raster_qa(path,width):
    from PIL import Image
    with Image.open(path) as im:
        dims=f"{im.width}x{im.height}px"
        if width is None: return [finding("MANUAL_REVIEW","RASTER_PHYSICAL_SIZE_REQUIRED","Raster resolution",dims+"; pass --width-mm for effective DPI",path=str(path),blocking=False,manual_review=True)]
        dpi=im.width/(width/25.4); return [finding("PASS" if dpi>=300 else "FAIL","RASTER_EFFECTIVE_DPI","Raster resolution",f"{dims}, effective_dpi={dpi:.1f}",path=str(path))]
def pdf_qa(path):
    tool=shutil.which("pdffonts")
    if not tool: return [finding("MANUAL_REVIEW","PDF_FONTS_TOOL_MISSING","PDF font embedding","pdffonts unavailable; inspect manually",path=str(path),blocking=False,manual_review=True)]
    p=subprocess.run([tool,str(path)],text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    if p.returncode: return [finding("FAIL","PDF_FONTS_READ_ERROR","PDF font embedding",p.stdout.strip(),path=str(path))]
    fonts=parse_pdffonts(p.stdout)
    if not fonts: return [finding("MANUAL_REVIEW","PDF_NO_FONT_OBJECTS","PDF font embedding","pdffonts reported no font objects; verify whether the PDF is intentionally pure graphics",path=str(path),blocking=False,manual_review=True)]
    bad=[x["name"] for x in fonts if x["emb"]!="yes"]
    return [finding("FAIL" if bad else "PASS","PDF_FONT_EMBEDDING","PDF font embedding","not embedded: "+", ".join(bad) if bad else f"{len(fonts)} font entries embedded",path=str(path))]

def svg_final_size_qa(path,args):
    cmd=[sys.executable,'-X','utf8',str(POLISH/"scripts"/"svg_final_size_qa.py"),str(path),"--json",*(["--min-text-pt",str(args.min_text_pt)] if args.min_text_pt is not None else []),"--min-line-pt",str(args.min_line_pt)]
    if args.width_mm is not None: cmd+=["--width-mm",str(args.width_mm)]
    p=subprocess.run(cmd,cwd=ROOT,text=True,encoding='utf-8',stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    try: report=json.loads(p.stdout)["reports"][0]
    except Exception: return [finding("FAIL","SVG_FINAL_SIZE_ERROR","Final-size review",(p.stderr or p.stdout).strip(),path=str(path))]
    rows=[finding(x["severity"],x["code"],"Final-size review",x["message"]+("; e.g. "+"; ".join(x["examples"][:3]) if x["examples"] else ""),path=str(path)) for x in report["issues"]]
    return rows or [finding("PASS","SVG_FINAL_SIZE","Final-size review",f'{report["texts"]} text objects and {report["strokes"]} strokes measured at {report["width_mm"]:.1f} x {report["height_mm"]:.1f} mm',path=str(path))]

def qa(args):
    items=[]
    for raw in args.paths:
        path=Path(raw)
        if not path.is_file(): items.append(finding("FAIL","FILE_NOT_FOUND","Input file","File does not exist",path=str(path))); continue
        try:
            suffix=path.suffix.lower()
            if suffix in {".png",".jpg",".jpeg",".tif",".tiff"}: items += raster_qa(path,args.width_mm)
            elif suffix==".pdf": items += pdf_qa(path)
            elif suffix==".svg":
                for label, script in (("SVG canvas","check_svg_canvas.py"),("SVG editability","check_svg_editability.py")):
                    check=subprocess.run([sys.executable,'-X','utf8',str(POLISH/"scripts"/script),str(path)],cwd=ROOT,text=True,encoding='utf-8',stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
                    items.append(finding("PASS" if check.returncode==0 else "FAIL",script.replace(".py","").upper(),label,check.stdout.strip(),path=str(path)))
                cmd=[sys.executable,'-X','utf8',str(POLISH/"scripts"/"figure_accessibility_qa.py"),str(path),"--json"]+(["--font",args.font] if args.font else [])
                p=subprocess.run(cmd,cwd=ROOT,text=True,encoding='utf-8',stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
                try: items += json.loads(p.stdout)["results"]
                except Exception: items.append(finding("FAIL","SVG_QA_ERROR","SVG QA",p.stdout.strip(),path=str(path)))
                items += svg_final_size_qa(path,args)
            elif suffix in {".py",".r",".txt",".ps1",".sh"}:
                cmd=[sys.executable,'-X','utf8',str(POLISH/"scripts"/"check_source_portability.py")]+(["--strict"] if args.strict_sources else [])+[str(path),"--json"]
                p=subprocess.run(cmd,cwd=ROOT,text=True,encoding='utf-8',stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
                items.append(finding("PASS" if p.returncode==0 else "FAIL","SOURCE_PORTABILITY","Source portability",p.stdout.strip(),path=str(path)))
            else: items.append(finding("FAIL","UNSUPPORTED_QA_TYPE","QA input",f"Unsupported suffix {suffix!r}",path=str(path)))
        except Exception as exc: items.append(finding("FAIL","FILE_READ_ERROR","QA input",str(exc),path=str(path)))
    return emit(items,args.json)

def parser():
    root=argparse.ArgumentParser(description=__doc__); sub=root.add_subparsers(dest="command",required=True)
    p=sub.add_parser('discover',help='Discover scientifically suitable figures using shared local rules')
    p.add_argument('input');p.add_argument('--sheet',default=0);p.add_argument('--context',help='Local JSON declarations and column-role mappings');p.add_argument('--goal',default='auto',choices=['auto','overview','distribution','effect','uncertainty']);p.add_argument('--out',help='New output directory with real-data editable previews');p.add_argument('--json',action='store_true')
    p.add_argument('--link-views',action='store_true',help='Link candidate views of exactly the same rendered input table in the saved project (requires --out)')
    def discover_command(args):
        sys.path.insert(0,str(MAKE/'scripts'))
        from figure_discovery import command
        return command(args)
    p.set_defaults(func=discover_command)
    p=sub.add_parser("doctor"); p.add_argument("--font",default="Arial"); p.add_argument("--json",action="store_true"); p.set_defaults(func=doctor)
    p=sub.add_parser("inspect"); p.add_argument("input"); p.add_argument("--sheet",default=0); p.add_argument("--json",action="store_true"); p.set_defaults(func=inspect_data)
    p=sub.add_parser("route", help="Validate data roles and print a plotting command when ready"); p.add_argument("input"); p.add_argument("--sheet",default=0); p.add_argument("--json",action="store_true"); p.add_argument("--structure",choices=list(REQUIRED)); p.add_argument("--design",choices=["independent","paired","repeated","nested","technical-replicate"])
    p.add_argument("--outcome-type", choices=["continuous","binary","count","ordinal"],
                   help="Group comparisons only. Confirm the measurement scale. Only continuous outcomes use the mean comparison.")
    p.add_argument("--order",help="Comma-separated group labels, reference first. Required for group comparisons.")
    p.add_argument("--font",help="Pass the verified font family to the renderer.")
    for name in sorted(set().union(*(set(v) for v in REQUIRED.values()))-{"design"}): p.add_argument("--"+name)
    p.add_argument("--positive",help="positive outcome class value for ROC/PR; this is not a column name")
    p.add_argument("--outdir",default="results"); p.add_argument("--command-platform",choices=["windows","posix"]); p.set_defaults(func=route)
    p=sub.add_parser("qa"); p.add_argument("paths",nargs="+"); p.add_argument("--width-mm",type=float,help="final placed width for raster DPI and SVG text/line size"); p.add_argument("--min-text-pt",type=float,help="required minimum final text size; blocks when given, otherwise below 5 pt is a warning"); p.add_argument("--min-line-pt",type=float,default=0.25); p.add_argument("--font"); p.add_argument("--strict-sources",action="store_true"); p.add_argument("--json",action="store_true"); p.set_defaults(func=qa)
    p=sub.add_parser("duplicates", help="Check local images and SVG raster layers for duplicates and suspected overlap")
    p.add_argument("paths", nargs="+"); p.add_argument("--out", required=True, help="New report folder (never overwrites)"); p.add_argument("--json", action="store_true")
    def image_duplicates(args):
        sys.path.insert(0, str(POLISH / 'scripts'))
        from duplicate_files import run_cli
        return run_cli(args)
    p.set_defaults(func=image_duplicates)
    p=sub.add_parser("check-pdf-images", help="Screen embedded raster images across PDF pages for manual review, locally")
    p.add_argument("input", help="Local PDF (up to 20 MB and 200 pages)")
    p.add_argument("--out", required=True, help="New local report folder, including image previews")
    p.add_argument("--min-pixels", type=int, default=64, help="Minimum shorter source side in pixels (default 64)")
    p.add_argument("--min-points", type=float, default=12, help="Minimum shorter placed side in points (default 12)")
    p.add_argument("--json", action="store_true")
    def pdf_image_duplicates(args):
        sys.path.insert(0, str(POLISH / 'scripts'))
        from pdf_duplicates import run_cli
        return run_cli(args)
    p.set_defaults(func=pdf_image_duplicates)
    p=sub.add_parser('project-ops',help='Inspect a local Studio project or apply revision-checked operations to a new file (Node.js 18+)')
    p.add_argument('operation',choices=['inspect','apply','plan','evidence']);p.add_argument('project');p.add_argument('--patch');p.add_argument('--assignments');p.add_argument('--out');p.add_argument('--confirm-scientific-change',action='store_true')
    p.add_argument('--results', help='Local UTF-8 Results excerpt to propose a new plan')
    p.add_argument('--figure',help='Use 2 for main Fig. 2, ED2 for Extended Data Fig. 2, or S2 for Supplementary Fig. 2')
    def project_operations(args):
        node=shutil.which('node')
        if not node:raise ValueError('Project operations CLI requires Node.js 18+; use Figure Studio for browser-only preflight.')
        command=[node,str(POLISH/'scripts'/'studio_operations.cjs'),args.operation,args.project]
        if args.operation=='evidence':
            if args.figure and not args.results:raise ValueError('--figure requires --results')
            command.extend([args.results or '',args.out or '',args.figure or ''])
        elif args.figure or args.results:
            raise ValueError('--results and --figure apply only to evidence')
        if args.operation=='plan':
            if not args.assignments:raise ValueError('plan requires --assignments with confirmed existing-result roles and questions')
            command.append(args.assignments)
        if args.operation=='apply':
            if not args.patch or not args.out:raise ValueError('apply requires --patch and --out; the original project is never overwritten')
            command.extend([args.patch,args.out])
            if args.confirm_scientific_change:command.append('--confirm-scientific-change')
        return subprocess.call(command)
    p.set_defaults(func=project_operations)
    p=sub.add_parser("replay", help="Rerun active embedded data recipes and compare saved analyses without rewriting the project")
    p.add_argument("project")
    p.add_argument("--json", action="store_true")
    p.add_argument("--source", action="append", help="Check a supplied CSV, TSV or XLSX against recorded source rules. Repeat for multiple files.")
    p.add_argument("--show-values", action="store_true",
                   help="Include up to 8 changed cells per comparison in local output. May reveal sensitive data.")
    def project_replay(args):
        sys.path.insert(0, str(MAKE / "scripts"))
        sys.path.insert(0, str(POLISH / "scripts"))
        from studio_replay import run
        return run(args, emit, finding)
    p.set_defaults(func=project_replay)
    p=sub.add_parser("studio", help="Build an offline visual editor from existing SVG candidate bundles")
    p.add_argument("panels", nargs="+"); p.add_argument("--out"); p.add_argument("--project-out")
    p.add_argument("--title", default="Figure Studio"); p.add_argument("--columns", type=int, help="Grid columns: default 1 for one panel, otherwise 2")
    p.add_argument("--view", help="Initial SVG variant name; must exist in every input panel")
    p.add_argument("--panel-view", action="append", default=[], metavar="NUMBER=NAME", help="Override the initial view of one panel, numbered from 1. Repeat for more panels.")
    p.add_argument("--with-layouts", action="store_true", help="Prepare portrait and wide canvas alternatives from source data")
    p.set_defaults(func=lambda args: subprocess.call([sys.executable, str(POLISH/"scripts"/"figure_studio.py"),
        *args.panels, *(["--out", args.out] if args.out else []), *(["--project-out", args.project_out] if args.project_out else []), "--title", args.title, *(["--columns", str(args.columns)] if args.columns is not None else []), *(["--view", args.view] if args.view is not None else []), *("--panel-view=" + v for v in args.panel_view), *(["--with-layouts"] if args.with_layouts else [])]))
    p=sub.add_parser("studio-serve", help="Open a loopback-only data editing engine for an existing Studio HTML")
    p.add_argument("html"); p.add_argument("--port",type=int,default=8767)
    p.set_defaults(func=lambda args: subprocess.call([sys.executable,str(POLISH/"scripts"/"studio_server.py"),args.html,"--port",str(args.port)]))
    for name in ("inspect", "route", "discover"):
        sub.choices[name].set_defaults(sheet=None)
        sub.choices[name].add_argument("--excel-options", help="JSON file with headerRow and reviewed workbook choices")
    return root
def main():
    args=parser().parse_args()
    try: return args.func(args)
    except (ValueError,OSError) as exc:
        if hasattr(exc, "review"):
            return emit([finding("NEEDS_CONFIRMATION","WORKBOOK_REVIEW","Excel",str(exc),blocking=True)],
                        args.json, {"workbook_review": exc.review, "argv": None, "command": None})
        return emit([finding("FAIL","INPUT_ERROR","Input",str(exc))],bool(getattr(args,"json",False)))
if __name__=="__main__": raise SystemExit(main())
