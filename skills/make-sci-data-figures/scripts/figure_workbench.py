#!/usr/bin/env python3
"""Reproducible raw-data-to-figure workbench.

The implementation is intentionally small: it handles common independent and
paired group comparisons, records every assumption, and refuses to pretend it
covers complex experimental designs.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import logging
import math
import os
import sys
import tempfile
import warnings
from pathlib import Path

# The CLI and the studio also load this module by absolute file path.
_SCRIPT_DIR = str(Path(__file__).resolve().parent)
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)


def _ensure_mpl_config_dir() -> None:
    repo_root = Path(__file__).resolve().parents[3]
    for candidate in (
        Path(os.environ["MPLCONFIGDIR"]) if os.environ.get("MPLCONFIGDIR") else repo_root / ".cache" / "matplotlib",
        repo_root / ".cache" / "matplotlib",
        Path(tempfile.gettempdir()) / "polish-sci-figures-mplconfig",
    ):
        try:
            candidate.mkdir(parents=True, exist_ok=True)
            probe = candidate / ".write-test"; probe.write_text("ok", encoding="utf-8"); probe.unlink()
            os.environ["MPLCONFIGDIR"] = str(candidate)
            return
        except OSError:
            continue


_ensure_mpl_config_dir()

import matplotlib
matplotlib.use("Agg")
import matplotlib.font_manager as fm
import matplotlib.pyplot as plt
import numpy as np
from gallery_marks import prepare_marks, embed_marks, tag_color_source
import pandas as pd
from PIL import Image
from scipy import stats

FIGSIZE = (4.8, 3.6)
DPI = 200
DEFAULT_FONT = "Arial"
RNG_SEED = 20260719

# Some Windows Arial files contain optional metadata tables that fontTools does
# not subset into PDF. The artwork remains valid; keep that harmless internals
# message out of the user-facing command log.
logging.getLogger("fontTools.subset").setLevel(logging.ERROR)


def sheet_selector(value: str | int) -> str | int:
    """Accept the same zero-based index or worksheet name as the route CLI."""
    text = str(value).strip()
    digits = text[1:] if text.startswith(("+", "-")) else text
    return int(text) if digits.isdecimal() else text


def read_table(path: Path, sheet: str | int = 0, *,
               text_columns: tuple[str | None, ...] = ()) -> pd.DataFrame:
    from table_input import read_frame
    return read_frame(path, sheet, text_columns=text_columns)


def json_ready(value):
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return None if not np.isfinite(value) else float(value)
    if isinstance(value, (np.ndarray,)):
        return value.tolist()
    if pd.isna(value):
        return None
    return value


def write_json(path: Path, payload: dict) -> None:
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False, default=json_ready), encoding="utf-8")


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def checked_recipe_source(recipe_path: Path, recipe: dict) -> Path:
    """Only recolor the input underlying this bundle, including older recipes."""
    source = (recipe_path.parent / recipe["input"]).resolve()
    records = [recipe]
    for name in ("analysis_plan.json", "data_profile.json"):
        path = recipe_path.with_name(name)
        if path.is_file():
            records.append(json.loads(path.read_text(encoding="utf-8-sig")))
    hashes = {r["source_sha256"] for r in records if r.get("source_sha256")}
    if not hashes:
        raise ValueError("Missing source fingerprint. Regenerate the original bundle before recoloring.")
    if hashes != {file_sha256(source)}:
        raise ValueError("Source data changed. Restore the original file or regenerate a new analysis before recoloring.")
    if any(r.get("source_sheet", 0) != recipe.get("source_sheet", 0)
           for r in records if "source_sheet" in r or "source_sha256" in r):
        raise ValueError("Worksheet changed. Regenerate the analysis before recoloring.")
    if any(r.get("source_options", {}) != recipe.get("source_options", {})
           for r in records if "source_sha256" in r):
        raise ValueError("Import rules changed. Regenerate the analysis before recoloring.")
    return source


def load_palettes() -> dict[str, list[str]]:
    path = Path(__file__).resolve().parents[1] / "assets" / "palettes.json"
    return json.loads(path.read_text(encoding="utf-8"))


def resolve_palette(name: str, colors: str | None, n: int) -> list[str]:
    if colors:
        palette = [c.strip() for c in colors.split(",") if c.strip()]
    else:
        palettes = load_palettes()
        if name not in palettes:
            raise ValueError(f"Unknown palette '{name}'. Choose from: {', '.join(palettes)}")
        palette = palettes[name]
    if len(palette) < n:
        palette = (palette * math.ceil(n / len(palette)))[:n]
    return palette[:n]


def sequential_cmap(accent: str):
    """Palette-linked light-to-dark scale, preserving continuous numeric encoding."""
    from matplotlib.colors import LinearSegmentedColormap, to_rgb
    rgb = np.asarray(to_rgb(accent))
    light = 0.84 + 0.16 * rgb
    return LinearSegmentedColormap.from_list("studio_sequential", [light, rgb])


def resolve_font(requested: str, allow_fallback: bool = False) -> tuple[str, str | None, bool, bool]:
    try:
        path = fm.findfont(fm.FontProperties(family=requested), fallback_to_default=False)
        return requested, path, False, True
    except ValueError as exc:
        if not allow_fallback:
            raise ValueError(
                f"Required font '{requested}' is not installed. Install the target font, pass "
                "--font with an installed publication-approved family, or add --allow-font-fallback "
                "only for drafts that are not final submission files."
            ) from exc
        fallback = "DejaVu Sans"
        fallback_path = fm.findfont(fm.FontProperties(family=fallback), fallback_to_default=False)
        return fallback, fallback_path, True, False


def font_audit(requested: str, actual: str, font_path: str | None,
               fallback: bool, allow_fallback: bool) -> dict:
    return {
        "requested": requested,
        "actual": actual,
        "file": Path(font_path).name if font_path else None,
        "font_file": str(font_path) if font_path else None,
        "fallback": bool(fallback),
        "allow_font_fallback": bool(allow_fallback),
        "final_delivery_allowed": not fallback,
    }


def style(font: str) -> None:
    plt.rcParams.update({
        "font.family": font,
        "font.size": 10.5,
        "axes.labelsize": 12,
        "xtick.labelsize": 10.5,
        "ytick.labelsize": 10.5,
        "legend.fontsize": 10,
        "mathtext.fontset": "custom",
        "mathtext.rm": font,
        "mathtext.it": f"{font}:italic",
        "mathtext.bf": f"{font}:bold",
        "mathtext.cal": font,
        "axes.linewidth": 0.8,
        "xtick.major.width": 0.8,
        "ytick.major.width": 0.8,
        "svg.fonttype": "none",
        "pdf.fonttype": 42,
        "savefig.transparent": False,
    })


def profile_data(df: pd.DataFrame, group: str | None = None, value: str | None = None,
                 subject: str | None = None) -> dict:
    profile = {
        "rows": int(len(df)),
        "columns": list(df.columns),
        "column_types": {c: str(df[c].dtype) for c in df.columns},
        "missing": {c: int(df[c].isna().sum()) for c in df.columns},
        "duplicate_rows": int(df.duplicated().sum()),
        "warnings": [],
    }
    if group:
        if group not in df:
            raise ValueError(f"Group column '{group}' was not found.")
        profile["group_counts"] = {str(k): int(v) for k, v in df[group].value_counts(dropna=False).items()}
    if value:
        if value not in df:
            raise ValueError(f"Value column '{value}' was not found.")
        numeric = pd.to_numeric(df[value], errors="coerce")
        profile["non_numeric_outcomes"] = int((df[value].notna() & numeric.isna()).sum())
        profile["outcome_summary"] = {
            "n": int(numeric.notna().sum()), "mean": numeric.mean(), "sd": numeric.std(),
            "median": numeric.median(), "min": numeric.min(), "max": numeric.max(),
        }
    if subject:
        if subject not in df:
            raise ValueError(f"Subject column '{subject}' was not found.")
        if group:
            repeats = df.groupby(subject)[group].nunique(dropna=True)
            profile["subjects"] = int(df[subject].nunique(dropna=True))
            profile["subjects_in_multiple_groups"] = int((repeats > 1).sum())
            profile["duplicate_unit_group_rows"] = int(df.duplicated([subject, group], keep=False).sum())
    else:
        profile["warnings"].append(
            "No subject/biological-unit column was declared; independence cannot be verified from the table."
        )
    return profile


def bootstrap_ci(values: np.ndarray, statistic=np.mean, seed: int = RNG_SEED,
                 iterations: int = 5000) -> tuple[float, float]:
    values = np.asarray(values, dtype=float)
    values = values[np.isfinite(values)]
    if len(values) < 2:
        return (float("nan"), float("nan"))
    rng = np.random.default_rng(seed)
    indices = rng.integers(0, len(values), size=(iterations, len(values)))
    sampled = values[indices]
    estimates = np.apply_along_axis(statistic, 1, sampled)
    return tuple(np.percentile(estimates, [2.5, 97.5]))


def bootstrap_mean_difference(reference: np.ndarray, comparison: np.ndarray,
                              iterations: int = 5000) -> np.ndarray:
    """Deterministic bootstrap distribution for comparison minus reference."""
    reference = np.asarray(reference, dtype=float)
    comparison = np.asarray(comparison, dtype=float)
    rng = np.random.default_rng(RNG_SEED)
    ref = reference[rng.integers(0, len(reference), size=(iterations, len(reference)))]
    cmp = comparison[rng.integers(0, len(comparison), size=(iterations, len(comparison)))]
    return cmp.mean(axis=1) - ref.mean(axis=1)


def mean_ci(values: np.ndarray) -> tuple[float, float]:
    values = np.asarray(values, dtype=float)
    if len(values) < 2:
        return (float("nan"), float("nan"))
    mean = float(np.mean(values))
    half = float(stats.t.ppf(0.975, len(values) - 1) * stats.sem(values))
    return mean - half, mean + half


def welch_difference_ci(reference: np.ndarray, comparison: np.ndarray) -> tuple[float, float, float]:
    n0, n1 = len(reference), len(comparison)
    v0, v1 = np.var(reference, ddof=1), np.var(comparison, ddof=1)
    se2 = v0 / n0 + v1 / n1
    if se2 <= 0:
        return (float("nan"), float("nan"), float("nan"))
    df = se2**2 / ((v0 / n0) ** 2 / (n0 - 1) + (v1 / n1) ** 2 / (n1 - 1))
    difference = float(np.mean(comparison) - np.mean(reference))
    half = float(stats.t.ppf(0.975, df) * math.sqrt(se2))
    return difference - half, difference + half, float(df)


def welch_anova(groups: list[np.ndarray]) -> tuple[float, float, float, float]:
    """Welch one-way ANOVA without assuming equal variances."""
    groups = [np.asarray(g, float) for g in groups]
    n = np.array([len(g) for g in groups], float)
    means = np.array([np.mean(g) for g in groups])
    variances = np.array([np.var(g, ddof=1) for g in groups])
    if np.any(n < 2) or np.any(variances <= 0):
        return (float("nan"), float("nan"), float("nan"), float("nan"))
    weights = n / variances
    mean_w = np.sum(weights * means) / np.sum(weights)
    k = len(groups)
    term = np.sum(((1 - weights / np.sum(weights)) ** 2) / (n - 1))
    numerator = np.sum(weights * (means - mean_w) ** 2) / (k - 1)
    denominator = 1 + (2 * (k - 2) / (k**2 - 1)) * term
    f_value = numerator / denominator
    df1 = k - 1
    df2 = (k**2 - 1) / (3 * term)
    p_value = stats.f.sf(f_value, df1, df2)
    return float(f_value), float(p_value), float(df1), float(df2)


def format_p_value(p: float) -> str:
    """Return an exact compact value; italic P is added separately by mathtext."""
    if not np.isfinite(p):
        return "unavailable"
    if p != 0 and abs(p) < 0.001:
        exponent = int(math.floor(math.log10(abs(p))))
        coefficient = p / (10**exponent)
        return f"{coefficient:.2f} $\\times$ 10$^{{{exponent}}}$"
    return f"{p:.3f}"


BOOTSTRAP_ORDER = "unit-id-v1"


def _resampling_arrays(work, group, value, order, subject, bootstrap_order):
    """Only change the resampling frame. Plotted records retain their original row anchors."""
    if bootstrap_order == BOOTSTRAP_ORDER:
        work = work.sort_values(subject, kind="stable", key=lambda ids: ids.astype(str))
    return [work.loc[work[group].astype(str) == g, value].to_numpy(float) for g in order]


def analyse(df: pd.DataFrame, group: str, value: str, order: list[str], design: str,
            subject: str | None, bootstrap_order: str | None = BOOTSTRAP_ORDER) -> tuple[dict, pd.DataFrame]:
    if bootstrap_order not in (None, BOOTSTRAP_ORDER):
        raise ValueError("Unknown bootstrap ordering. Check the saved analysis recipe.")
    if len(order) != len(set(order)):
        raise ValueError("Each group must appear exactly once.")
    if not subject:
        raise ValueError("Inference requires --unit with the biological experimental-unit column.")
    if len({group, value, subject}) != 3:
        raise ValueError("Group, value and experimental-unit ID must be distinct columns.")
    work = df[[c for c in [group, value, subject] if c]].copy()
    numeric = pd.to_numeric(work[value], errors="coerce")
    invalid_numeric = work[value].notna() & numeric.isna()
    if invalid_numeric.any():
        examples = work.loc[invalid_numeric, value].astype(str).drop_duplicates().head(5).tolist()
        raise ValueError(f"Outcome column contains non-numeric values that need an explicit rule: {examples}")
    work[value] = numeric
    before = len(work)
    work = work.dropna(subset=[group, value])
    if work[subject].isna().any() or work[subject].astype(str).str.strip().eq("").any():
        raise ValueError("The biological experimental-unit column contains missing IDs.")
    from table_input import check_unit_spelling
    check_unit_spelling(v if keep else None for v, keep in zip(df[subject], df[group].notna() & numeric.notna()))
    if not np.isfinite(work[value].to_numpy(float)).all():
        raise ValueError("The outcome column contains infinite values; resolve them before analysis.")
    if len(work) and work[value].isin([0, 1]).all():
        raise ValueError("Only 0/1 outcomes observed. Check the column or choose a binary analysis instead of continuous comparisons.")
    dropped = before - len(work)
    arrays = [work.loc[work[group].astype(str) == g, value].to_numpy(float) for g in order]
    if any(len(x) < 3 for x in arrays):
        raise ValueError("Inferential output requires at least three biological experimental units per group.")
    if design == "independent" and work[subject].duplicated(keep=False).any():
        raise ValueError(
            "Independent data contain repeated experimental-unit IDs. Use a paired/repeated/nested design or "
            "declare how technical replicates are aggregated; rows will not be silently treated as independent."
        )
    diagnostics = {}
    for name, values in zip(order, arrays):
        q1, q3 = np.percentile(values, [25, 75])
        iqr = q3 - q1
        outliers = int(np.sum((values < q1 - 1.5 * iqr) | (values > q3 + 1.5 * iqr))) if iqr > 0 else 0
        diagnostics[name] = {
            "n": len(values),
            "skewness": float(stats.skew(values, bias=False)),
            "iqr_rule_outlier_count": outliers,
            "shape_warning": "Distribution diagnostics are unstable with n < 8." if len(values) < 8 else None,
        }
    result = {
        "design": design,
        "group_order": order,
        "group_n": {g: int(len(x)) for g, x in zip(order, arrays)},
        "rows_dropped_for_missing_group_or_outcome": int(dropped),
        "primary_estimand": None,
        "primary_test": None,
        "sensitivity_test": None,
        "multiplicity": "No pairwise family was tested by this workbench.",
        "assumption_diagnostics": diagnostics,
        "limitations": [],
    }
    if bootstrap_order:
        result["bootstrap_order"] = bootstrap_order
        result["experimental_unit_column"] = subject
    if design == "independent":
        samples = _resampling_arrays(work, group, value, order, subject, bootstrap_order)
    if len(order) == 2 and design == "independent":
        a, b = arrays
        diff = float(np.mean(b) - np.mean(a))
        ci_low, ci_high, welch_df = welch_difference_ci(a, b)
        boot = bootstrap_mean_difference(*samples)
        t = stats.ttest_ind(b, a, equal_var=False, nan_policy="omit")
        mw = stats.mannwhitneyu(b, a, alternative="two-sided")
        result["primary_estimand"] = {"name": f"mean({order[1]}) - mean({order[0]})", "estimate": diff,
                                       "ci95": [ci_low, ci_high], "ci_method": "Welch-Satterthwaite",
                                       "bootstrap_ci95_sensitivity": np.percentile(boot, [2.5, 97.5]).tolist()}
        result["primary_test"] = {"name": "Welch two-sample t-test", "statistic": t.statistic,
                                   "degrees_of_freedom": welch_df, "p_value": t.pvalue}
        result["sensitivity_test"] = {"name": "Mann-Whitney U rank/distribution test",
                                       "statistic": mw.statistic, "p_value": mw.pvalue}
        result["limitations"].append("Independence is a user-declared assumption; verify the biological unit.")
    elif len(order) == 2 and design == "paired":
        if not subject:
            raise ValueError("Paired design requires --subject.")
        duplicate_cells = work.duplicated([subject, group], keep=False)
        if duplicate_cells.any():
            raise ValueError(
                "Paired data contain multiple rows for the same subject and group. Declare whether these are "
                "technical replicates, repeated measurements, or separate biological units before aggregation/modeling."
            )
        pivot = work.pivot(index=subject, columns=group, values=value)
        missing_cols = [g for g in order if g not in pivot]
        if missing_cols:
            raise ValueError(f"Paired groups missing from subject table: {missing_cols}")
        complete = pivot[order].dropna()
        if bootstrap_order:
            # Sort complete pairs as a unit, never the two measurements separately.
            complete = complete.sort_index(kind="stable", key=lambda ids: ids.astype(str))
        if len(complete) < 3:
            raise ValueError("Paired inference needs at least three complete pairs.")
        diffs = complete[order[1]].to_numpy() - complete[order[0]].to_numpy()
        ci = mean_ci(diffs)
        t = stats.ttest_rel(complete[order[1]], complete[order[0]])
        try:
            wilcoxon = stats.wilcoxon(diffs)
            sensitivity = {"name": "Wilcoxon signed-rank test", "statistic": wilcoxon.statistic,
                           "p_value": wilcoxon.pvalue}
        except ValueError as exc:
            sensitivity = {"name": "Wilcoxon signed-rank test", "error": str(exc)}
        result["complete_pairs"] = int(len(complete))
        result["incomplete_subjects_excluded"] = int(len(pivot) - len(complete))
        result["primary_estimand"] = {"name": f"paired mean({order[1]} - {order[0]})",
                                       "estimate": float(np.mean(diffs)), "ci95": list(ci),
                                       "ci_method": "paired t interval",
                                       "bootstrap_ci95_sensitivity": list(bootstrap_ci(diffs))}
        result["primary_test"] = {"name": "Paired t-test", "statistic": t.statistic, "p_value": t.pvalue}
        result["sensitivity_test"] = sensitivity
        return result, complete.reset_index()
    elif len(order) > 2 and design == "independent":
        f_value, p_value, df1, df2 = welch_anova(arrays)
        kw = stats.kruskal(*arrays)
        result["primary_estimand"] = {
            "name": "group means with 95% t confidence intervals",
            "groups": {g: {"mean": float(np.mean(x)), "ci95": list(mean_ci(x)),
                            "bootstrap_ci95_sensitivity": list(bootstrap_ci(sample))}
                       for g, x, sample in zip(order, arrays, samples)},
        }
        result["primary_test"] = {"name": "Welch one-way ANOVA", "statistic": f_value,
                                   "p_value": p_value, "df1": df1, "df2": df2}
        result["sensitivity_test"] = {"name": "Kruskal-Wallis rank/distribution test",
                                       "statistic": kw.statistic, "p_value": kw.pvalue}
        result["limitations"].append("A global test does not identify pairwise differences; no post-hoc claims were made.")
    else:
        raise ValueError("This compact workbench supports paired designs only for exactly two groups.")
    return result, work


def display_estimate(value: float) -> str:
    """Stabilize last-bit summation noise at display ties, without changing the analysis."""
    # A 2.475 difference can land a few ulps either side of the 3-digit
    # rounding boundary when input rows are reordered. Keep guard digits
    # here only; stored estimates, intervals and tests retain full precision.
    return format(float(format(value, ".14g")), ".3g")


def add_stat_line(fig, analysis: dict) -> None:
    primary = analysis.get("primary_test") or {}
    p = primary.get("p_value", float("nan"))
    estimand = analysis.get("primary_estimand") or {}
    if "estimate" in estimand and "ci95" in estimand:
        low, high = estimand["ci95"]
        label = "Paired mean difference" if analysis.get("design") == "paired" else "Mean difference"
        line = (f"{label} = {display_estimate(estimand['estimate'])} "
                f"(95% CI {display_estimate(low)} to {display_estimate(high)})")
    else:
        if not analysis.get("display_p_value"):
            return
        line = primary.get("name", "Global test")
    if analysis.get("display_p_value"):
        line += f"; $\\it{{P}}$ = {format_p_value(p)}"
    # Align the evidence line to the plotting area's left edge.  This keeps a
    # candidate series visually square instead of letting different text
    # lengths create a ragged right-anchored hierarchy.
    fig.text(0.20, 0.945, line,
             ha="left", va="top", fontsize=9.5, color="#333333")


def difference_axis_label(ylabel: str) -> str:
    """Keep effect-axis labels compact while retaining the supplied unit."""
    unit = ylabel[ylabel.rfind("("):] if ylabel.endswith(")") and "(" in ylabel else ""
    return f"Difference {unit}".rstrip()


def clean_axis(ax) -> None:
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    for name in ("left", "bottom"):
        ax.spines[name].set_color("#252A31")
        ax.spines[name].set_linewidth(0.9)
    ax.tick_params(direction="out", length=4, width=0.8, color="#252A31", pad=4)
    ax.grid(False)
    ax.set_axisbelow(True)


def finish_axes(fig, ax, ylabel: str) -> None:
    ax.set_ylabel(ylabel)
    ax.set_xlabel("")
    clean_axis(ax)
    fig.subplots_adjust(left=0.20, right=0.96, bottom=0.20, top=0.82)


def tag_category_groups(fig, ax, order, artists) -> None:
    """Identify complete categorical groups without changing their geometry.

    The editor moves these members horizontally as one group. The numeric axis
    and any separate effect-estimate axis deliberately remain outside this map.
    """
    axis_index = fig.axes.index(ax)
    groups = []
    ticks = ax.xaxis.get_major_ticks()
    for i, (label, (points, errorbar)) in enumerate(zip(order, artists)):
        prefix = f"studio-category-a{axis_index}-g{i}"
        members = []

        def tag(artist, suffix):
            if artist is not None:
                identifier = f"{prefix}-{suffix}"
                artist.set_gid(identifier)
                members.append(identifier)

        tag(points, "points")
        marker, caps, intervals = errorbar.lines
        tag_color_source(errorbar, points)
        if marker is not None:
            tag_color_source(marker, points)
        tag(marker, "mean")
        for j, cap in enumerate(caps):
            tag(cap, f"cap{j}")
        for j, interval in enumerate(intervals):
            tag(interval, "ci" if j == 0 else f"ci{j}")
        tag(ticks[i].label1, "label")
        tag(ticks[i].tick1line, "tick")
        groups.append({"label": str(label), "tick": f"{prefix}-tick", "members": members})
    metadata = getattr(fig, "_studio_category_groups", {"version": 1, "axes": []})
    metadata["axes"].append({"axis": f"axes_{axis_index + 1}", "groups": groups})
    fig._studio_category_groups = metadata


def embed_category_metadata(svg: str, fig) -> str:
    """Append the editor-only membership map to an already-rendered SVG."""
    svg = embed_marks(svg, fig)
    metadata = getattr(fig, "_studio_category_groups", None)
    if metadata is None:
        return svg
    payload = html.escape(json.dumps(metadata, ensure_ascii=False, allow_nan=False), quote=False)
    return svg.replace("</svg>", f'<metadata id="studio-category-groups">{payload}</metadata>\n</svg>')


def plot_estimation_graphic(work: pd.DataFrame, group: str, value: str, order: list[str],
                            colors: list[str], ylabel: str, analysis: dict):
    arrays = [work.loc[work[group].astype(str) == g, value].to_numpy(float) for g in order]
    samples = _resampling_arrays(work, group, value, order, analysis.get("experimental_unit_column"),
                                 analysis.get("bootstrap_order"))
    boot = bootstrap_mean_difference(*samples)
    fig = plt.figure(figsize=FIGSIZE)
    grid = fig.add_gridspec(1, 2, left=0.17, right=0.96, bottom=0.20, top=0.82,
                            width_ratios=[1.35, 1.0], wspace=0.42)
    raw_ax = fig.add_subplot(grid[0, 0])
    effect_ax = fig.add_subplot(grid[0, 1])
    rng = np.random.default_rng(RNG_SEED)
    group_artists = []
    for i, (values, color) in enumerate(zip(arrays, colors)):
        points = raw_ax.scatter(i + rng.uniform(-0.13, 0.13, len(values)), values, s=27,
                       color=color, alpha=0.76, edgecolor="white", linewidth=0.35, zorder=3)
        mean = float(np.mean(values))
        low, high = mean_ci(values)
        errorbar = raw_ax.errorbar(i, mean, yerr=[[mean - low], [high - mean]], fmt="o",
                        color="#20242A", markerfacecolor="white", markeredgewidth=1.2,
                        markersize=5.8, capsize=4, linewidth=1.3, zorder=5)
        group_artists.append((points, errorbar))
    raw_ax.set_xticks(range(2), order)
    raw_ax.set_ylabel(ylabel)
    clean_axis(raw_ax)
    tag_category_groups(fig, raw_ax, order, group_artists)

    violin = effect_ax.violinplot([boot], positions=[0], widths=0.72,
                                  showmeans=False, showmedians=False, showextrema=False)
    body = violin["bodies"][0]
    body.set_facecolor(colors[1])
    body.set_edgecolor(colors[1])
    body.set_alpha(0.22)
    effect = float(analysis["primary_estimand"]["estimate"])
    low, high = analysis["primary_estimand"]["ci95"]
    effect_ax.errorbar(0, effect, yerr=[[effect - low], [high - effect]], fmt="o",
                       color="#20242A", markerfacecolor=colors[1], markeredgecolor="white",
                       markeredgewidth=0.7, markersize=6.5, capsize=4, linewidth=1.5, zorder=5)
    effect_ax.axhline(0, color="#8E98A3", linewidth=0.9, linestyle=(0, (3, 2)), zorder=1)
    effect_ax.set_xticks([0], [f"{order[1]} −\n{order[0]}"])
    effect_ax.set_ylabel(difference_axis_label(ylabel))
    effect_ax.set_xlim(-0.58, 0.58)
    clean_axis(effect_ax)
    add_stat_line(fig, analysis)
    return fig


def density_outline(values: np.ndarray):
    """Scott Gaussian KDE with visible tails; coordinates are estimates, not observations.

    Evaluate at 256 positions, extending three bandwidths past observed extrema.
    Degenerate samples have no estimated density (their raw points still render).
    """
    from scipy.stats import gaussian_kde
    values = np.asarray(values, dtype=float)
    if len(values) < 2 or np.ptp(values) <= np.finfo(float).eps * max(1, abs(values).max()):
        return None
    kde = gaussian_kde(values, bw_method='scott')
    bandwidth = float(np.sqrt(kde.covariance[0, 0]))
    support = np.linspace(values.min() - 3 * bandwidth, values.max() + 3 * bandwidth, 256)
    density = kde(support)
    return support, density / density.max()


def distribution_summary(ax, x, values, color):
    q1, median, q3 = np.percentile(values, [25, 50, 75])
    ax.plot([x, x], [q1, q3], color=color, linewidth=3, solid_capstyle='round', zorder=4)
    ax.scatter([x], [median], s=17, facecolor='white', edgecolor=color, linewidth=.9, zorder=5)


def plot_raincloud(work: pd.DataFrame, group: str, value: str, order: list[str],
                   colors: list[str], ylabel: str, analysis: dict):
    arrays = [work.loc[work[group].astype(str) == g, value].to_numpy(float) for g in order]
    positions = np.arange(len(order), dtype=float)
    fig, ax = plt.subplots(figsize=FIGSIZE)
    rng = np.random.default_rng(RNG_SEED)
    for i, (values, color) in enumerate(zip(arrays, colors)):
        outline = density_outline(values)
        if outline is not None:
            support, density = outline
            ax.fill_betweenx(support, i + .10, i + .10 + .27 * density,
                             facecolor=color, alpha=.16, linewidth=0, zorder=1)
            ax.plot(i + .10 + .27 * density, support, color=color, alpha=.65, linewidth=.8)
        ax.scatter(i - rng.uniform(.10, .28, len(values)), values, s=19,
                   color=color, alpha=.85, edgecolor='white', linewidth=.45, zorder=3)
        distribution_summary(ax, i + .015, values, color)
    ax.set_xticks(positions, order)
    ax.set_xlim(-0.5, len(order) - 0.42)
    finish_axes(fig, ax, ylabel)
    add_stat_line(fig, analysis)
    return fig


def plot_group_estimates(work: pd.DataFrame, group: str, value: str, order: list[str],
                         colors: list[str], ylabel: str, analysis: dict):
    fig, ax = plt.subplots(figsize=FIGSIZE)
    rng = np.random.default_rng(RNG_SEED)
    positions = np.arange(len(order))
    for y, (name, color) in enumerate(zip(order, colors)):
        values = work.loc[work[group].astype(str) == name, value].to_numpy(float)
        ax.scatter(values, y + rng.uniform(-0.13, 0.13, len(values)), s=18,
                   color=color, alpha=0.28, edgecolor="none", zorder=2)
        mean = float(np.mean(values))
        low, high = mean_ci(values)
        ax.errorbar(mean, y, xerr=[[mean - low], [high - mean]], fmt="o", color=color,
                    markeredgecolor="white", markeredgewidth=0.7, markersize=7,
                    capsize=4, linewidth=1.7, zorder=5)
    ax.set_yticks(positions, order)
    ax.invert_yaxis()
    ax.set_xlabel(ylabel)
    ax.set_ylabel("")
    clean_axis(ax)
    fig.subplots_adjust(left=0.25, right=0.96, bottom=0.20, top=0.82)
    add_stat_line(fig, analysis)
    return fig


def plot_points_ci(work: pd.DataFrame, group: str, value: str, order: list[str], colors: list[str],
                   ylabel: str, analysis: dict):
    fig, ax = plt.subplots(figsize=FIGSIZE)
    rng = np.random.default_rng(RNG_SEED)
    group_artists = []
    for i, (g, color) in enumerate(zip(order, colors)):
        vals = work.loc[work[group].astype(str) == g, value].to_numpy(float)
        jitter = rng.uniform(-0.16, 0.16, size=len(vals))
        points = ax.scatter(np.full(len(vals), i) + jitter, vals, s=24, alpha=0.72, color=color,
                   edgecolor="white", linewidth=0.35, zorder=3)
        mean = np.mean(vals)
        lo, hi = mean_ci(vals)
        errorbar = ax.errorbar(i, mean, yerr=[[mean - lo], [hi - mean]], fmt="o", color="#20242A",
                    markerfacecolor="white", markeredgewidth=1.2, markersize=5.5,
                    capsize=4, linewidth=1.25, zorder=5)
        group_artists.append((points, errorbar))
    ax.set_xticks(range(len(order)), order)
    finish_axes(fig, ax, ylabel)
    tag_category_groups(fig, ax, order, group_artists)
    add_stat_line(fig, analysis)
    return fig


def plot_box_points(work: pd.DataFrame, group: str, value: str, order: list[str], colors: list[str],
                    ylabel: str, analysis: dict):
    fig, ax = plt.subplots(figsize=FIGSIZE)
    arrays = [work.loc[work[group].astype(str) == g, value].to_numpy(float) for g in order]
    bp = ax.boxplot(arrays, positions=range(len(order)), widths=0.48, patch_artist=True,
                    showfliers=False, medianprops={"color": "#20242A", "linewidth": 1.2},
                    whiskerprops={"color": "#606872"}, capprops={"color": "#606872"})
    for patch, color in zip(bp["boxes"], colors):
        patch.set(facecolor=color, alpha=0.22, edgecolor=color, linewidth=1.1)
    rng = np.random.default_rng(RNG_SEED)
    for i, (vals, color) in enumerate(zip(arrays, colors)):
        ax.scatter(np.full(len(vals), i) + rng.uniform(-0.14, 0.14, len(vals)), vals,
                   s=23, color=color, alpha=0.72, edgecolor="white", linewidth=0.35, zorder=3)
    ax.set_xticks(range(len(order)), order)
    finish_axes(fig, ax, ylabel)
    add_stat_line(fig, analysis)
    return fig


def plot_violin_points(work: pd.DataFrame, group: str, value: str, order: list[str], colors: list[str],
                       ylabel: str, analysis: dict):
    fig, ax = plt.subplots(figsize=FIGSIZE)
    arrays = [work.loc[work[group].astype(str) == g, value].to_numpy(float) for g in order]
    rng = np.random.default_rng(RNG_SEED)
    for i, (vals, color) in enumerate(zip(arrays, colors)):
        outline = density_outline(vals)
        if outline is not None:
            support, density = outline
            ax.fill_betweenx(support, i - .25*density, i + .25*density,
                             facecolor=color, alpha=.13, linewidth=0, zorder=1)
            for side in (-1, 1):
                ax.plot(i + side*.25*density, support, color=color, alpha=.55, linewidth=.75)
        ax.scatter(np.full(len(vals), i) + rng.uniform(-.14, .14, len(vals)), vals,
                   s=18, color=color, alpha=.85, edgecolor='white', linewidth=.45, zorder=3)
        distribution_summary(ax, i, vals, color)
    ax.set_xticks(range(len(order)), order)
    ax.set_xlim(-.5, len(order)-.5)
    finish_axes(fig, ax, ylabel)
    add_stat_line(fig, analysis)
    return fig


def plot_paired(complete: pd.DataFrame, subject: str, order: list[str], colors: list[str],
                ylabel: str, analysis: dict):
    fig, ax = plt.subplots(figsize=FIGSIZE)
    for _, row in complete.iterrows():
        ax.plot([0, 1], [row[order[0]], row[order[1]]], color="#A9B0B7", linewidth=0.8, alpha=0.75, zorder=1)
    for i, (g, color) in enumerate(zip(order, colors)):
        ax.scatter(np.full(len(complete), i), complete[g], s=28, color=color,
                   edgecolor="white", linewidth=0.35, zorder=3)
    ax.set_xticks([0, 1], order)
    finish_axes(fig, ax, ylabel)
    add_stat_line(fig, analysis)
    return fig


def plot_paired_estimation(complete: pd.DataFrame, order: list[str], colors: list[str],
                           ylabel: str, analysis: dict):
    before = complete[order[0]].to_numpy(float)
    after = complete[order[1]].to_numpy(float)
    differences = after - before
    rng = np.random.default_rng(RNG_SEED)
    indices = rng.integers(0, len(differences), size=(5000, len(differences)))
    boot = differences[indices].mean(axis=1)
    fig = plt.figure(figsize=FIGSIZE)
    grid = fig.add_gridspec(1, 2, left=0.17, right=0.96, bottom=0.20, top=0.82,
                            width_ratios=[1.35, 1.0], wspace=0.42)
    raw_ax = fig.add_subplot(grid[0, 0])
    effect_ax = fig.add_subplot(grid[0, 1])
    for left, right in zip(before, after):
        raw_ax.plot([0, 1], [left, right], color="#A7AFB8", linewidth=1.0, alpha=0.8, zorder=1)
    raw_ax.scatter(np.zeros(len(before)), before, s=28, color=colors[0], edgecolor="white",
                   linewidth=0.35, zorder=3)
    raw_ax.scatter(np.ones(len(after)), after, s=28, color=colors[1], edgecolor="white",
                   linewidth=0.35, zorder=3)
    raw_ax.set_xticks([0, 1], order)
    raw_ax.set_ylabel(ylabel)
    clean_axis(raw_ax)

    violin = effect_ax.violinplot([boot], positions=[0], widths=0.72,
                                  showmeans=False, showmedians=False, showextrema=False)
    body = violin["bodies"][0]
    body.set_facecolor(colors[1])
    body.set_edgecolor(colors[1])
    body.set_alpha(0.22)
    effect = float(analysis["primary_estimand"]["estimate"])
    low, high = analysis["primary_estimand"]["ci95"]
    effect_ax.errorbar(0, effect, yerr=[[effect - low], [high - effect]], fmt="o",
                       color="#20242A", markerfacecolor=colors[1], markeredgecolor="white",
                       markeredgewidth=0.7, markersize=6.5, capsize=4, linewidth=1.5, zorder=5)
    effect_ax.axhline(0, color="#8E98A3", linewidth=0.9, linestyle=(0, (3, 2)), zorder=1)
    effect_ax.set_xticks([0], [f"{order[1]} −\n{order[0]}"])
    effect_ax.set_ylabel(difference_axis_label(ylabel))
    effect_ax.set_xlim(-0.58, 0.58)
    clean_axis(effect_ax)
    add_stat_line(fig, analysis)
    return fig


def plot_paired_difference(complete: pd.DataFrame, order: list[str], color: str,
                           ylabel: str, analysis: dict):
    fig, ax = plt.subplots(figsize=FIGSIZE)
    diffs = complete[order[1]].to_numpy(float) - complete[order[0]].to_numpy(float)
    rng = np.random.default_rng(RNG_SEED)
    ax.scatter(rng.uniform(-0.10, 0.10, len(diffs)), diffs, s=26, color=color, alpha=0.75,
               edgecolor="white", linewidth=0.35, zorder=3)
    mean = float(np.mean(diffs))
    low, high = analysis["primary_estimand"]["ci95"]
    ax.errorbar(0, mean, yerr=[[mean - low], [high - mean]], fmt="o", color="#20242A",
                markerfacecolor="white", markeredgewidth=1.2, markersize=5.5,
                capsize=4, linewidth=1.25, zorder=5)
    ax.axhline(0, color="#8E98A3", linewidth=0.8, linestyle="--", zorder=1)
    ax.set_xticks([0], [f"{order[1]} − {order[0]}"])
    finish_axes(fig, ax, f"Difference in {ylabel}")
    add_stat_line(fig, analysis)
    return fig


def save_figure(fig, stem: Path) -> None:
    prepare_marks(fig)
    for ext in ("png", "svg", "pdf"):
        output = stem.with_suffix(f".{ext}")
        fig.savefig(output, dpi=DPI, facecolor="white")
        if ext == "svg":
            # Matplotlib leaves spaces at the ends of multi-line path data.
            # Removing them is semantics-preserving and keeps the public
            # artifact friendly to source-control whitespace checks.
            svg = embed_category_metadata(output.read_text(encoding="utf-8"), fig)
            output.write_text("\n".join(line.rstrip() for line in svg.splitlines()) + "\n", encoding="utf-8")
    plt.close(fig)


def make_gallery(pngs: list[Path], output: Path) -> None:
    images = []
    for path in pngs:
        with Image.open(path) as opened:
            images.append(opened.convert("RGB"))
    width = max(im.width for im in images)
    height = max(im.height for im in images)
    gutter = 24
    # A vertical contact sheet preserves each panel's intended reading size on
    # a README page.  Three-across thumbnails make otherwise adequate type
    # illegible and introduce unrequested mini-titles.
    canvas = Image.new("RGB", (width, height * len(images) + gutter * (len(images) - 1)), "white")
    for i, im in enumerate(images):
        canvas.paste(im, ((width - im.width) // 2, i * (height + gutter)))
    canvas.save(output)


def generate(input_path: Path, group: str, value: str, design: str, outdir: Path,
             subject: str | None = None, order_text: str | list[str] | None = None,
             palette_name: str = "zhoy_muted", colors_text: str | None = None,
             unit_label: str | None = None, font_requested: str = DEFAULT_FONT,
             outcome_type: str = "continuous", scope: str = "exploratory",
             show_p_value: bool = False, allow_font_fallback: bool = False,
             sheet: str | int = 0, *, bootstrap_order: str | None = BOOTSTRAP_ORDER) -> list[Path]:
    df = read_table(input_path, sheet, text_columns=(group, subject))
    if group not in df or value not in df:
        raise ValueError(f"Expected columns '{group}' and '{value}'. Found: {list(df.columns)}")
    observed = [str(x) for x in df[group].dropna().drop_duplicates()]
    order = (list(order_text) if isinstance(order_text, list) else
             [x.strip() for x in order_text.split(",")] if order_text else observed)
    missing_groups = [x for x in order if x not in observed]
    if missing_groups:
        raise ValueError(f"Requested group order contains absent groups: {missing_groups}")
    if len(order) != len(observed) or set(order) != set(observed):
        raise ValueError("--order must contain every observed group exactly once.")
    if not subject:
        raise ValueError("--unit is required so rows cannot be mistaken for independent biological replicates.")
    if outcome_type != "continuous":
        raise ValueError("This workbench currently supports continuous outcomes only.")
    if show_p_value and scope != "confirmatory":
        raise ValueError("--show-p-value requires --scope confirmatory and a pre-specified analysis family.")
    outdir.mkdir(parents=True, exist_ok=True)
    profile = profile_data(df, group, value, subject)
    actual_font, font_path, fallback, final_ok = resolve_font(font_requested, allow_font_fallback)
    font_info = font_audit(font_requested, actual_font, font_path, fallback, allow_font_fallback)
    if fallback:
        profile["warnings"].append(
            f"Requested font '{font_requested}' was unavailable; rendered with '{actual_font}' because "
            "--allow-font-fallback was set. This output is not approved as a final submission file."
        )
    style(actual_font)
    analysis, plotting_data = analyse(df, group, value, order, design, subject, bootstrap_order)
    analysis["experimental_unit_column"] = subject
    analysis["outcome_type"] = outcome_type
    analysis["scope"] = scope
    analysis["display_p_value"] = bool(show_p_value)
    if scope == "exploratory":
        analysis["limitations"].append(
            "Exploratory scope: P values are recorded for transparency but are not displayed or treated as confirmatory."
        )
    else:
        analysis["limitations"].append(
            "Confirmatory scope is user-declared. Verify that the outcome, contrast, analysis family, stopping rule, "
            "and any multiplicity control were pre-specified; this workbench cannot infer a study protocol."
        )
    analysis["font"] = font_info
    analysis["source_file"] = input_path.name
    analysis["source_sha256"] = file_sha256(input_path)
    if "source_sheet" in df.attrs:
        profile["source_sheet"] = analysis["source_sheet"] = df.attrs["source_sheet"]
        profile["source_options"] = analysis["source_options"] = df.attrs["source_options"]
    analysis["synthetic_example"] = "synthetic" in input_path.name.lower()
    colors = resolve_palette(palette_name, colors_text, len(order))
    ylabel = value if not unit_label else f"{value} ({unit_label})"
    figures = []
    if design == "paired":
        stem = outdir / "paired_estimation"
        save_figure(plot_paired_estimation(plotting_data, order, colors, ylabel, analysis), stem)
        figures.append(stem.with_suffix(".png"))
        stem = outdir / "paired_trajectories"
        save_figure(plot_paired(plotting_data, subject, order, colors, ylabel, analysis), stem)
        figures.append(stem.with_suffix(".png"))
        stem = outdir / "paired_difference"
        save_figure(plot_paired_difference(plotting_data, order, colors[1], ylabel, analysis), stem)
        figures.append(stem.with_suffix(".png"))
    else:
        counts = [int((plotting_data[group].astype(str) == g).sum()) for g in order]
        if len(order) == 2:
            stem = outdir / "estimation_graphic"
            save_figure(plot_estimation_graphic(
                plotting_data, group, value, order, colors, ylabel, analysis
            ), stem)
            figures.append(stem.with_suffix(".png"))
        else:
            stem = outdir / "group_estimate_forest"
            save_figure(plot_group_estimates(
                plotting_data, group, value, order, colors, ylabel, analysis
            ), stem)
            figures.append(stem.with_suffix(".png"))
        if min(counts) >= 10:
            stem = outdir / "raincloud"
            save_figure(plot_raincloud(
                plotting_data, group, value, order, colors, ylabel, analysis
            ), stem)
            figures.append(stem.with_suffix(".png"))
        stem = outdir / "raw_points_estimate_ci"
        save_figure(plot_points_ci(plotting_data, group, value, order, colors, ylabel, analysis), stem)
        figures.append(stem.with_suffix(".png"))
        stem = outdir / "box_raw_points"
        save_figure(plot_box_points(plotting_data, group, value, order, colors, ylabel, analysis), stem)
        figures.append(stem.with_suffix(".png"))
        if min(counts) >= 10:
            stem = outdir / "violin_raw_points"
            save_figure(plot_violin_points(plotting_data, group, value, order, colors, ylabel, analysis), stem)
            figures.append(stem.with_suffix(".png"))
        else:
            analysis["limitations"].append("Violin candidate omitted because at least one group had fewer than 10 observations.")
    if design == "independent":
        from distribution_styles import render as render_distributions
        for name, fig in render_distributions(plotting_data, group, value, order, colors, ylabel, analysis, FIGSIZE):
            stem = outdir / name
            save_figure(fig, stem)
            figures.append(stem.with_suffix(".png"))
    write_json(outdir / "data_profile.json", profile)
    write_json(outdir / "analysis_plan.json", analysis)
    try:
        recipe_input = os.path.relpath(input_path.resolve(), start=outdir.resolve())
    except ValueError:
        recipe_input = str(input_path.resolve())
    recipe = {
        "input": recipe_input, "group": group, "value": value, "design": design,
        "subject": subject, "order": order, "palette": palette_name, "colors": colors_text,
        "unit_label": unit_label, "font": font_requested, "outcome_type": outcome_type,
        "scope": scope, "show_p_value": show_p_value,
        "allow_font_fallback": allow_font_fallback,
        "figsize_inches": FIGSIZE,
        "note": "Recoloring must not change data, statistics, geometry, labels, or group order.",
    }
    recipe["source_sha256"] = analysis["source_sha256"]
    if bootstrap_order:
        recipe["bootstrap_order"] = bootstrap_order
    if "source_sheet" in analysis:
        recipe["source_sheet"] = analysis["source_sheet"]
        recipe["source_options"] = analysis["source_options"]
    write_json(outdir / "figure_recipe.json", recipe)
    make_gallery(figures, outdir / "candidate_gallery.png")
    return figures


def run_profile(args) -> None:
    df = read_table(Path(args.input), args.sheet, text_columns=(args.group, args.subject))
    payload = profile_data(df, args.group, args.value, args.subject)
    if args.output:
        write_json(Path(args.output), payload)
    else:
        print(json.dumps(payload, indent=2, ensure_ascii=False, default=json_ready))


def run_generate(args) -> None:
    files = generate(Path(args.input), args.group, args.value, args.design, Path(args.outdir),
                     args.subject, args.order, args.palette, args.colors, args.unit_label, args.font,
                     args.outcome_type, args.scope, args.show_p_value, args.allow_font_fallback, sheet=args.sheet)
    print(f"Generated {len(files)} candidates in {Path(args.outdir).resolve()}")


def run_recolor(args) -> None:
    from table_input import recipe_sheet
    recipe_path = Path(args.recipe).resolve()
    recipe = json.loads(recipe_path.read_text(encoding="utf-8"))
    source = checked_recipe_source(recipe_path, recipe)
    generate(source, recipe["group"], recipe["value"], recipe["design"],
             Path(args.outdir), recipe.get("subject"), recipe["order"],
             args.palette, args.colors, recipe.get("unit_label"), recipe.get("font", DEFAULT_FONT),
             recipe.get("outcome_type", "continuous"), recipe.get("scope", "exploratory"),
             recipe.get("show_p_value", False),
             args.allow_font_fallback or recipe.get("allow_font_fallback", False),
             sheet=recipe_sheet(recipe), bootstrap_order=recipe.get("bootstrap_order"))
    print(f"Recolored figures written to {Path(args.outdir).resolve()}")


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="command", required=True)
    profile = sub.add_parser("profile", help="Inspect structure and missingness before inference")
    profile.add_argument("input")
    profile.add_argument("--sheet", type=sheet_selector, help="XLSX sheet name or zero-based index")
    profile.add_argument("--excel-options", help="JSON file with headerRow and reviewed workbook choices")
    profile.add_argument("--group")
    profile.add_argument("--value")
    profile.add_argument("--unit", dest="subject")
    profile.add_argument("--output")
    profile.set_defaults(func=run_profile)
    gen = sub.add_parser("generate", help="Generate fixed-canvas figure candidates")
    gen.add_argument("input")
    gen.add_argument("--sheet", type=sheet_selector, help="XLSX sheet name or zero-based index")
    gen.add_argument("--excel-options", help="JSON file with headerRow and reviewed workbook choices")
    gen.add_argument("--group", required=True)
    gen.add_argument("--value", required=True)
    gen.add_argument("--design", required=True, choices=["independent", "paired"])
    gen.add_argument("--unit", dest="subject", required=True,
                     help="Column identifying the biological experimental unit")
    gen.add_argument("--order", required=True, help="Comma-separated authoritative group order")
    gen.add_argument("--outcome-type", required=True, choices=["continuous"])
    gen.add_argument("--scope", choices=["exploratory", "confirmatory"], default="exploratory")
    gen.add_argument("--show-p-value", action="store_true")
    gen.add_argument("--palette", default="zhoy_muted")
    gen.add_argument("--colors", help="Comma-separated hex colors; overrides --palette")
    gen.add_argument("--unit-label")
    gen.add_argument("--font", default=DEFAULT_FONT)
    gen.add_argument("--allow-font-fallback", action="store_true",
                     help="permit a draft-only fallback font when --font is not installed")
    gen.add_argument("--outdir", required=True)
    gen.set_defaults(func=run_generate)
    recolor = sub.add_parser("recolor", help="Rerender a saved recipe using a new palette")
    recolor.add_argument("recipe")
    recolor.add_argument("--palette", default="okabe_ito")
    recolor.add_argument("--colors")
    recolor.add_argument("--allow-font-fallback", action="store_true",
                         help="permit a draft-only fallback font when the recipe font is not installed")
    recolor.add_argument("--outdir", required=True)
    recolor.set_defaults(func=run_recolor)
    return p


def main() -> None:
    warnings.filterwarnings("once", category=UserWarning)
    args = parser().parse_args()
    from table_input import apply_options
    apply_options(args)
    args.func(args)


if __name__ == "__main__":
    main()
