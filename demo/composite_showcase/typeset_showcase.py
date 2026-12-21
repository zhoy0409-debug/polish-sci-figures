"""Typeset the two legacy showcase plates from their archived Git originals.

Run with the Figure 1 dependencies, Arial and a full checkout. The unchanged
panels are raster sources. Figure 2 annotations transcribe the displayed values,
not a new analysis. Figure 3 C and E are independent seeded simulations and I
uses the illustrative enrichment table from Figure 1. Panels are separate
examples, not analyses of a common sample set.
"""
import io
import subprocess

import make_figure_1 as plots
import matplotlib.pyplot as plt
import numpy as np

BASE = "7cb0c2af0ce63ed08c459cd74a2137bd662ce7a9"
W, H = 1500, 1320


def page(name, slots):
    source = subprocess.check_output(
        ["git", "show", f"{BASE}:demo/composite_showcase/{name}"], cwd=plots.HERE)
    plate = plt.imread(io.BytesIO(source), format="png")
    assert plate.shape[:2] == (H, W)
    fig = plt.figure(figsize=(15, 13.2), dpi=100)
    fig.figimage(plate, origin="upper", zorder=-10)
    for x, y, right, bottom in slots:
        fig.add_artist(plt.Rectangle((x/W, 1-bottom/H), (right-x)/W, (bottom-y)/H,
                                     transform=fig.transFigure, color="white",
                                     linewidth=0, zorder=-5))
    return fig


def save(fig, name):
    fig.savefig(plots.HERE / name, dpi=100, metadata={"Software": None, "Author": "a"})
    plt.close(fig)


def biology():
    name = "Figure_2_Basic_research.png"
    # Centre, top-origin baseline region, mantissa, exponent, available width.
    comparisons = [
        (186, 149, "7.6", -10, 108), (310, 149, "2.5", -10, 108),
        (433, 149, "1.2", -11, 108), (1243, 115, "9.2", -7, 130),
        (1197, 139, "6.7", -4, 130), (1152, 163, "3.7", -8, 130),
        (316, 533, "1.3", -8, 130), (259, 563, "1.6", -23, 110),
        (730, 541, "9.4", -5, 95), (637, 602, "0.002", None, 81),
        (823, 683, "0.042", None, 81), (917, 697, "8.5", -7, 88),
        (815, 931, "5.4", -9, 166), (1248, 936, "5.2", -21, 130),
        (1204, 964, "4.3", -19, 130), (1161, 991, "1.4", -22, 130)]
    slots = [(x-w//2, y-8, x+w//2, y+10) for x, y, _, _, w in comparisons]
    fig = page(name, slots + [(605, 296, 766, 347), (359, 1060, 501, 1086)])
    for x, y, value, exponent, _ in comparisons:
        label = ("Day 21: " if y == 931 else "") + r"$\mathit{P}$ = " + value
        if exponent is not None:
            label += rf" × 10$^{{{exponent}}}$"
        fig.text(x/W, 1-y/H, label, va="center", ha="center",
                 fontsize=9 if 500 < x < 1000 and y < 800 else 10)
    for y, line, value, color in [(309, "A549", "0.81", plots.BLUE),
                                   (335, "HT1080", "2.38", plots.RED)]:
        fig.text(608/W, 1-y/H, f"{line}: IC$_{{50}}$ = {value} µM", va="center", fontsize=10, color=color)
    fig.text(365/W, 1-1073/H, "Rescue: median 1.46", va="center", fontsize=10, color="#526e94")
    save(fig, name)


def sequencing():
    name = "Figure_3_Sequencing.png"
    fig = page(name, [(1000, 99, 1470, 444), (521, 501, 980, 865),
                      (645, 454, 982, 501), (980, 906, 1470, 1290),
                      (1080, 862, 1470, 906), (601, 141, 773, 161)])
    fig.text(605/W, 1-128/H, "Median unique: 87.4%", fontsize=10, va="center")
    plots.draw_pca(fig, np.random.default_rng(31), origin=(1100/W, 922/H),
                   genes=["SLC7A11", "GPX4", "TFRC", "ACSL4", "NFE2L2", "FTH1"])
    volcano = plots.draw_volcano(fig, np.random.default_rng(23), origin=(595/W, 518/H),
                                 size=(364/W, 290/H))
    assert len(volcano.texts) == 10
    plots.draw_enrichment(fig, origin=(1061/W, 112/H), size=(364/W, 290/H))
    save(fig, name)


if __name__ == "__main__":
    plots.configure("Arial")
    biology()
    sequencing()
