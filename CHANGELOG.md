# Changelog

## Unreleased

## v1.22.0 — Figure Studio 0.18.0

- Select one panel and replace it in place with an image or PDF from the toolbar. Check both filenames after the change and undo to restore the original.
- Cancelling, unreadable files and failed replacements leave the original intact. Locked panels remain protected. Use Import files for multiple files, tables and projects.
- The context menu targets the panel under the pointer. Compact menus and toolbar controls fit smaller screens.
- Fix reopening local JSON projects when WebKit loads a standalone HTML file directly.
- Dragging dense figures skips unnecessary axis checks on unrelated elements while preserving checks on axes and anchored marks.

## v1.21.0 — Figure Studio 0.17.0

- Import Excel, CSV or TSV on the blank canvas, or paste cells with headers. Expand study design settings when needed. Restore the previous source after a failed replacement.
- Review invisible ID differences and mixed percentage formats before plotting. Check complete pairs and trace individual points to verified Excel cells.
- Click a thumbnail to preview a chart without changing the project. Apply or cancel explicitly. Search for a box plot, statistical stars or a single-column width in mm.
- Estimate PDF type size at the intended placement width and locate text potentially covered by later fills or strokes. Review crops, outlined text and images visually.
- Distinguish main, supplementary and Extended Data figures. Compare linked sentences between revisions. Reopen the discovery project or opt into linking compatible views from one run with --link-views.

## v1.20.0 — Figure Studio 0.16.0

- Set paired column roles in table headers. Preview signed changes, reverse the contrast or isolate incomplete records. Check each new worksheet separately and trace flagged values to Excel cells when original coordinates are available.
- Find group counts and check IDs or complete pairs with “show sample size”. Search for significance brackets or edit a selected point’s colour directly.
- Preview compatible views before switching charts. The editable example adds box and violin plots for the same 24 synthetic observations.
- Search for “width 85 mm” to open export preview. Keep dimensions consistent through multi-digit entry, decimal edits and preflight. Compare the rendered size with the target.
- Rerun PDF checks on the same file when type thresholds or journal rules change. Superseded reports cannot be saved as current.
- Review sample sizes, contrast direction and intervals against linked passages. Locate the original sentence and compare saved analyses and annotations during revision without rewriting the manuscript.

## v1.19.0 — Figure Studio 0.15.0

- Confirm study design and column roles beside the table preview. Find paired designs from search, or jump directly to a selected point’s colour and size controls.
- Keep mapped paired observations and connecting lines at data coordinates. Restore legacy offsets without losing styles and distinguish overlapping endpoints by ID, condition and value. Display aliases on a dumbbell axis leave original IDs in the project and source data.
- Compare paired records by unique unit and condition. Show value changes separately from reordered rows and flag ambiguous mappings for review.
- Review area-averaged fluorescence thumbnails and local detail at native resolution. Reuse compact titles on the canvas. Preview distinct display colours for channels with identical merge colours without altering the source readings.
- Keep the chosen output scope, format, size and resolution across preflight. Locate findings on rendered PDF pages. Reuse the editor’s minimum type size in the CLI with `--studio-report`. The general review threshold defaults to 8 pt.
- Distinguish main and supplementary citations and flag missing panel labels. Preview and export checked responses for one reviewer at a time.

## v1.18.0 — Figure Studio 0.14.0

- Keep arrow-key edits in the style inspector, support direct sizes and hex colours, and protect mapped observations from movement. Flag and restore displaced points in existing projects.
- Preserve real paired condition labels and contrast direction. Recover verified reference groups from older recipes and keep group order stable across chart choices.
- Reconcile source rows by unique identifiers while preserving file-change checks and private-value defaults. Check binary coding consistently at intake.
- Expand generated fluorescence titles after grid reflow. Show per-field scale length exceptions and preserve source calibration.

[Release notes](docs/release-notes-v1.18.0.md)

## v1.17.0 — Figure Studio 0.13.0

- Keep chart selection and contrast direction stable across previews, row reordering and project round trips. Distinguish the primary mean-difference interval from bootstrap sensitivity results.
- Review paired measurements together, trace missing records and confirm ambiguous outcome codes before analysis. Show source values in command-line replay only on request.
- Select overlapping points, inspect samples, and scope color and size to a group or panel. Align multiple panels and compare calibrated fluorescence channels by field.
- Follow recalculation through export, check typography across figures, and review a rendered PDF locally on desktop. Older projects retain their stored views and should be checked for comparison direction and interval labels.

[Release notes](docs/release-notes-v1.17.0.md)

## v1.16.0 — Figure Studio 0.12.0

- Inspect a selected chart mark alongside its source and result. Review a pasted table on the canvas, find commands by intent and save a panel proposal directly.
- Keep eligible decimal measurements numeric in Excel with display precision intact. Refresh linked ranges and flag affected evidence for review.
- Preserve scale contrast on fluorescence updates and detect inconsistent calibration within a shared field.
- Combine journal settings, grouped findings, reversible size previews and export. Test the point-to-source and check-to-download journeys in Chromium.

## v1.15.0 — Figure Studio 0.11.0

- Resume a local project or open an isolated example. Keep common actions by the selection, expose full categories on demand and fit the canvas to the available space.
- Share linked drafts, resolve compatible cell conflicts explicitly, distinguish short replacement from an overlay and check the impact before recalculation.
- Bind scale geometry and statistical labels to their sources, offer recovery for conflicting edits and preserve nonzero estimates at display precision.
- Preview crops across channels of the same field, navigate proposed panels by reading order and check explicit two-group estimates and confidence intervals in figure text.
- Inspect export annotations at higher zoom. Add separate marked PDF previews for possible text overlap, clipping, small type and intersecting paths.

## v1.14.0 — Figure Studio 0.10.0

- Separate the start view from editing. Choose tables, images or a saved project, then use contextual tools, recent commands and four export shortcuts.
- Keep interior blanks aligned to sample IDs and retain commas inside a single pasted column. Review pasted changes before recalculation and undo individual draft edits.
- Preserve linked fluorescence titles, flag exact duplicate planes and fix scale lengths in place. Resume an unapplied draft in the same session.
- Exclude supplementary-only sentences from main figure plans, keep workbook unit notes, renew consent after a share change and surface conflicting offline comment states.

## v1.13.0 — Figure Studio 0.9.0

- Retain compatible analysis choices during linked refresh and distinguish primary and displayed methods in legends and source data. Locate experimental unit conflicts by row.
- Export a per-figure workbook with a panel index. Compare blot lane coordinates, rename fluorescence fields and channels, and review reassignments before applying.
- Recheck changed panel evidence, navigate repeated excerpts, audit document references and keep reviewer quotations separate from current locations.
- Inspect curved strokes, share verified text copies, exchange lab layout templates and annotate offline snapshots.

## v1.12.0 — Figure Studio 0.8.0

- Associate Results excerpts with panels, review evidence and exchange plans with the local CLI.
- Trace plotted observations and summary marks to table rows. Review workbook relationships and key changes before replacing data.
- Reopen fluorescence groups after a scale update and resolve mismatched blot headings against source lanes.
- Scope sample counts by figure, preserve revision drafts and flag text crossed by lines. Match export checks to their settings.
- Separate editable render copies, read-only previews, selected source data and full projects.

## v1.11.0 — Figure Studio 0.7.0

- Protect conflicting edits, compare revisions, pin commands and check alignment feasibility.
- Trace linked charts and refresh a workbook across worksheets. Accept dropped tables and clipboard choices.
- Repair channel assignments, revisit source fields and apply calibrated bars across compatible images.
- Share manual review progress across preflight and paper views, save templates and style presets.
- Report Node.js availability, support per-panel views and verify legacy CSV sources.

## v1.10.0 — Figure Studio 0.6.0

- Review source column changes before updating linked panels. Compare embedded rows with explicit local files using replay --source.
- Inspect crop-aware fluorescence histograms, preview clipped pixels and render grayscale channel panels with a colour merge.
- Add synchronized grayscale and colour vision previews and verify batch SVG, PNG and TIFF outputs in Paper figures.

## v1.9.0 — Figure Studio 0.5.0

- Review spreadsheet import decisions, select updated local sources, refresh linked charts and replay supported analyses from saved project data.
- Assemble single-channel and merged fluorescence panels with shared crops, intensity controls and scale calibration.
- Apply scientific layouts and local batch edits with explicit targets, preview and undo. Match transferable colours by group name across presets and rerenders.
- Review main and supplementary figures together. Compare named colours, identical embedded images and caption references.
- Expand journal guidance and inspect encoded SVG, PNG and TIFF exports. Add homepage image regression checks.

[Release notes](docs/release-notes-v1.9.0.md)

## v1.8.0 — Figure Studio 0.4.0

- Review simple zero-padded Excel identifiers, hidden rows and formula results before importing. The command-line discovery tools also flag workbook issues.
- Link charts explicitly to the same table, compare changes and recompute the group in one undoable operation.
- Preview and copy chart styles across panels, align within an existing grid and keep locked positions.
- Retain image calibration provenance and share a calibration with individually selected compatible images after confirming acquisition conditions.
- Run a preflight from export controls and locate supported data, annotation, resolution and styling issues.
- Cache macOS dependency downloads per architecture, allow one-architecture retries and run bounded native library probes in parallel.

## v1.7.0 — Figure Studio 0.3.0

- Show relevant editing shortcuts for images, linked insets, text, data charts and multiple selections. Apply colour adjustments to selected images together.
- Review scale bars that no longer fit after recalibrating the source image. Choose a replacement length for each affected inset or cancel without changing the figure.
- Confirm a field width from explicit, matching X and Y pixel sizes on eligible original OME-TIFF imports.
- Choose an Excel worksheet and header row in Figure Discovery. Preview the data before import even when the workbook starts with a cover sheet.

## v1.6.9 — Figure Studio 0.2.10

- Calibrate from a known source bar or full field width in the same panel used to display a scale bar. Linked insets retain their calibration when the source bar is removed.
- Show the source name, calibrated widths and automatic inset bar length. Leave unknown measurements blank and flag oversized bars.
- Place volcano labels and legends using the final figure size and font. Preserve zero-padded feature IDs across plotting and redraws.
- Label each zero effect once without assigning a direction. Distinguish exploratory rankings when no directional hits pass the thresholds.

## v1.6.8 — Figure Studio 0.2.9

- Preserve the selected XLSX worksheet when routing, generating candidates, redrawing layouts and recoloring. Store the worksheet and source digest with the analysis.
- Require an explicit, complete group order in the comparison CLI. Preserve leading zeros in text IDs and flag duplicate units or incomplete pairs before rendering.
- Stop palette-only rerenders if the source file has changed. Deliberate data replacement in Studio still recomputes the analysis.
- Ship a three-view editable project with 24 synthetic observations, the original table and bilingual instructions.

## v1.6.7 — Figure Studio 0.2.8

- Add multi-group statistics to Figure Studio: one-way ANOVA with Tukey HSD or Dunnett comparisons and Kruskal–Wallis with Dunn comparisons for three or more independent groups, each reporting its omnibus test.
- Add the Fisher exact test for independent yes/no (0/1) outcomes, with the difference of proportions, a Newcombe 95% interval and the odds ratio.
- Add the exact McNemar test for paired yes/no outcomes, with the paired difference of proportions and its Newcombe 95% interval.
- Report the omnibus test for three or more paired conditions: repeated-measures ANOVA with the Greenhouse–Geisser correction beside paired t-tests and the Friedman test beside Wilcoxon tests.
- Add two-way ANOVA with interaction for independent data with a facet column: Type III sums of squares for unbalanced designs, partial eta squared, and Holm-adjusted comparisons within each facet from the pooled error.
- Recognise a sample-ID column in pasted statistics data without opening the column settings.
- Offer the new methods as recommendation cards in the existing workflow. Choosing Tukey or Dunnett sets the matching comparison range; changing the range keeps the choice by moving to its counterpart.
- Record the interval scope of every result, so simultaneous Tukey/Dunnett intervals and individual intervals are described correctly in the summary and the exported report.

## v1.6.6 — Figure Studio 0.2.7

- Retain the validated canvas after pure object/label translation instead of rebuilding the entire SVG and inspector on pointer-up. Structural/dependent graphics retain canonical rendering.
- Keep final-pointer sampling, original sources, one undo, cancellation, resize and canonical save/reopen geometry. Refresh state-dependent axis-resize metadata on retained canvases.
- Bind the known numeric loopback identity without reverse DNS; retain Windows exclusive-address and HTTP authorization guards.
- Gate macOS arm64/x86_64 assets on visible native windows, unexpected-permission detection and headed Chromium/WebKit workflows. Repeat 5000/10000-object correctness and latency gates.

## v1.6.5 — Figure Studio 0.2.6

- Add searchable bilingual instructions for every exposed command, contextual How to use and collapsible on-canvas task steps.
- Route two-point calibration directly to the measurement tool, and explain direct A/B/C baseline snapping, arrows, TIFF and mixed grouping.
- Protect unfinished previews when navigating from help. Keep guide state out of scientific project and undo history.
- Repeat source, offline and frozen Windows user-path checks; synchronize editor and Skill guidance.

## v1.6.4 — Figure Studio 0.2.5

- Measure source scale traces along horizontal, vertical or diagonal lines using original pixel axes.
- Add single/double arrows and arrowheads on existing lines; preserve consecutive text spaces through SVG export and project reopen.
- Group images, native objects, labels and annotations across panels with shared drag/resize, locking, ungrouping and undo.
- Decode supported classic lossless TIFF offline inside self-contained browser HTML using pinned MIT-licensed UTIF.js in a bounded Worker. Native source bytes and sample digests remain separate from reversible display PNGs. Desktop TIFF stays on the existing Pillow pipeline.
- Clarify TIFF import stages, dark 16-bit display guidance and atomic failure/cancellation. Update Windows, macOS previews and Skill distribution together.

## v1.6.3 — Figure Studio 0.2.4

- Restore Figure Discovery to the correct tool drawer, dismiss the welcome card when entering it, and show data/design controls before optional background fields.
- Keep preview actions out of the initial import step, name import/paste/filter controls for assistive navigation, and retain optional-field expansion through language changes.
- Integrate final-size SVG review, screen colour-vision previews and figure-wide text replacement with reversible previews.
- Rebuild Windows, macOS previews and Skill packages from the release source, with platform-specific acceptance records.


- Add `svg_final_size_qa.py` and run it from `sci_figures.py qa`. It measures text and line size at the placed width through transforms, CSS, nested SVGs and `use`, then reports clipped or overlapping text, baseline notation, mixed fonts, and colours that merge under colour-vision deficiency or grayscale. `--width-mm` now applies to SVG; `--min-text-pt` blocks only when given. The former SVG contrast rule could never fire, and its grayscale rule compared neutral inks and ignored `rgb()` paint; both are replaced.
- Figure Studio Review adds a screen-only colour-vision and grayscale preview, colour-merge, notation and mixed-font findings, one-step notation fixes, and figure-wide find and replace (Ctrl/Cmd + H). Locked, statistical and character-formatted text is never bulk-edited.
- Split the polish Skill into a short workflow and task-specific references; rules are kept. Structure validation now limits Skill size and checks links.
- Fix filled data areas, such as confidence bands and violins, that detached from their curves when Figure Studio aligned axes across panels. Matplotlib fills were resized like marker symbols; exports were affected too. Recheck composed figures that contain such fills.
- Notation fixes use true subscript and superscript runs in the declared font instead of Unicode digits that some Arial builds lack.
- Fix `doctor --json` output corrupted by newer PyMuPDF, whose legacy `fitz` import prints to stdout.
- Keep LF on checkout so bundled source hashes verify on Windows Git with `core.autocrlf=true`.
- Report embedded-raster widths in percent or units instead of failing on them.
- Accept Python 3.13 and 3.14 in `doctor` and the Skill runtime checks (supported range 3.10–3.14); CI adds Python 3.14 on Windows, macOS and Ubuntu.
- Add `demo/composite_showcase/make_figure_1.py`, a reproducible generator for the bioinformatics showcase. It keeps volcano labels and leaders clear of guide lines, points and each other, uses a sequential scale for −log₁₀ *q*, sets 5 × 10⁻⁸ upright and computes counts, correlations and model summaries from synthetic inputs. Panel D uses a fixed illustrative enrichment table.

## v1.6.2 — Figure Studio 0.2.3

- Fix automatic feedback routing for bare Chinese feedback titles and titles without a trailing space.
- Add feedback-title and bilingual statistical-report regression coverage without changing translations.

## v1.6.1 · Figure Studio 0.2.2

Guide first-time users through import, editing, review and export, with optional actions for SVG, PNG, editable PDF and scanned PDF. Annotate selected scanned pages and keep their edits and history across project saves. Keep revising locally with direct scoped Skill tasks, clipboard preview, and quieter update reminders. [Release notes](docs/release-notes-v1.6.1.md)

Match selected panel labels directly from the alignment menu. Copy a scoped Skill task and paste its returned operations into Review for preview. The existing file handoff remains available for larger inspections.

Match existing panel labels to a reference label's font size and canvas baseline through the local Skill handoff. Preview the changes together and keep them with one undo step. Review checks the reference and target revisions before applying the batch.

## v1.6.0 · Figure Studio 0.2.1

Align panel labels on their text baseline during drag. Add contextual colour actions, a local review handoff and editable project JSON delivery. See the [release notes](docs/release-notes-v1.6.0.md) and [acceptance evidence](docs/qa/canvas-snap-and-onboarding/README.md).

## v1.5.0 · Figure Studio 0.2.0 — 2026-11-01

Fix the Chinese installer checkbox edge with DPI-scaled leading space, preserving installation identity, project locations and update safety. The user confirmed intact controls, installation/startup, drawer Back, Microsoft Pinyin candidate Enter/Escape, border preview/cancel/one-step history, and real-data axis changes/save/reopen. All 2695 installed files matched the tested package; the saved Iris project retained 150 observations and 12 original SVGs. The user then authorized publication. New native 5000-object timing, installed WB/PowerPoint end-to-end tests and genuine official 0.1.26 → 0.2.0 update/recovery remain unexecuted. See the [honest scope](docs/qa/windows-next-stable/installed-collaborative-20261101.md).

Clarify drawer navigation: tool pages now show one visible top-right Back button with a chevron; it returns to the current category, focuses the originating tool and retains draft fields. Only category lists offer Hide panel. The edge Tools toggle continues to hide/restore the current page, and hiding from the root returns keyboard focus to that toggle. Remove the separate faint back-text row. Source-browser navigation and unchanged history/data checks are recorded in the [targeted report](docs/qa/windows-next-stable/drawer-return-20261031.md).

Implement the approved UI audit fixes: retain inset controls in their canonical drawer, prevent intermediate-width English header overflow, collapse secondary shortcuts into an ordinary-click More menu, preserve manual-view anchors across drawer changes, and add reversible Focus canvas. Simplify property context and command results, clarify spacing labels, and align WB bilingual paired fields using the existing design tokens. Scientific controllers, original pixels and project history remain shared. Source-browser evidence and the remaining Windows acceptance gates are recorded in the [scoped UI report](docs/qa/windows-next-stable/uiux-core-20261031.md).

Add the WB workflow under Image processing: source-preserving multi-image/native-TIFF import, crop/ruler refinement, optional unconfirmed local detection, source-wide display adjustments, source-lane maps with mandatory non-contiguous splice boundaries, protein/condition/bracket composition, retained drafts, contextual undo/redo, project re-entry and editable canvas groups. Add full-source/mapping ZIP and a separately scoped editable WB parameter-draft PPTX. Native Windows/PowerPoint acceptance, independently annotated detector accuracy and 16-bit WB derivative export are not certified. See the [guide](docs/figure-studio-western-blot.zh-CN.md) and [dated engineering results](docs/qa/windows-next-stable/wb-workflow-20261031.md).

Earlier text-content stage: Fix the empty text-content disclosure by placing the existing unified text editor, character tools and legacy fallback in one canonical group. Reveal that group when expanded, retain the no-selection prompt and lock protection, and add a real browser edit/Undo/Redo/language/theme regression. At that earlier stage, the WB workflow reference was scoped requirements only; the WB implementation added afterward is described above.

Refine existing Carbon/Pearl tokens, task selection, tool directory and folded font groups with restrained opaque surfaces. Retain scientific artwork and the six canonical categories. Fix document-level Escape leaving a stale live-preview hint after restoring a draft; preserve IME guards and history. Eight source-browser suites, exact Iris SVG/PNG exports and all eight 5000-object timing batches are recorded in the [2026-10-31 review](docs/qa/windows-next-stable/surface-refinement-20261031.md). Timing varies substantially and does not certify regression-free performance. See the current installed acceptance supplement for remaining unexecuted checks.

Keep the mouse/keyboard desktop drawers and touch workspace mutually exclusive at the 750/751 CSS-pixel boundary. Wrap global command groups in narrow desktop windows and keep font-search targets clear of the sticky heading. Preserve original controls, scientific content, project history and export logic. Browser-emulated viewport/DPR checks do not certify Windows display scaling or installation. The Chinese installer text attempt below still failed user review; see the [remaining acceptance work](docs/qa/windows-next-stable/remaining-20261031.md).

Improve the Windows installer text layout after a user-reported Chinese clipping issue: use a CJK UI font, concise shortcut-page text, wrapped descriptions and a task-list offset based on actual label height. Keep DPI aspect scaling and a modest wider wizard without shrinking text. Installer identity, data paths, task choice and update restart ownership remain unchanged. Native readability at the user's display settings remains a separate manual check; this attempt was superseded by the checkbox-glyph fix below.

Prepared on 2026-10-28. Windows candidate identities, installer and update metadata are unified without changing the installation identity or project schema. See the [release preparation and exact scope](docs/release-notes-v1.5.0.md). The final installed editing results and remaining performance/update scope are recorded in the 2026-11-01 supplement. Historical v1.4.26 assets and preview downloads retain their original versions.

Fix the Windows Ctrl + Y shortcut missing from confirmed canvas edits. Keep Ctrl/Cmd + Shift + Z, toolbar Redo, input/IME and modal guards, one-step history and source data preservation. All three history key paths now share one command map.

Replace the desktop property wall with six task categories and collapsible project/layer/tool drawers. Keep one canonical home per function, with alias-aware local search that focuses the requested field. Preserve current tool context across canvas selections, draft collapse/reopen, live cancellation and original control identities. Scientific pixel correction, object paint, physical calibration, analysis and annotation stay distinct.

Refine the unreleased hierarchy after independent screenshot review: merge the two permanent canvas rows into a reserved-height contextual toolbar, move low-frequency commands to their existing canonical tools, and show basic typography before batch, paragraph and character settings. Preserve explicit disclosure choices across selection kinds, direct search reveal, script shortcuts, real hit targets and scientific editing state. Browser evidence alone does not certify the installed interface.

Add reviewed, opt-in GitHub feedback drafts and public download accounting without usage telemetry. Subtract the historical baseline and documented QA events; unknown lifetime net downloads remain unknown. Feedback remains a draft until confirmed on GitHub. See the [workflow and privacy/accounting scope](docs/figure-studio-workspace-and-feedback.md).

**Historical publication hold, 2026-10-30 (superseded by explicit approval on 2026-11-01):** finish local candidate testing and documentation, then wait for the user's review and renewed approval. Do not merge, tag or publish this candidate. Historical installed wn9 feedback does not validate this revised interface.

Make figure review and submission profiles directly searchable in Chinese and English, retaining an already-open profile draft. Add WB/electrophoresis and microscopy/fluorescence search terms for existing image tools without claiming new lane detection or native batch processing.

Add versioned local submission profiles for researcher-declared dimensions and preflight thresholds, with live canvas previews, one-step Keep/Undo, bounded profile import/export, project persistence and measured final-size review. Reports disclose manual setting mismatches and excess height without cropping or claiming journal certification. Fix continuous quality-preview rendering that could repaint the preceding draft; Keep now draws only the final committed state. See the [workflow](docs/figure-studio-submission-profiles.md).

Add local final-size figure review, issue location, cancellable text-size previews, existing-layout proposals, confirmed-result figure planning and revision-checked local project operations. Raw sources, data drafts, checkpoints and unrelated manual edits are retained. Existing same-data candidate changes require scientific review; unsupported redraws continue through the established workbench. Large vector projects generate actual palette thumbnails in visible, cancellable batches. See the [Chinese workflow](docs/figure-review.zh-CN.md), [English workflow](docs/figure-review.en.md) and [dated acceptance scope](docs/windows-next-stable-audit.md).

The earlier source-only status is superseded by the 2026-11-01 installed acceptance supplement. It does not certify unexecuted upgrade and native timing checks. No additional platform port is introduced, and the v1.4.26 release assets remain unchanged.

Add bounded native TIFF import through the protected local engine: unsigned scalar 8/16-bit and RGB8, verified single-file OME page mapping, real-canvas window/gamma/LUT preview, explicit resampling, cancellation, one-step Keep/Undo, original-byte download and project integrity checks. Retain native originals once per project and refuse unsupported formats explicitly. Local binary sessions avoid repeated raw-image JSON uploads. Large-project JSON save/parse uses local Workers with call-time snapshots, preserving later unsaved edits. See the [native TIFF workflow and limits](docs/figure-studio-native-tiff.md); real-image engineering checks do not substitute for independent image-detection accuracy or installed Windows acceptance.

Reduce measured main-thread raster-metadata work during large-image Keep without changing header, orientation, animation or pixel-bound checks. Retain all real-image ABBA procedure batches, including unchanged long-task counts and slower total operations; see the acceptance audit. Package verification requires the new TIFF backend, and Windows CI stops at the first failed Python command.

Retain a verified native-TIFF source reference through display crop/perspective operations, repeated correction and project reopening. Corrected displays keep original-file download access, do not claim native intensity pixels or inherited calibration, and reject broken source references. Add real local-engine browser checks to CI. The fourth 5000-object ABBA round retains every earlier batch and the remaining drag long tasks.

Reopen a retained TIFF plane with its display settings prefilled to create a separate, editable display. Preserve existing images and manual edits, share the original bytes, and keep preview/cancel/one-step undo. Bundle the TIFF guide for offline use. An internal frozen executable passes the actual OME/LZW decoding self-test and complete portable/source comparison; these checks do not constitute native installed editing or official update acceptance.

Reduce SVG reference-isolation overhead by reading attribute names and values before obtaining mutable reference nodes. Preserve the full ID, metadata, href, filter and clip checks. A separate four-batch comparison improves 5000-object drag confirmation while retaining its remaining long tasks; rejected experiments and colour/selection results remain in the audit. Actual public-fixture SVG/PNG exports are byte- and pixel-identical across the change.

Preserve native samples in both byte orders of 16-bit single-channel TIFF before an explicit display-window transform. Windows build preflight checks a working Tcl interpreter and isolates inherited Python packages; nested CLI QA uses UTF-8 for Chinese paths. Large-SVG selection avoids layer-list scroll reads after artwork writes; imported-content notes reuse source counts and invalidate when actual sources change. Performance acceptance retains all batches, including remaining regressions.

## v1.4.26 · Figure Studio 0.1.26

2026-10-19 dated supplement: final-r2 Setup installation, frozen self-test, three focused checks, normal reinstall/uninstall and final query passed against its own bytes. Genuine official 25 → 26 single download/install and exact automatic restoration passed; the isolated acceptance-test copy was subsequently closed and normally uninstalled with direct user approval. Its actual exit code was 0, all four registration views are absent, and external test data and evidence were retained; see the [cleanup receipt](docs/qa/photo-correction/windows-0.1.26/cleanup-20261019.json). See the [dated evidence](docs/qa/photo-correction/windows-0.1.26/README.md). Keep all original performance batches and retained failures; add dated evidence without replacing the initial eight assets or tag.

Prepared on 2026-10-19. Add reversible local photo correction and global display controls while retaining the original image, editable canvas preview and one-step undo. See the [photo workflow](docs/figure-studio-photo-correction.md), [release scope](docs/release-notes-v1.4.26.md) and [complete acceptance record](docs/figure-studio-photo-correction-validation.md).

- Add local edge-based outline suggestions, editable four-corner crop/perspective previews, output aspect/size controls and retained original/corrected versions. Full output uses the original raster and records geometry, interpolation and encoded-byte hashes.
- Add a two-point ruler reference for whole-image straightening: drag a horizontal/vertical reference, preview the measured rotation and refine it. Crop within the original range; retain the line/angle audit and distinguish later four-corner edits.
- Add a one-click conservative photo/brightfield display suggestion to the existing colour panel; retain editable global controls, source pixels, clipping review and one-step Apply/Cancel. Fluorescence keeps its existing common-display rules.
- Reuse canonical canvas composition, preview transactions, project history and SVG/PNG/TIFF export. Keep private image evidence local and distinguish browser checks from installed Windows and independently labelled detection evaluation.
- Reuse bounded, content- and policy-validated SVG templates, avoid repainting an unchanged photo candidate, and map original ROI pixels in cancellable numerical chunks, retaining the strip-reading compatibility path only when worker capabilities are absent. Prefer a well-supported inner boundary over a comparable enclosing frame while retaining alternatives for review.
- Move detection-thumbnail and original-ROI decoding/readback into cancellable local workers where supported. Keep the original unit-scale ROI, interpolation and encoded-byte verification independent of the detection thumbnail; preserve a capability fallback for older browsers.

## v1.4.25 · Figure Studio 0.1.25 — published

Published on 2026-10-18. Revised candidate scientific/editing and Windows checks passed. The genuine official 0.1.24 → 0.1.25 download/install, complete-project/settings restoration and read-only verification passed; the actual same-profile 5000-element pair was accepted. Selection/colour second-rAF P95 was 116.1/91.7 ms before and 89.3/77.6 ms after, with all 46 operations per version retained. After the genuine upgrade, default-profile 0.1.25 focused checks passed: F2/one-step undo/save-reopen, theme SVG/RGBA, the complete scientific payload, companion pointer responses and reduced motion. Normal uninstall and external-profile preservation passed. See the [0.1.25 scope](docs/release-notes-v1.4.25.md), [official upgrade](docs/qa/jade-hearts/windows-0.1.25/official-update/README.md), [matched samples](docs/qa/jade-hearts/windows-0.1.25/matched-performance/README.md) and [final acceptance](docs/qa/jade-hearts/windows-0.1.25/postrelease-acceptance.json).

- Reuse the existing canonical SVG snapshot for four reviewed read-only inspector consumers while retaining cloned edit consumers and all existing cache invalidation rules.
- Mount heart resources only when needed; preserve the simple cat/dog, jade hearts, genuine received/total byte semantics, reduced motion and update safety gates.
- Align current/latest version labels and values in shared grid rows; replace the absolutely positioned text arrow with a decorative jade vector arrow. The revised candidate passed 24 controlled language/theme/viewport/DPR layout cases and fresh installed checks.
- Keep the rejected 0.1.24 performance samples and published assets intact; controlled CPU/CDDC and the separately retained candidate captures remain distinct from the actual official pair. Initial 0.1.25 assets and tag stay immutable; the Source ZIP Git modes were corrected and verified before publication. This documentation/evidence update leaves application source and native bytes unchanged.
- Freeze this round at 0.1.25; batch and validate later requested changes before a maintenance release.

## v1.4.24 · Figure Studio 0.1.24 — published; performance gate pending

Published on 2026-10-18. Initial Windows/scientific/editing checks and the genuine official 0.1.23 → 0.1.24 upgrade/restoration/normal cleanup passed; matched 5000-element performance was rejected. Final acceptance and three postrelease supplements remain suspended. See the [actual 0.1.24 status and native-pair/ABBA scope](docs/release-notes-v1.4.24.md).

- Keep the original simple cat and dog and add transparent outline hearts with jade water driven by actual received/total download bytes.
- Retain animation preferences, reduced motion, separate verification/install states and saved-project confirmation. Unknown totals never acquire a timer-generated percentage.
- Preserve the original tag and eight initial assets. The initial evidence stays an initial snapshot; it is not rewritten as final acceptance or future 0.1.24-rendered upgrade evidence.

## v1.4.23 · Figure Studio 0.1.23

Actual build, source and installation checks are recorded in the [release verification scope](docs/release-notes-v1.4.23.md).

- Restore the original small ink cat and add a matching monochrome dog, with compact byte-linked movement, staggered hops and subtle hover/press feedback. See the [scene design and source/browser verification scope](docs/update-scene-design.md).
- Retain the existing real updater states, verification and saved-project installation gate, animation preference and reduced-motion handling.
- Explain the one-time Windows Setup installation and later in-editor download, verification and confirmed installation. Offer portable or unregistered Windows copies an explicit official Setup link, including at the same version, while retaining native capability checks.

## v1.4.22 · Figure Studio 0.1.22

- Post-release verification (2026-10-18): the original official stable 0.1.20 → 0.1.22 download/install, same-context automatic project restoration and normal cleanup passed. [Dated scope and retained original media](https://github.com/zhoy0409-debug/polish-sci-figures/blob/main/docs/qa/live-preview/postrelease-20261018/README.md) distinguish the one-state/empty-container input, old-helper installer exit evidence and unobserved short UI stages. The separate official preview 0.1.21 → 0.1.22 update also passed with three history states, one checkpoint and one valid original-table draft, followed by normal cleanup; original release assets are unchanged.

- Add reversible real-canvas drafts, explicit commit/cancel and shared async invalidation. Dock object borders, image display and linked-detail tools beside the canvas; retain their existing geometry, filters, calibration and matching engines.
- Separate native/imported axis preview from durable application. Reuse canonical asset migration and rendering in isolated shadow resources; preserve source observations and reject unsupported scientific settings.
- Reuse existing text/ROI previews; improve unfinished-input handling. Add live inspector fields, panel-label colour access and publication-size drafts. Keep one semantic undo step and committed-only save/export boundaries.
- Extend real-canvas drafts to scale bars, statistical font size, heatmap values, supported bar geometry, grid dimensions/spans and numeric gaps. Preserve the caret and prevent delayed native change events from committing twice.
- Capture a slider's starting controls before native value/focus events, so Escape restores the actual pre-drag value as well as the committed canvas.
- Ignore the rest of a cancelled native slider drag, including input/change events after Escape and release outside the field; allow the next drag or keyboard adjustment normally.
- Fix smart-selection application in occupied projects by reusing verified import-cell allocation. Preserve existing artwork, replace only an untouched blank canvas, and roll back a failed installation without adding history.
- Compare rendered data candidates and supported literature chart alternatives on the actual composite canvas through temporary resource sessions; keep recommendation, real rendering and literature evidence rules separate.
- Let non-text controls in the dock pass editing shortcuts to the canvas. Clear the previous table, profile and candidates when a replacement file cannot be read; reopening or changing language cannot silently restore an earlier data source.
- Reserve the real canvas for a data-candidate preview in a blank project. Hide the welcome view temporarily and restore it on cancel without changing the project or the user's dismissal preference.
- Reuse exact validated statistics during repeated axis-only renders with a bounded process-local cache keyed by all measurements, design, method and non-axis recipe fields. Explicit analysis remains a fresh calculation.
- Correct image scale bars to use the actual full-source display width rather than letterboxed image-element bounds. Share preview/export geometry, keep calibration across slicing, and reject unverified or overflowing bars without changing their physical label.
- Leave unknown image calibration blank and restore each image's own scale controls. Switching targets does not create a calibration or an undo entry.
- Narrow small-selection lookups before visibility/lock checks; retain full enumeration for whole-panel and same-colour actions. Use reversible paint patches for eligible plain colours and canonical fallback for semantic charts.
- Preserve all eight real palette previews while avoiding unnecessary ID rewriting and layout work during sidebar switches.
- Reuse the existing canvas for ordinary tab switches when no draft or gesture is active; preserve canonical fallback for temporary previews and cancel stale palette hovers. Avoid reading the inspector twice for one unchanged selection click.
- Retain the real draft rendering during confirmation and avoid eligible duplicate work while keeping canonical final validation. Preserve all eight complete palette previews and protect input-method composition from accidental commit or cancellation.
- Preserve the last valid numeric axis limit after rejected input-method text, trailing input/change events and a second cancelled candidate. Reject cross-field application until corrected; deliberate clearing still requests Automatic, and reset/cancel/context changes clear the input session. Keep aspect-lock geometry and scientific rendering unchanged.
- Avoid redundant alignment-guide toolbar refreshes for ordinary object selection and repeated assignments of unchanged HEX and swatch state; retain real guide selection, locks and one-edit undo behaviour.
- Keep the touch canvas interactive beside or above Adjustments. Reveal borders directly and reserve usable preview space on narrow screens with compact action rows and scrollable workflow navigation.
- Add bounded local update-event audit with no project, path or credential fields; audit failures do not alter verification, backup or rollback decisions.
- Strengthen real updater acceptance: original tables/SVG/state, committed autosave, actual downloaded package hashes, complete backup hashes, helper result and automatic restoration.
- Use a separate v2 performance protocol with real tab directions and validated drag/Undo/Redo; preserve earlier measurements and their limitations.
- Provide reviewed original-recording excerpts and a privacy-filtered timing trace with exact event order/timestamps; keep measured results and unperformed checks separate. See [actual demonstrations](docs/live-preview-demonstration.md).
- Keep source and installed-package acceptance separate in the [validation record](docs/live-preview-validation.md), with original scientific data, versioned performance samples and retained failures. The [Windows IME record](docs/windows-native-ime-acceptance.md) documents manual candidate selection, F2/blur, Undo/Redo, save/reopen and real exports.
- Suite v1.4.22 / Windows Studio 0.1.22 downloads: the [version-specific official release page](https://github.com/zhoy0409-debug/polish-sci-figures/releases/tag/v1.4.22); package-specific evidence is recorded in [the acceptance report](docs/stable-performance-validation.md).
- 0.1.22 的边框、坐标轴、图片显示与关联工具支持停留画布调整，复用稳定预览；科学计算保留真实异步结果。确认时保留真实草稿渲染，最终校验不变，并保留完整八卡色板、保护输入法组合态。操作与验收范围见[使用说明](docs/live-preview-editing.zh-CN.md)、[实时预览报告](docs/live-preview-validation.md)和[Windows 输入法记录](docs/windows-native-ime-acceptance.md)。

## v1.4.21 · Figure Studio 0.1.21 · Carbon Atelier and update companions

- Add default Carbon Atelier and light Pearl Pro themes, independent canvas-surround preferences and browser-local appearance persistence without changing scientific artwork or project history.
- Migrate existing UI declarations to semantic tokens; unify readable controls, selection markers, hover/pressed/focus and reduced-motion behaviour. Keep scientific SVG paint, palettes and image-processing parameters intact.
- Identify the current selection in the inspector, retain advanced groups and command search, and prevent inspector tab names from being clipped.
- Replace the old single companion with original offline SVG cat-and-dog artwork, tied to actual updater stages and received bytes. Preserve verification, save confirmation, backups and Windows installer handoff; add an animation-off preference.
- Record bounded Chrome/component checks, actual candidate CLI upgrade and portable checks, a 22-image installed-build matrix and real Windows 100%/125%/150% display scaling. Preserve the narrow-header finding and 48-case source fix; identify candidate artifacts by their hashes and use the independent build reports for the last repackaged files.
- Record a formal performance comparison without video: ordinary-project metrics and sidebar handling improve, while 5,000-element selection/colour tail latency still regresses. Do not infer whole-page AA, broad platform acceptance or a sustained frame rate.
- 新增 Carbon 深色／Pearl 浅色主题、独立画布周边与当前选中检查器；原组件迁移到统一令牌，科研作品与界面外观分开。原创离线猫狗按真实更新进度协作，支持关闭动效，保留原校验、备份及确认安装流程。Windows 候选升级、便携、22 图矩阵及实际三档系统缩放分别留证，窄标题栏源码修复通过 48 项复核；最后重打包文件以独立成品报告为准。无录屏正式对照保留 5000 图元选择／改色尾部回退。

[Release notes / 本版更新](docs/release-notes-v1.4.21.md) · [Appearance guide / 外观指南](docs/figure-studio-appearance.md)

## v1.4.20 · Figure Studio 0.1.20 · Image workflows and professional axes

- Add five workflow entries, bilingual local command search and contextual image actions without replacing the existing editor.
- Add separate decorative object-border records, final print pt, batch style, locks, hidden-source handling, source validation and reversible project/export support.
- Make local duplicate preflight, built-in example, progress and preserved reviews easier to find; add bounded expiring feature/pair reuse without lowering thresholds.
- Add original/adjusted histograms, detail zoom and clipping checks; require shared-source confirmation for separate-file localization and support original-pixel manual ROI refinement before Apply.
- Re-render native axes from actual data for range, ticks, print dimensions and appearance; retain safe recognized-axis editing for imported vectors.
- Add public real-source regression, private local engineering checks, same-device cold/warm benchmarks, actual browser operation and build-specific Windows acceptance. Independent human-labelled blind validation remains pending; heavy crops and Western blot strips retain documented misses.
- 新增五组工作入口、功能搜索及图片上下文操作；完善独立边框、本地查重、颜色对比、定位精修及专业坐标轴，保留智能选图与现有编辑能力。真实来源工程结果、漏检、性能与成品验收分别记录，不以构造测试冒充独立盲测。

[Release notes / 本版更新](docs/release-notes-v1.4.20.md)

## v1.4.19 · Figure Studio 0.1.19 · Scientific Figure Discovery & Recommendation

- Add a versioned local Chart Knowledge Registry and one deterministic profile/recommendation engine shared by Figure Studio, `sci_figures.py discover` and the make-data Skill.
- Add bilingual smart selection, field mapping/design confirmations, real-data previews, reversible editor application, local XLSX import and a limited descriptive standalone fallback.
- Require explicit unit/design/data-level/outcome/replicate declarations; reject pseudoreplication, fabricated summary distributions, incomplete pairs and unsupported result inputs. Preserve observed/declared/inferred/unknown provenance and reviewable recommendation traces.
- Extend optional Europe PMC lookup with separate public topic/method/sample keywords, evidence/exploration modes, caption excerpts, evidence levels, check dates and stable-ID deduplication. No automatic network requests, raw-data upload or paper-image embedding.
- Add scientific fixtures, shared-engine parity, real-renderer, privacy, XLSX, CLI and real-browser history/project/offline tests. See `docs/figure-discovery-validation.md` for results and unverified platforms. Windows installer and portable packages ship this feature; OpenAlex and broad semantic AI services remain disabled.
- Add bilingual desktop onboarding for data-first discovery. Windows installation and packaged runtime acceptance are recorded in the release validation attachments.

[Release notes / 本版更新](docs/release-notes-v1.4.19.md)

## v1.4.18 · Figure Studio 0.1.18

- Paste editable selections into the current panel or another cell as separate insertion records, preserving original artwork, paper bounds, grid tracks and transformed PDF text scale.
- Guard asynchronous clipboard ownership, retain internal copying when system permission is denied, and copy selected text to the system clipboard when allowed.
- Add independent format-painter fields and explicit Arial / Times New Roman alternatives while retaining original font-family stacks; unsupported paint no longer blocks other chosen typography.
- Commit quick text-size and colour previews on blur, avoid duplicate or stale commits, and reduce keyboard-nudge measurements of unrelated objects.
- Keep inserted-text font sizes consistent between the sidebar and fitted native plots. Align or distribute groups by their outer bounds, preserve their internal layout and protect a locked group as a whole; ungroup before aligning its internal objects independently.
- 保留原图、母版与格子尺寸，修复可编辑文字复制粘贴及 PDF 文字尺度；格式刷增加独立选项和字体来源，颜色不兼容不再阻断其他格式。快速输入离开焦点即可提交，异步剪贴板与过期预览核对所有权，方向键微调减少无关测量。
- 插入文字的侧栏字号与适配后的画布字号保持一致；组合按整体外框对齐和分布，保持内部相对位置，锁定时保护整组。单个组合不自动对齐内部元素，需先取消组合再单独调整。

[Release notes / 本版更新](docs/release-notes-v1.4.18.md)

## v1.4.17 · Figure Studio 0.1.17

- Reduce repeated SVG scans and layer-list rebuilds during large-file editing; coalesce autosaves while preserving undo history and project ownership.
- Apply font replacement to positioned PDF text and use portable fallbacks for unavailable imported font names, preserving scientific character formatting.
- Trim master-paper edges independently, fit the frame to artwork and restore the full paper while preserving content geometry and locked bounds.
- Keep update stages responsive and retain the complete 0.1.16 editing workflow.
- 减少大文件编辑时的重复扫描和图层刷新，合并快速操作的自动保存；修复导入 PDF 文字的字体替换与回退，母版四边可独立收紧、贴合内容或恢复完整纸张，保留科学字符格式、锁定边界和原有功能，更新进度持续响应。

[Release notes / 本版更新](docs/release-notes-v1.4.17.md)

## v1.4.16 · Figure Studio 0.1.16

- Add marquee batch unlock, unlock-all, top/left resize handles and font-preserving aspect restoration.
- Add searchable layer controls and dedicated object-alignment and paragraph panels.
- 新增框选批量解锁、全部解锁、顶部拖动、保留字体字号的比例还原，以及图层、对齐和段落面板。

[Release notes / 本版更新](docs/release-notes-v1.4.16.md)

## v1.4.15 · Figure Studio 0.1.15

- Preserve selections and current geometry between alignment, keyboard nudging and later move/resize commands, including manual grid transforms, saved projects and Undo/Redo.
- Add compact alignment/text-alignment icons and equal horizontal/vertical spacing for at least three editable items, with localized tooltips and accessible labels.
- Accept direct project JSON, PDF, SVG and image drops throughout the editor; highlight destination cells, preserve occupied panels, confirm whole-workspace project replacement and protect active imports from stale reads.
- Show update stages with an animated companion and reduced-motion support; retain neutral installation status after confirmed installer handoff, with separate handling for earlier connection problems.
- Retain the existing local plotting, statistics, image, text, lock, export and companion-skill workflows. Package and native-platform evidence remains specific to each release; current iPad and portrait-tablet limitations are not marked resolved by source tests.
- 衔接对齐、方向键微调及后续移动／缩放，保留选择和调整后的位置；新增对齐图标与至少三个对象的等距分布。文件可直接拖入并高亮目标格，已有小图保留，工程经确认后整体打开；更新进度更清楚，安装接手后的正常服务关闭不再误报失败。保留原有本机工作流，各平台成品与未解决限制按发行记录验收。

[Release notes / 本版更新](docs/release-notes-v1.4.15.md)

## v1.4.14 · Figure Studio 0.1.14

- Add line spacing and final-output letter spacing, including transformed PDF text; preview selected text on animation frames and apply once on blur or confirmation.
- Add a text format painter and a separate graphics eyedropper. Preserve target text, positions and partial scientific character formatting.
- Delete selected panels with Delete, align multiple panels together, and remove wholly empty grid tracks without deleting occupied rows or columns.
- Include panel labels in shared artwork selection, movement, alignment, resizing and reversible deletion.
- Preserve locked panels, elements and labels in canvas coordinates through later grid and appearance changes; keep editable vector snapshots and reject clipping locked content.
- Add production-adapter and DOM regressions for saved projects, Undo/Redo, transformed typography, mixed selections and locked layout. Package validation is recorded separately for each new build.
- 新增文字行距、最终成图 pt 字间距、文本格式刷与独立图形吸色笔；支持小图多选对齐、Delete 删除和整条空白行列清理。图号可与图内元素共同选择、移动、缩放及删除；锁定内容在后续排版中保留画布位置和外观。间距预览只更新选中文字，完成后记录一次撤销；新版安装包的验收范围单独随发行记录。

[Release notes / 本版更新](docs/release-notes-v1.4.14.md)

## v1.4.13 · Figure Studio 0.1.13

- Retire legacy statistical appendices when restoring figures, variants and editing state; keep comparison results in the analysis workflow.
- Keep error-bar stems and caps anchored while styling, previewing and resizing; reduce repeated geometry work during large-selection resize gestures.
- Add outer master-frame handles for the whole figure, with proportional panel scaling, exact row/column controls and one Undo entry per drag.
- Add Ctrl/Command-click cycling through overlapping objects and Shift-constrained movement, adapted from source-verified VectorCraft interaction rules.
- Add a larger same-position original/adjusted image wipe preview, following PhotoCraft non-destructive preview principles. Preserve original pixels and one Apply/Undo operation.
- Validate actual browser gestures, saved projects, SVG/TIFF exports and Windows overwrite upgrades; record frozen native-package and emulator evidence with the release. Performance claims are limited to the measured fixtures.
- 停用旧工程和图形版本中的长统计附录，比较结果保留在分析流程；误差棒主线与端帽保持联动，减少大量多选缩放的重复计算。新增整张母版外框拖动柄，小图保持原比例，手势结束记录一次撤销；真实浏览器、保存重开、SVG/TIF 导出及 Windows 覆盖升级已验收，跨平台包审计及模拟器范围随发行记录。

[Release notes / 本版更新](docs/release-notes-v1.4.13.md)

## v1.4.12 · Figure Studio 0.1.12

- Reduce repeated geometry and sidebar work during multi-selection and dragging.
- Extend recognized numeric axes with matching ticks and labels while retaining the original data positions; add component-level style controls for the current panel or whole figure.
- Place supported statistical comparisons beside the data without a long results appendix, and adjust grid row heights and column widths by dragging their boundaries.
- Preserve the template, local analysis, image, import, editable export and companion AI-skill workflows. New package validation is recorded separately at release.
- 减少多选和拖动中的重复计算；数值轴延伸时联动补刻度，侧栏集中调整组件样式；支持的统计标注留在数据旁，行高列宽可直接拖动。保留原有模板、本地分析、图像、导入导出及配套技能能力，新版成品验收在发布时单独记录。

[Release notes / 本版更新](docs/release-notes-v1.4.12.md)

## v1.4.11 · Figure Studio 0.1.11

- Keep figure import available throughout editing; process multiple figure files in sequence, prompt for each PDF page, and route CSV/TSV drops to the data workflow while preserving the existing project.
- Enter direct editing after import, finish inline text edits by clicking outside, and explain unavailable text-format controls.
- Show Group/Ungroup and Lock/Unlock from the actual selection, preserving imported SVG transforms and clipping.
- Copy or cut selected elements within an imported editable figure and paste them into an empty cell as an independent editable panel, with Undo. This internal clipboard transfers artwork, not source data tables or a newly calculated statistical result; it does not automatically split figures.
- Prepare new Windows, Mac and Android packages from the shared editor source; iOS remains simulator-only. Package and platform validation are pending, with actual results to be recorded at release.
- 常驻导入入口，按队列处理多份图形和 PDF 选页；CSV/TSV 进入数据流程。导入后可直接编辑，点击外部完成改字，组合与锁定控件随选择更新；各平台新版成品仍待本轮验收。
- 可复制或剪切同一份可编辑图内的选中元素，粘贴到空格成为独立小图，支持撤销。内部剪贴板转移画面，不自动拆图，也不把源数据表或统计结果复制为新分析。

[Release notes / 本版更新](docs/release-notes-v1.4.11.md)

## v1.4.10 · Figure Studio 0.1.10 for Windows

- Fix Windows update preparation failing while backing up installed files with long paths. Users affected in 0.1.9 should install 0.1.10 manually once; users on 0.1.8 or earlier also need a manual first upgrade.
- Retain object and panel-content resizing, undoable panel deletion, editable PDF text, and the existing local figure workflows. Mac/Android development previews remain at 0.1.9.
- 修复 Windows 长路径导致更新准备阶段备份失败的问题；受影响的 0.1.9 和 0.1.8 及更早版本用户需手动安装一次 0.1.10。保留缩放、可撤销删除和现有作图功能，Mac/Android 预览保持 0.1.9。

[Release notes / 本版更新](docs/release-notes-v1.4.10.md)

## v1.4.9 · Figure Studio 0.1.9

- Resize individual or mixed selections with edge and corner handles, preserving PDF transforms and editable source assets; one gesture produces one undo step.
- Add direct **Resize panel content** and **Fit to cell** actions, with aspect-ratio choices in the canvas toolbar.
- Delete a panel from its left-hand trash button, retaining recoverable data and source assets; deleting the last panel leaves an editable blank canvas.
- Add guided download, integrity checking and confirmed installation of future updates in the installed Windows edition. Versions 0.1.8 and earlier require a first manual upgrade to 0.1.9; portable Windows and native previews retain their separate installation steps.

[Release notes / 本版更新](docs/release-notes-v1.4.9.md)

## v1.4.8 · Figure Studio 0.1.8

- Read and edit imported PDF/SVG text in physical points, including its own and ancestor transformations and output scaling.
- Keep positioned character spacing and nested text-run sizes consistent across repeated edits, undo and project restoration.
- Drag selected objects directly after marquee selection; blank-space and Shift selection remain available.
- Validate the fixes with synthetic PDF/SVG fixtures and production editor handlers; the user's original PDF has not been provided.

[Hotfix notes](docs/release-notes-v1.4.8.md)

## v1.4.7 · Figure Studio 0.1.7

- Add editable image insets from the original raster image, with ROI selection, magnification, borders, connectors and calibrated scale bars using common 1 / 2 / 5 values.
- Keep inset edits in undo, projects and SVG / TIFF exports.
- Add reversible brightfield reference matching and visible manual brightness, contrast, temperature and tint controls; fluorescence uses shared linear display adjustments, retaining source pixels.
- Link two or three overview/detail images with reviewed matching regions, editable frames and connectors, movement tracking, hide/undo, project persistence and SVG / TIFF export.
- Add unobtrusive update reminders, manual checks, offline status and official platform downloads; users of 0.1.6 need a first manual upgrade.

[Prepared release notes](docs/release-notes-v1.4.7.md)

## v1.4.6 · Figure Studio 0.1.6

- Add quick solid/hollow/custom point styles, independent fill/outline colours, group/black/grey/custom error-bar colours, and separate hide/restore switches that preserve data and appearance settings.
- Place editable grouped and supported faceted comparisons above their matching data, retaining earlier edits and adapting to spacing, fonts and panel sizes.
- Keep statistical styles and condition tables together in Annotations, with one context-menu entry point.
- Add optional Europe PMC examples with caption verification and compatible previews using the current data; research data remain local.
- Preserve newer data, size and analysis choices during asynchronous chart switches.
- Refresh Windows packages and provide separate Mac/Android development previews; iOS remains simulator-only.

[Release details](docs/release-v1.4.6.md) · [Device downloads](docs/local-device-trial.md)

## v1.4.5 · Figure Studio 0.1.5

- Review an active image pair with wheel zoom, drag-to-pan, synchronized views, matching lines and an overlay using the recorded alignment.
- Choose source images before scanning; locate canvas pairs after layout changes and flag replaced or removed sources.
- Save per-pair decisions and notes with the project and include them in reports; cancelled or failed checks preserve the last completed record.
- Retain source images once for later review, omit originals from exported reports, and allow project import/export up to 200 MB per file.

[Release details](docs/release-v1.4.5.md) · [Image review guide](docs/image-duplicate-check.md)

## v1.4.4 · Figure Studio 0.1.4

- Local image duplicate screening checks the current figure, selected images or panels, and local files without dismantling groups.
- Identical pixels and suspected rotated, flipped, resized or cropped overlaps are presented with pair evidence and canvas location actions.
- Download HTML/JSON reports and individual evidence images; the `duplicates` CLI also writes CSV records to a new report folder.
- The scientific-image and figure-polishing skills include source-based image reuse checks alongside their existing preparation and QA workflows.

[Release details](docs/release-v1.4.4.md) · [Image duplicate guide](docs/image-duplicate-check.md)

## v1.4.3 · Figure Studio 0.1.3

- Guided statistics recognize common columns, rank methods by data type and confirmed design, and preview results before application.
- Automatic comparison lines remain editable: adjust individual endpoints, line width and bracket style, then restore automatic placement when needed.
- Import SVG artwork or a selected PDF page. Supported native text and paths remain editable; PDF effects may require local image layers or a whole-page appearance image. This is a conversion limit, not evidence that the source PDF was image-only.
- Text insertion opens in place. Horizontal/vertical lines, endpoint handles, angle snapping, and comparison brackets simplify manual annotation.
- Data-table checks identify invalid cells before updating the chart; drafts and the last valid figure remain available for correction.
- Palette previews offer distinct hue families while preserving the meaning of continuous heatmap scales.
- Live controls resize sample points and adjust error-bar direction, cap length, and line width.

[Release details](docs/release-v1.4.3.en.md) · [Previous release](docs/release-v1.4.2.en.md)

## 中文

### v1.4.8 · Figure Studio 0.1.8

- PDF/SVG 导入文字按实际 pt 读写字号，计入文字及祖先变换和输出缩放。
- 反复编辑时保持逐字符间距和嵌套文字的相对大小，支持撤销与工程恢复。
- 框选后可直接拖动已选对象，保留空白处框选及 Shift 选择操作。
- 使用合成 PDF/SVG 与实际编辑处理代码验证修复；用户原始 PDF 尚未提供。

[热修复说明](docs/release-notes-v1.4.8.md#中文)

### v1.4.7 · Figure Studio 0.1.7

- 新增基于原始位图的可编辑局部放大：框选区域、调整倍率、边框和连接线，并根据真实标定生成 1 / 2 / 5 常用数值比例尺。
- 放大窗编辑纳入撤销、工程保存和 SVG / TIFF 导出。
- 新增可逆的明场参考图颜色匹配，亮度、对比度、色温和色调可直接手调；荧光采用共同的线性显示调整，保留原始像素。
- 两张或三张概览图/细节图可核对匹配区域后建立关联，支持可编辑框线、移动联动、隐藏与撤销、工程保存及 SVG / TIFF 导出。
- 新增轻量更新提醒、手动检查、离线状态和官方对应平台下载；0.1.6 用户需先手动升级一次。

[待发行版本说明](docs/release-notes-v1.4.7.md#中文)

### v1.4.6 · Figure Studio 0.1.6

- 样本点支持快捷切换实心、空心及独立填充/描边色；误差棒支持跟随组色、黑色、灰色及自定义。两个显示开关独立隐藏与恢复，不删除数据或原有样式设置。
- 分组图及受支持的分面比较在对应数据上方显示可编辑标注，保留旧工程修改，并随间距、字号和尺寸更新。
- 统计样式与条件表统一在标注页，右键菜单进入同一位置。
- 新增可选 Europe PMC 文献实例，核对图注后提供兼容图型的当前数据预览，研究数据留在本机。
- 异步切换图型时保留后来更改的数据、尺寸和分析设置。
- 更新 Windows 安装包，Mac/Android 独立提供开发预览；iOS 仍限模拟器。

[本版详情](docs/release-v1.4.6.md#中文) · [各设备下载](docs/local-device-trial.md#中文)

### v1.4.5 · Figure Studio 0.1.5

- 当前图片对支持滚轮缩放、拖动平移、同步视野、匹配连线，以及按已记录坐标对齐的叠加查看。
- 检查前可逐张选择图片；布局改变后仍可定位画布图片对，原图更换或移除时提示重新检查。
- 复核判断和备注随工程保存并写入报告；取消或失败的检查不会覆盖上次完成记录。
- 工程保留一份供后续复核的源图片，导出报告不嵌入原图；单个工程文件导入和导出上限调整为 200 MB。

[本版详情](docs/release-v1.4.5.md#图片查重交互复核) · [复核操作指南](docs/image-duplicate-check.md#中文)

### v1.4.4 · Figure Studio 0.1.4

- 本机图片查重支持当前组图、已选图片或小图以及本地文件，无需拆散编组。
- 展示像素一致及旋转、翻转、缩放或裁剪后的疑似重叠，提供图片对证据和画布定位。
- 下载 HTML / JSON 报告和单张证据图；`duplicates` 命令行还可在新报告目录中生成 CSV 记录。
- 科学图像处理与组图精修技能在原有素材准备和质检流程中加入基于原图的复用检查。

[本版详情](docs/release-v1.4.4.md#图片查重) · [图片查重指南](docs/image-duplicate-check.md#中文)

### v1.4.3 · Figure Studio 0.1.3

- 统计引导识别常见列名，根据数据类型和已确认设计排列方法，计算后先预览再应用。
- 自动生成的比较线仍可编辑：逐根调整左右端点、线宽和括号样式，也可恢复自动位置。
- 导入已有 SVG 或选定 PDF 页面，受支持的原生文字与路径保持可编辑；PDF 特效可能需要局部图片图层或整页外观图像。这是转换限制，不代表原 PDF 仅包含图片。
- 文字插入后就地编辑；水平线、垂直线、端点手柄、角度吸附与比较括号简化手动标注。
- 更新图形前定位数据表中的无效单元格；保留草稿和最后有效图形，便于修正。
- 配色预览提供差异明确的色系，同时保留连续热图色阶的含义。
- 用实时滑块调整样本点大小、误差棒方向、端帽长度和线宽。

[本版详情](docs/release-v1.4.3.md) · [上一版本](docs/release-v1.4.2.md)
