#!/usr/bin/env python3
"""Build the complete CLI plus three-Skill suite for release review."""

from __future__ import annotations

import argparse
from pathlib import Path
import re
from urllib.parse import quote, unquote
import zipfile


ROOT = Path(__file__).resolve().parents[1]
VERSION = "v1.22.0"
SKILL_NAMES = ("make-sci-data-figures", "standardize-sci-images", "polish-sci-figures")
EXCLUDED_PARTS = {"examples", "__pycache__"}
EXCLUDED_FILES = {"make_example_data.py"}
ROOT_FILES = ("sci_figures.py", "requirements.txt", "requirements-optional.txt", "README.md", "CHANGELOG.md", "LICENSE", "CITATION.cff")
SUPPORT_FILES = (
    'docs/figure-studio-usage-guide.md',
    'docs/qa/windows-next-stable/installed-collaborative-20261101.md',
    'docs/qa/windows-next-stable/installed-collaborative-20261101.json',
    'docs/qa/windows-next-stable/installer-checkbox-20261101.md',
    'docs/qa/windows-next-stable/installer-checkbox-20261101.json',
    'docs/qa/windows-next-stable/setup-payload-20261101.md',
    'docs/qa/windows-next-stable/setup-payload-20261101.json',
    'docs/figure-studio-western-blot.zh-CN.md',
    'docs/qa/windows-next-stable/wb-workflow-20261031.md',
    'docs/qa/windows-next-stable/wb-workflow-20261031.json',
    'docs/qa/windows-next-stable/wb-before-prototype-20261031.png',
    'docs/qa/windows-next-stable/wb-carbon-20261031.png',
    'docs/qa/windows-next-stable/wb-pearl-20261031.png',
    'docs/qa/windows-next-stable/wb-compact-20261031.png',
    'docs/qa/windows-next-stable/wb-workflow-20261031.webm',

    'docs/release-notes-v1.22.0.md',
    'docs/release-notes-v1.12.0.md',
    'docs/release-notes-v1.11.0.md',
    'docs/release-notes-v1.10.0.md',
    'docs/release-notes-v1.9.0.md',
    'docs/release-notes-v1.8.0.md',
    'docs/release-notes-v1.7.0.md',
    'docs/release-notes-v1.6.9.md',
    'docs/release-notes-v1.6.8.md',
    'demo/first-figure/README.md',
    'demo/first-figure/first-figure.json',
    'demo/first-figure/points.svg',
    'demo/first-figure/distribution.svg',
    'demo/first-figure/difference.svg',
    'demo/first-figure/build.py',
    'docs/release-notes-v1.6.7.md',
    'docs/release-notes-v1.6.6.md',
    'docs/release-notes-v1.6.5.md',
    'docs/release-notes-v1.6.4.md',
    'docs/release-notes-v1.6.3.md',
    'docs/qa/feedback-five-20261126/README.md',
    'docs/qa/feedback-five-20261126/calibration-preview.png',
    'docs/qa/feedback-five-20261126/group-preview.png',
    'docs/qa/feedback-five-20261126/offline-tiff-preview.png',
    'docs/qa/feedback-five-20261126/source-browser.json',
    'docs/qa/feedback-five-20261126/offline-tiff.json',
    'docs/release-notes-v1.6.2.md',
    'docs/release-notes-v1.6.0.md',
    'docs/qa/daily-studio-roundtrip.md',
    'docs/qa/panel-label-reference.md',
    'docs/release-notes-v1.5.0.md',
    'docs/figure-studio-submission-profiles.md',
    'docs/data-sources.md',
    'docs/fluorescence.md',
    'docs/paper-tools.md',
    'docs/research-workflow.md',
    'docs/figure-studio-workspace-and-feedback.md',
    'docs/windows-next-stable-summary.zh-CN.md',
    'docs/figure-studio-native-tiff.md',
    'docs/figure-review.zh-CN.md',
    'docs/figure-review.en.md',
    'docs/windows-next-stable-audit.md',
    'docs/release-notes-v1.4.25.md',
    'docs/release-notes-v1.4.26.md',
    'docs/release-notes-v1.4.24.md',
    'docs/release-notes-v1.4.23.md',
    'docs/release-notes-v1.4.22.md',
    'docs/release-notes-v1.4.21.md',
    'docs/figure-studio-appearance.md',
    'docs/update-scene-design.md',
    'docs/qa/carbon-atelier/design-tokens.md',
    'docs/qa/carbon-atelier/browser-validation.md',
    'docs/qa/carbon-atelier/theme-component-checks.json',
    'docs/qa/carbon-atelier/theme-layout-checks.json',
    'docs/qa/carbon-atelier/token-protection-checks.json',
    'docs/qa/carbon-atelier/token-audit-current.json',
    'docs/qa/carbon-atelier/update-scene-controlled.json',
    'docs/qa/carbon-atelier/regression-summary.json',
    'docs/qa/carbon-atelier/update-scene-controlled-rest-main.png',
    'docs/qa/carbon-atelier/update-scene-controlled-download-52.png',
    'docs/qa/carbon-atelier/update-scene-controlled-download-100.png',
    'docs/qa/carbon-atelier/update-scene-controlled-verified-ready.png',
    'docs/qa/carbon-atelier/update-scene-controlled-reduced-motion-live-progress.png',
    'docs/qa/carbon-atelier/update-scene-controlled-narrow-emulated-dpr-150.png',
    'scripts/build_update_mascot_scene.py',
    'docs/figure-studio-image-tools.md',
    'docs/figure-studio-photo-correction.md',
    'docs/figure-studio-photo-correction-validation.md',
    'docs/qa/photo-correction-20261019.json',
    'docs/qa/photo-correction-20261019-source29.json',
    'docs/qa/photo-correction-performance-20261019/README.md',
    'docs/qa/photo-correction-performance-20261019/manifest.json',
    'docs/qa/photo-correction-performance-20261019/privacy-review.json',
    'docs/qa/photo-correction-performance-20261019/summary.json',
    'docs/qa/photo-correction-performance-20261019/pair-25-raw.json',
    'docs/qa/photo-correction-performance-20261019/pair-25-summary.json',
    'docs/qa/photo-correction-performance-20261019/pair-26-raw.json',
    'docs/qa/photo-correction-performance-20261019/pair-26-summary.json',
    'docs/qa/photo-correction-performance-20261019/abba-a1-raw.json',
    'docs/qa/photo-correction-performance-20261019/abba-a1-summary.json',
    'docs/qa/photo-correction-performance-20261019/abba-b1-raw.json',
    'docs/qa/photo-correction-performance-20261019/abba-b1-summary.json',
    'docs/qa/photo-correction-performance-20261019/abba-b2-raw.json',
    'docs/qa/photo-correction-performance-20261019/abba-b2-summary.json',
    'docs/qa/photo-correction-performance-20261019/abba-a2-raw.json',
    'docs/qa/photo-correction-performance-20261019/abba-a2-summary.json',
    'docs/qa/photo-correction-performance-20261019/cpu-25-windows.json',
    'docs/qa/photo-correction-performance-20261019/cpu-26-windows.json',
    'docs/figure-studio-axes-round2.md',
    'docs/figure-studio-experience-round2-validation.md',
    'docs/scientific-image-evaluation-round2.md',
    'docs/qa/round2/public-image-engineering-results.json',
    'docs/qa/round2/private-image-engineering-summary.json',
    'docs/qa/round2/private-raster-api-summary.json',
    'docs/qa/round2/image-screening-performance.json',
    'docs/qa/round2/source-regressions.json',
    'docs/qa/round2/windows-installer.json',
    'docs/qa/round2/windows-axes.json',
    'docs/qa/round2/windows-discovery.json',
    'docs/qa/round2/windows-catalogue.json',
    'docs/qa/round2/windows-raster-export.json',
    'docs/qa/round2/windows-private-raster-api-summary.json',
    'docs/qa/round2/windows-background-screening-60.json',
    'docs/qa/round2/windows-image-tools-1280x720.json',
    'docs/qa/round2/windows-image-tools-1920x1080.json',
    'docs/qa/round2/windows-image-tools-1280x720-border-editor.png',
    'docs/qa/round2/windows-image-tools-1280x720-color-histogram.png',
    'docs/qa/round2/windows-image-tools-1920x1080-overview-roi.png',
    'docs/qa/round2/windows-image-tools-1920x1080-image-check.png',
    'docs/qa/round2/windows-synthetic-background-editing.png',
    'scripts/fixtures/real-image-sources.json',
    'scripts/prepare_real_image_regression.py',
    'scripts/evaluate_scientific_images.py',
    'scripts/benchmark_image_screening.py',
    'scripts/audit_rendered_pdf.py',
    'scripts/audit_private_image_corpus.py',
    'scripts/test_private_raster_api.py',
    'scripts/prepare_axis_real_data_qa.py',
    'scripts/build_duplicate_browser_batch.py',
    'scripts/prepare_reference_color_acceptance.py',
    'docs/qa/round2/windows-reference-color.json',
    'docs/qa/round2/windows-upgrade-0.1.19-to-0.1.20.json',
    'docs/qa/round2/image-tools-1280x720.json',
    'docs/qa/round2/image-tools-1920x1080.json',
    'docs/qa/round2/object-borders-browser.json',
    'docs/qa/round2/image-tools-1280x720-border-editor.png',
    'docs/qa/round2/image-tools-1280x720-color-display.png',
    'docs/qa/round2/image-tools-1280x720-color-histogram.png',
    'docs/qa/round2/image-tools-1280x720-image-check.png',
    'docs/qa/round2/image-tools-1280x720-overview-roi.png',
    'docs/qa/round2/image-tools-1920x1080-border-editor.png',
    'docs/qa/round2/image-tools-1920x1080-color-display.png',
    'docs/qa/round2/image-tools-1920x1080-color-histogram.png',
    'docs/qa/round2/image-tools-1920x1080-image-check.png',
    'docs/qa/round2/image-tools-1920x1080-overview-roi.png',
    'scripts/discover_figures.cjs',
    'docs/qa/figure-discovery/windows-independent-en.png',
    'docs/qa/figure-discovery/windows-paired-zh.png',
    'docs/qa/figure-discovery/windows-result.json',
    'docs/figure-discovery.md',
    'docs/figure-discovery-validation.md',
    'docs/qa/figure-discovery/independent-en.png',
    'docs/qa/figure-discovery/paired-zh.png',
    'docs/qa/figure-discovery/offline-editor.png',
    'docs/qa/figure-discovery/result.json',
    'docs/qa/figure-discovery/live-literature.json',
    "docs/release-notes-v1.4.20.md",
    "docs/release-notes-v1.4.19.md",
    "docs/release-notes-v1.4.18.md",
    "docs/release-notes-v1.4.17.md",
    "docs/release-notes-v1.4.16.md",
    "docs/release-notes-v1.4.15.md",
    "docs/release-notes-v1.4.14.md",
    "docs/release-notes-v1.4.13.md",
    "docs/release-notes-v1.4.12.md",
    "docs/release-notes-v1.4.11.md",
    "docs/release-notes-v1.4.10.md",
    "docs/release-notes-v1.4.9.md",
    "docs/release-notes-v1.4.8.md",
    "docs/release-notes-v1.4.7.md",
    "docs/release-v1.4.6.md",
    "docs/local-device-trial.md",
    "docs/image-duplicate-check.md",
    "docs/image-duplicate-validation.md",
    "docs/release-v1.4.5.md",
    "docs/release-v1.4.4.md",
    "README.en.md",
    "README.zh-CN.md",
    "docs/figure-studio-validation.md",
    "docs/figure-studio-deletion-and-contour-qa.md",
    "docs/platform-installation.md",
    "docs/platform-installation.en.md",
    "docs/release-v1.4.0.md",
    "docs/release-v1.4.0.en.md",
    "docs/release-v1.4.1.md",
    "docs/release-v1.4.1.en.md",
    "docs/release-v1.4.2.md",
    "docs/release-v1.4.2.en.md",
    "docs/release-v1.4.3.md",
    "docs/release-v1.4.3.en.md",
    "docs/editor-tour.en.md",
    "docs/editor-tour.zh-CN.md",
    "docs/media/figure-studio-overview.png",
    "docs/media/figure-studio-walkthrough.gif",
    "docs/media/figure-studio-walkthrough.mp4",
    "docs/media/figure-studio-start.png",
    "docs/media/figure-studio-template.png",
    "docs/media/figure-studio-data.png",
    "docs/media/figure-studio-refine.png",
    "docs/media/figure-studio-export.png",
    "docs/media/figure-studio-walkthrough.zh-CN.mp4",
    "docs/media/figure-studio-walkthrough.zh-CN.gif",
    "docs/media/figure-studio-start.zh-CN.png",
    "docs/media/figure-studio-template.zh-CN.png",
    "docs/media/figure-studio-data.zh-CN.png",
    "docs/media/figure-studio-refine.zh-CN.png",
    "docs/media/figure-studio-export.zh-CN.png",
    "docs/media/demo-observations.csv",
    "docs/windows-resource-benchmark.md",
    "docs/windows-resource-benchmark.en.md",
    "desktop/QUICKSTART.zh-CN.md",
    "desktop/QUICKSTART.en.md",
    "docs/live-preview-editing.zh-CN.md",
    "docs/live-preview-editing.en.md",
    "docs/live-preview-validation.md",
    "audit/live-preview-inventory.md",
    "docs/qa/live-preview/before-workflow-summary.json",
    "docs/qa/live-preview/component-regressions.json",
    "docs/qa/live-preview/README.md",
    "docs/qa/live-preview/p0-dev-pilot-01-summary.json",
    "docs/qa/live-preview/p0-dev-pilot-02-extended-summary.json",
    "docs/qa/live-preview/p0-pilot-retained-attempts.json",
    "docs/qa/live-preview/p1-fresh03-summary.json",
    "docs/qa/live-preview/discovery-component-summary.json",
    "docs/qa/live-preview/discovery-language-error-restore-regression.json",
    "docs/qa/live-preview/discovery-source-keyboard-regressions.json",
    "docs/qa/live-preview/resource-source13-stage-summary.json",
    "docs/qa/live-preview/resource-source15-blank-failure.json",
    "docs/qa/live-preview/resource-source15-blank-failure.png",
    "docs/qa/live-preview/blank-welcome-preview-regression.json",
    "docs/qa/live-preview/resource-retained-attempts.json",
    "docs/qa/live-preview/resource-source16-blank-summary.json",
    "docs/qa/live-preview/resource-source16-summary.json",
    "docs/qa/live-preview/source16-component-regressions.json",
    "docs/qa/live-preview/source17-component-regressions.json",
    "docs/qa/live-preview/source18-component-regressions.json",
    "docs/qa/live-preview/source19-component-regressions.json",
    "docs/qa/live-preview/source18-targeted-cpu-gc-diagnostic.json",
    "docs/qa/live-preview/source19-selection-refresh-browser.json",
    "docs/windows-native-ime-acceptance.md",
    "docs/qa/live-preview/source18-human-ime-summary.json",
    "docs/qa/live-preview/source18-human-ime-events.json",
    "docs/qa/live-preview/source18-human-ime-media.json",
    "docs/qa/live-preview/source18-native-ime-blur.gif",
    "docs/qa/live-preview/source18-native-ime-final.png",
    "docs/qa/live-preview/p0-source16-matrix-summary.json",
    "docs/qa/live-preview/touch-source16-summary.json",
    "docs/qa/live-preview/selection-source16-summary.json",
    "docs/qa/live-preview/p1-source16-summary.json",
    "docs/qa/live-preview/discovery-source16-summary.json",
    "docs/qa/live-preview/resource-source16-blank-preview.png",
    "docs/qa/live-preview/resource-source16-blank-cancel.png",
    "docs/qa/live-preview/resource-source16-literature-carbon.png",
    "docs/qa/live-preview/resource-source16-discovery-pearl-zh.png",
    "docs/qa/live-preview/discovery-source12-summary.json",
    "docs/qa/live-preview/four-panel-style-diagnostic.json",
    "docs/qa/live-preview/four-panel-style-final10-diagnostic.json",
    "docs/qa/live-preview/p0-source06-matrix-summary.json",
    "docs/qa/live-preview/p0-source06-retained-path-attempt.json",
    "docs/qa/live-preview/p0-source09-matrix-summary.json",
    "docs/qa/live-preview/p0-source11-interrupted-summary.json",
    "docs/qa/live-preview/p1-acceptance-status.json",
    "docs/qa/live-preview/p1-pilot-summary.json",
    "docs/qa/live-preview/p1-source11-summary.json",
    "docs/qa/live-preview/performance-v2-summary.json",
    "docs/qa/live-preview/performance-v2-final10-summary.json",
    "docs/qa/live-preview/performance-v2-final16-summary.json",
    "docs/qa/live-preview/performance-v2-final17-summary.json",
    "docs/qa/live-preview/performance-v2-final18-summary.json",
    "docs/qa/live-preview/performance-v2-final18-vs17.json",
    "docs/qa/live-preview/performance-v2-final19-summary.json",
    "docs/qa/live-preview/performance-v2-final19-vs17-18.json",
    "docs/qa/live-preview/four-panel-style-final16-diagnostic.json",
    "docs/qa/live-preview/four-panel-style-final17-diagnostic.json",
    "docs/qa/live-preview/four-panel-style-final18-diagnostic.json",
    "docs/qa/live-preview/four-panel-style-final19-diagnostic.json",
    "docs/qa/live-preview/source16-readonly-cpu-attribution.json",
    "docs/qa/live-preview/pane-selection-source17-summary.json",
    "docs/qa/live-preview/pane-zoom-source17-review.json",
    "docs/qa/live-preview/selection-source08-two-case-summary.json",
    "docs/qa/live-preview/source06-component-regressions.json",
    "docs/qa/live-preview/source08-component-regressions.json",
    "docs/qa/live-preview/source09-additional-regressions.json",
    "docs/qa/live-preview/source09-component-regressions.json",
    "docs/qa/live-preview/source10-component-regressions.json",
    "docs/qa/live-preview/source11-component-regressions.json",
    "docs/qa/live-preview/touch-source06-retained-failures.json",
    "docs/qa/live-preview/touch-source08-narrow-usability-failure.json",
    "docs/qa/live-preview/touch-source08-summary.json",
    "docs/qa/live-preview/touch-source09-summary.json",
    "docs/qa/live-preview/touch-source11-summary.json",
    "docs/qa/live-preview/windows-final09-package-source-match.json",
    "docs/qa/live-preview/windows09-stage-install-cleanup.json",
    "docs/qa/live-preview/screenshots/p0-dev-pilot-border-carbon-en.png",
    "docs/qa/live-preview/screenshots/p0-dev-pilot-axis-carbon-en.png",
    "docs/qa/live-preview/screenshots/p0-dev-pilot-docking-carbon-en.png",
    "docs/stable-performance-validation.md",
    "docs/windows-update-real-acceptance.md",
    "desktop/BUILD.md",
    "demo/composite_showcase/Figure_1_Bioinformatics.png",
    "demo/composite_showcase/Figure_2_Basic_research.png",
    "demo/composite_showcase/Figure_3_Sequencing.png",
    "demo/image_standardization/montage.png",
)


def include_file(path: Path) -> bool:
    relative = path.relative_to(ROOT)
    if any(part in EXCLUDED_PARTS for part in relative.parts):
        return False
    if path.name.startswith("test_") and path.suffix == ".py":
        return False
    if path.name in EXCLUDED_FILES:
        return False
    if path.name == "README.md" and "assets" in relative.parts:
        return False
    if path.suffix in {".pyc", ".pyo"}:
        return False
    return True


def release_files():
    for name in (*ROOT_FILES, *SUPPORT_FILES):
        yield ROOT / name
    for skill_name in SKILL_NAMES:
        for path in sorted((ROOT / "skills" / skill_name).rglob("*")):
            if path.is_file() and include_file(path):
                yield path


def archive_bytes(path: Path, included: set[str], version: str) -> bytes:
    """Keep runtime sources exact; link omitted maintainer files to this release."""
    relative = path.relative_to(ROOT).as_posix()
    if path.suffix != ".md" or not (relative in ROOT_FILES or relative in SUPPORT_FILES):
        return path.read_bytes()
    content = path.read_text(encoding="utf-8")
    def resolve_link(match):
        target = match.group(1)
        if target.startswith(("#", "/", "http:", "https:", "mailto:")):
            return match.group(0)
        address, _, anchor = target.partition("#")
        local = (path.parent / unquote(address)).resolve()
        if not local.is_relative_to(ROOT.resolve()):
            raise ValueError(f"Documentation link escapes release: {relative}: {target}")
        name = local.relative_to(ROOT.resolve()).as_posix()
        if name in included:
            return match.group(0)
        url = f"https://github.com/zhoy0409-debug/polish-sci-figures/blob/{quote(version)}/{quote(name)}"
        return "](" + url + ("#" + anchor if anchor else "") + ")"
    return re.sub(r"\]\(([^)\s]+)\)", resolve_link, content).encode("utf-8")


def build(version: str, outdir: Path) -> Path:
    outdir.mkdir(parents=True, exist_ok=True)
    archive = outdir / f"sci-figure-suite-{version}.zip"
    files = list(release_files())
    included = {path.relative_to(ROOT).as_posix() for path in files}
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as handle:
        for path in files:
            handle.writestr(path.relative_to(ROOT).as_posix(), archive_bytes(path, included, version))
    return archive


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", default=VERSION)
    parser.add_argument("--outdir", default="dist")
    args = parser.parse_args()
    archive = build(args.version, Path(args.outdir))
    print(archive)


if __name__ == "__main__":
    main()
