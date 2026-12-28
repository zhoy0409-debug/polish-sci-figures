"""Review native PDF text geometry, effective type size and strokes offline."""
from __future__ import annotations

import argparse
import sys
import json
import math
from pathlib import Path

import pypdfium2 as pdf
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "skills/polish-sci-figures/scripts"))
from studio_pdf import inspect_final_page as inspect


def audit(path, preview=None, min_pt=5.):
    if not math.isfinite(min_pt) or min_pt <= 0:
        raise ValueError("Minimum type size must be positive and finite")
    if path.stat().st_size > 64000000:
        raise ValueError("Inspect smaller files (64 MB maximum)")
    doc = pdf.PdfDocument(path)
    try:
        if not 1 <= len(doc) <= 60:
            raise ValueError("Inspect 1–60 pages per file")
        if preview:
            preview.mkdir(parents=True, exist_ok=False)
        pages = []
        for n in range(len(doc)):
            page = doc[n]
            try:
                pages.append(inspect(page, n+1, preview, min_pt))
            finally:
                page.close()
        return dict(schema="figure-studio-pdf-review/1", pages=pages,
                    min_pt=min_pt, diagnostic_key="Red: geometry. Blue: type below threshold.",
                    limits="Candidates only, up to 500 per page. Check internal clipping, rotated labels, outlines, images, fonts and form objects visually. Bounds in default PDF units from bottom left. Verify custom UserUnit scaling manually.")
    finally:
        doc.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("pdf", type=Path)
    args.add_argument("--preview", type=Path, help="New folder for local page renders")
    args.add_argument("--out", type=Path, help="New JSON report")
    args.add_argument("--min-pt", type=float, default=5., help="Effective font size review threshold (default 5 pt)")
    opts = args.parse_args()
    data = json.dumps(audit(opts.pdf, opts.preview, opts.min_pt), indent=2)
    if opts.out:
        with opts.out.open("x", encoding="utf-8") as output:
            output.write(data + "\n")
    else:
        print(data)
