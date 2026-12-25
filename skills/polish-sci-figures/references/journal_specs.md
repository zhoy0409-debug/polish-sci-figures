# Journal-specific figure requirements

Do not treat a static table as an authority. Journal figure rules change and
may differ by article type. For a submission, retrieve the current official
author instructions and manuscript template before setting width, height,
font, resolution, file format, color mode, or panel-label convention.

Record the official source URL and retrieval date with the submission files.
Where the journal is unknown, retain a vector master and high-resolution PNG,
use readable typography, and defer final dimensions until a target is chosen.

## Verify from the official source

- single- and double-column width, maximum height, and composite-figure rules
- minimum text size at final print width and required font family
- raster resolution, color profile, and TIFF/EPS/PDF/SVG policy
- panel-label convention, figure-legend placement, and supplementary rules
- source-data, image-integrity, and accessibility requirements

The published width and height are the canvas contract. Apply them before
drawing and follow `canvas_profiles.md`; never create a tightly cropped SVG and
resize it later to imitate the required width.

For a public showcase, use the `showcase` rules in `SKILL.md`, not journal
submission rules.

## Local checks in Figure Studio

Use **Submission profiles** to select an artwork type and inspect the scope, source and snapshot date. The offline library references [Nature](https://research-figure-guide.nature.com/figures/building-and-exporting-figure-panels/), [PLOS ONE](https://journals.plos.org/plosone/s/figures), [PLOS Medicine](https://journals.plos.org/plosmedicine/s/figures), [Frontiers](https://www.frontiersin.org/guidelines/author-guidelines) and [BMJ](https://authors.bmj.com/writing-and-formatting/formatting-your-paper/). Distinguish Nature main and Extended Data files. Check the specific journal before using a publisher-wide entry. Record any local overrides separately.

In **Figure review → Legends, text & revisions**, generate a Chinese or English draft from available group and analysis records. Verify the result against the source. Enter the figure number and paste one reference or reviewer comment per line. Prefer explicit forms such as `Fig. 2A` and `Panel B`. Counts are checked for unambiguous single-panel mentions such as `Fig. 2A Control (n = 12)`. Recheck after editing and confirm each item manually. Save the local revision log before leaving the session. The log includes supplied text and group names.

In **Export → Last export check**, inspect the encoded file and optionally select its saved copy for comparison on supported devices (up to 64 MiB). Reopen the figure at final size to review glyphs, clipping and scientific content. A blank-image check or file match cannot establish accuracy or journal acceptance.
