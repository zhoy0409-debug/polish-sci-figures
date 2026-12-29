"""Build the editable, synthetic quick start from the public example table."""
import json
import re
import shutil
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path[:0] = [str(ROOT / "skills" / skill / "scripts")
                for skill in ("make-sci-data-figures", "polish-sci-figures")]
import figure_workbench as wb
import figure_studio as studio

VIEWS = {"raw_points_estimate_ci": "points", "raincloud": "distribution",
         "estimation_graphic": "difference"}
# Keep the three published examples in their original slots. Additional
# views are embedded in the editable example so they work offline.
EXTRA_VIEWS = ["box_raw_points", "violin_raw_points"]


def build():
    with TemporaryDirectory() as folder, wb.matplotlib.rc_context({"svg.hashsalt": "first-figure"}):
        source = Path(folder) / "demo-observations.csv"
        shutil.copyfile(ROOT / "docs" / "media" / source.name, source)
        bundle = source.parent / "first-figure"
        wb.generate(source, "group", "value", "independent", bundle, subject="unit",
                    order_text="Control,Treatment", colors_text="#295783,#D55956",
                    font_requested="DejaVu Sans")

        # Only public, portable metadata belongs in the shared project.
        plan = bundle / "analysis_plan.json"
        analysis = json.loads(plan.read_text(encoding="utf-8"))
        analysis["synthetic_example"] = True
        analysis["font"].pop("font_file", None)
        wb.write_json(plan, analysis)
        for path in bundle.glob("*.svg"):
            if path.stem not in VIEWS and path.stem not in EXTRA_VIEWS:
                path.unlink()
                continue
            svg = path.read_text(encoding="utf-8")
            svg = re.sub(r" *<dc:date>[^<]*</dc:date>\n", "", svg)
            svg = re.sub(r"<dc:title>Matplotlib [^<]*</dc:title>", "<dc:title>a</dc:title>", svg)
            path.write_bytes(svg.encode("utf-8"))
            if path.stem in VIEWS:
                shutil.copyfile(path, HERE / (VIEWS[path.stem] + ".svg"))

        project = studio.build_project([bundle], "First figure · Synthetic data", view="estimation_graphic")
        panel = project["panels"][0]
        order = sorted(VIEWS) + EXTRA_VIEWS
        panel["variants"].sort(key=lambda v: order.index(v["name"]))
        panel["initialVariant"] = project["initialState"]["panels"][panel["id"]]["variant"] = 0
        assert panel["variants"][0]["name"] == "estimation_graphic"
        assert len(panel["variants"]) == 5 and len(panel["table"]["rows"]) == 25
        assert panel["table"]["source"]["sha256"] == panel["table"]["sha256"]
        assert panel["table"]["sha256"] == panel["recipe"]["source_sha256"] == analysis["source_sha256"]
        payload = {"project": project, "state": project["initialState"], "checkpoints": [], "dataDrafts": {}}
        text = json.dumps(payload, indent=2, ensure_ascii=False, allow_nan=False)
        (HERE / "first-figure.json").write_bytes((text + "\n").encode("utf-8"))


if __name__ == "__main__":
    build()
