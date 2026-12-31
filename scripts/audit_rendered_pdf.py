"""Review native PDF text geometry, effective type size and strokes offline."""
from __future__ import annotations

import argparse
import hashlib
import sys
import json
import math
from pathlib import Path

import pypdfium2 as pdf
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "skills/polish-sci-figures/scripts"))
from studio_pdf import inspect_final_page as inspect, review_user_units


def editor_min_pt(path: Path) -> float:
    """Reuse only the measured text threshold. A PDF has no panel or object roles."""
    if path.stat().st_size > 32_000_000:
        raise ValueError("Select a Figure Studio review report up to 32 MB")
    report = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(report, dict) or report.get("schema") != "figure-quality/1":
        raise ValueError("Select figure-quality-report.json from Figure Studio")
    basis, profile = report.get("reviewBasis"), report.get("profile")
    value = basis.get("minTextPt") if isinstance(basis, dict) else None
    if (type(value) not in (int, float) or not 4 <= value <= 36
            or not isinstance(profile, dict) or profile.get("minTextPt") != value):
        raise ValueError("Missing or inconsistent review threshold. Save a new check report.")
    return float(value)


def audit(path, preview=None, min_pt=8.):
    if not math.isfinite(min_pt) or min_pt <= 0:
        raise ValueError("Minimum type size must be positive and finite")
    if path.stat().st_size > 64000000:
        raise ValueError("Inspect smaller files (64 MB maximum)")
    data = path.read_bytes()
    doc = pdf.PdfDocument(data)
    try:
        if not 1 <= len(doc) <= 60:
            raise ValueError("Inspect 1–60 pages per file")
        units = review_user_units(data, len(doc))
        if preview:
            preview.mkdir(parents=True, exist_ok=False)
        pages = []
        for n in range(len(doc)):
            page = doc[n]
            try:
                pages.append(inspect(page, n+1, preview, min_pt, user_unit=units[n]))
            finally:
                page.close()
        return dict(schema="figure-studio-pdf-review/1", pages=pages,
                    source_sha256=hashlib.sha256(data).hexdigest(),
                    min_pt=min_pt, diagnostic_key="Red: geometry. Blue: type below threshold.",
                    limits="Candidates only, up to 500 per page. Check internal clipping, rotated labels, outlines, images, fonts and form objects visually. Bounds in default PDF units from bottom left. Page and text sizes include verified UserUnit scaling.")
    finally:
        doc.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("pdf", type=Path)
    args.add_argument("--preview", type=Path, help="New folder for local page renders")
    args.add_argument("--out", type=Path, help="New JSON report")
    threshold = args.add_mutually_exclusive_group()
    threshold.add_argument("--studio-report", type=Path, help="Read the text threshold from a saved Figure Studio quality report")
    threshold.add_argument("--min-pt", type=float, default=8., help="Effective font size review threshold (general review 8 pt, override for a journal)")
    opts = args.parse_args()
    if opts.studio_report:
        try:
            opts.min_pt = editor_min_pt(opts.studio_report)
        except (OSError, ValueError) as exc:
            args.error(str(exc))
    data = json.dumps(audit(opts.pdf, opts.preview, opts.min_pt), indent=2)
    if opts.out:
        with opts.out.open("x", encoding="utf-8") as output:
            output.write(data + "\n")
    else:
        print(data)
