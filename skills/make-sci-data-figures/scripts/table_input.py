"""Read lexical cells once, then apply numeric missingness only to measures."""
from __future__ import annotations

import base64
import csv
from dataclasses import dataclass
import hashlib
import io
import json
from pathlib import Path
import re
import sys


def check_unit_spelling(values):
    """Detect ambiguous identities without merging records or changing IDs."""
    seen = {}
    for line, value in enumerate(values, 2):
        if value is None:
            continue
        raw = str(value)
        key = re.sub(r'[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]', '', raw).strip()
        if not key:
            raise ValueError(f'第 {line} 行的对象编号为空或不可见。 Row {line}: blank or invisible unit ID.')
        original, first = seen.setdefault(key, (raw, line))
        if raw != original:
            raise ValueError(f'第 {first}、{line} 行的编号仅有首尾空格或不可见字符差异，请核对原始记录。'
                             f' Rows {first} and {line}: check IDs differing only by surrounding spaces or invisible characters.')


@dataclass(frozen=True)
class Worksheet:
    sheet: str | int | None
    options: dict


def excel_options(filename):
    if not filename:
        return {}
    options = json.loads(Path(filename).read_text(encoding="utf-8-sig"))
    if not isinstance(options, dict) or set(options) - {"headerRow", "choices"}:
        raise ValueError("--excel-options requires a JSON object with headerRow and/or choices")
    return options


def apply_options(args):
    options = vars(args).pop("excel_options", None)
    if options:
        args.sheet = Worksheet(args.sheet, excel_options(options))


def recipe_sheet(recipe):
    return Worksheet(recipe.get("source_sheet", 0), recipe.get("source_options", {}))


class WorkbookReview(ValueError):
    """Incomplete review must not quietly feed downstream renderers."""
    def __init__(self, result):
        self.review = {k: result[k] for k in ("issue", "review", "sheets") if k in result}
        # Machine-readable diagnostics may go into terminal logs. Keep the
        # locations and collision counts, without sample identifiers.
        for column in self.review.get("review", {}).get("padded", []):
            column.pop("raw", None)
            column.pop("display", None)
        percent = self.review.get("review", {}).get("percent")
        if percent:
            percent.pop("stored", None)
        reason = {
            "formula": "Resolve errors or missing formula results in a trusted workbook first.",
            "review": "Choose hidden rows, padded identifiers and saved formula results as applicable.",
            "header": "Select a nonempty, unique header row.",
            "size": "Use at most 100 columns and 10000 observations.",
            "empty": "Select a header and at least one observation.",
            "cell": "Cell limit is 1000 characters.",
        }.get(result.get("issue"), "Select a worksheet by name or zero-based index.")
        if percent and percent.get('plainCell'):
            if result.get("issue") == "review" and not {"hidden", "padded", "cached"}.intersection(self.review["review"]):
                reason = ""
            reason = (reason + ' Check percentage and plain numeric scales before setting choices.percent to "stored".').strip()
        super().__init__(reason + " Use --sheet and --excel-options rules.json. " +
                         json.dumps(self.review, ensure_ascii=False))


def _workbook(raw, selection):
    if len(raw) > 2_000_000:
        raise ValueError("Workbook exceeds 2 MB. Export the selected table to CSV.")
    # The same bounded, read-only inspector serves the desktop and CLI.
    scripts = str(Path(__file__).resolve().parents[2] / "polish-sci-figures/scripts")
    if scripts not in sys.path:
        sys.path.insert(0, scripts)
    try:
        from studio_discovery import import_table
    except ImportError:
        raise ValueError("Install the companion polish-sci-figures skill for XLSX review or use CSV.") from None
    options = selection.options
    if not isinstance(options, dict) or set(options) - {"headerRow", "choices"}:
        raise ValueError("Invalid Excel import options")
    payload = {"data": base64.b64encode(raw).decode("ascii")}
    names = import_table({**payload, "action": "sheets"})["sheets"]
    sheet = selection.sheet
    if sheet is None:
        if len(names) != 1:
            raise WorkbookReview({"issue":"worksheet", "sheets":names})
        sheet = 0
    if not (isinstance(sheet, str) and sheet in names or type(sheet) is int and 0 <= sheet < len(names)):
        raise ValueError(f"Worksheet {sheet!r} was not found. Available sheets: {names}")
    result = import_table({**payload, "action": "inspect", "sheet": sheet, **options})
    if result.get("issue"):
        raise WorkbookReview(result)
    return result["rows"], {"sheet": names[sheet] if isinstance(sheet, int) else sheet,
                            "headerRow": options.get("headerRow", 1), "choices": options.get("choices", {})}


def read_rows(path, sheet=0, *, raw=None):
    """Return original cell strings and portable, path-free source metadata."""
    path = Path(path)
    suffix = path.suffix.lower()
    if suffix == ".xls":
        raise ValueError("Unsupported legacy .xls workbook. Save a copy as XLSX or CSV before importing.")
    if not path.is_file():
        raise ValueError(f"Input file does not exist: {path}")
    selection = sheet if isinstance(sheet, Worksheet) else Worksheet(sheet, {})
    if suffix not in (".csv", ".tsv", ".txt", ".xlsx"):
        raise ValueError(f"Unsupported input type {suffix!r}. Use CSV, TSV, or XLSX.")
    if raw is None:
        if suffix == ".xlsx" and path.stat().st_size > 2_000_000:
            raise ValueError("Workbook exceeds 2 MB. Export the selected table to CSV.")
        raw = path.read_bytes()
    if suffix == ".xlsx":
        rows, rules = _workbook(raw, selection)
    else:
        if selection.sheet not in (None, 0) or selection.options:
            raise ValueError("--sheet and --excel-options apply only to XLSX workbooks.")
        delimiter = "," if suffix == ".csv" else "\t"
        try:
            reader = csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), delimiter=delimiter, strict=True)
            rows = [row for row in reader if row]
        except csv.Error as exc:
            raise ValueError(f"Invalid delimited table: {exc}") from None
        rules = {}
    if len(rows) < 2:
        raise ValueError("Expected column headers and observations")
    if any(not x.strip() for x in rows[0]) or len(set(rows[0])) != len(rows[0]):
        raise ValueError("Column names must be nonempty and unique")
    if any(len(row) != len(rows[0]) for row in rows):
        raise ValueError("Table needs a header and consistent columns")
    canonical = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode()
    source = {"kind": "tsv" if suffix == ".txt" else suffix[1:], "name": path.name,
              "sha256": hashlib.sha256(raw).hexdigest(), "rowsSha256": hashlib.sha256(canonical).hexdigest(),
              **rules}
    return rows, source


def read_frame(path, sheet=0, *, preserve_text=False, text_columns=()):
    import pandas as pd
    rows, source = read_rows(path, sheet)
    frame = pd.DataFrame(rows[1:], columns=rows[0])
    frame.attrs["data_source"] = source
    if source["kind"] == "xlsx":
        frame.attrs["source_sheet"] = (sheet.sheet if isinstance(sheet, Worksheet) else sheet) or 0
        frame.attrs["source_options"] = {k: source[k] for k in ("headerRow", "choices")}
    if preserve_text:
        return frame
    for key in frame:
        cells = frame[key]
        # True blanks stay missing. A literal NA, N/A or NULL can be a real
        # identifier, group, category, or outcome label, including in Excel.
        if key in text_columns or (not text_columns and re.search(
                r"(^|[ _.-])(id|subject|sample|unit|group|participant|patient|feature|category|label|term|gene|arm)$",
                key, re.I)):
            frame[key] = cells.mask(cells.eq(""))
            continue
        numeric = cells.mask(cells.isin(["", "NA", "N/A", "NULL", "null", "NaN", "nan", "#N/A", "<NA>"]))
        try:
            frame[key] = pd.to_numeric(numeric, errors="raise")
        except (ValueError, TypeError):
            frame[key] = cells.mask(cells.eq(""))
    return frame


def gallery_frame(path, contract):
    """Template contracts declare the numeric columns and lexical labels."""
    required, numeric = contract[3:5]
    labels = set(required.split()) - set(numeric.split())
    return read_frame(path, text_columns=tuple(labels))
