"""Read-only, local cross-page screening of embedded PDF raster objects."""
from __future__ import annotations

import base64
from contextlib import closing
import ctypes
import hashlib
import io
import json
import math
from pathlib import Path

import studio_duplicates as screening
import studio_pdf as pdf
from duplicate_files import write_report


NOTE = (
    'Cross-page candidates require manual review. A repeated image can be intentional. '
    'The check compares decoded embedded rasters, including any content hidden by cropping or masks. '
    'It does not reconstruct panels from a flattened page or compare vector drawings. '
    'Page positions use points from the top left of the rotated page. Keep the report private. / '
    '只筛查跨页嵌入位图，重复可能有合理原因，须人工核对。报告可能包含被裁剪或遮罩隐藏的图像内容，请妥善保管。'
    '不拆分整页扫描图中的小图，不比较矢量图。位置以旋转后页面左上角为原点，单位为 pt。'
)


def _placement(obj, matrix, raw):
    """Accumulate parent form transforms; ignore explicitly disabled objects."""
    current = obj
    affine = (1, 0, 0, 1, 0, 0)
    while current is not None:
        active = ctypes.c_int(1)
        if raw.FPDFPageObj_GetIsActive(current, active) and not active.value:
            return None
        affine = pdf._mul(current.get_matrix().get(), affine)
        current = current.container
    m = pdf._mul(matrix, affine)
    if not all(math.isfinite(x) for x in m):
        raise ValueError('A PDF image has an invalid placement matrix.')
    points = [pdf._point(m, x, y) for x, y in ((0, 0), (1, 0), (0, 1), (1, 1))]
    x, y = zip(*points)
    shorter = min(math.hypot(m[0], m[1]), math.hypot(m[2], m[3]))
    return (min(x), min(y), max(x), max(y)), shorter


def _data_url(obj):
    # PDFium owns the backing storage. Encode the PIL view before closing it.
    with closing(obj.get_bitmap(render=False)) as bitmap:
        bitmap.warn_on_close = False
        with bitmap.to_pil() as image:
            stream = io.BytesIO()
            image.save(stream, format='PNG')
    if stream.tell() > screening.MAX_IMAGE_BYTES:
        raise ValueError('A decoded PDF image exceeds the 12 MB PNG limit. No partial report was written.')
    return 'data:image/png;base64,' + base64.b64encode(stream.getvalue()).decode('ascii')


def _collect(data, min_pixels, min_points):
    engine, raw = pdf._engine()
    images, locations = [], {}
    total, skipped, outside, encoded = 0, 0, 0, 0
    with pdf._LOCK, pdf._open(data) as document:
        page_count = len(document)
        for index in range(page_count):
            with closing(document[index]) as page:
                info = pdf._page_info(page, index)
                matrix = pdf._page_matrix(page)
                objects = page.get_objects(filter=[raw.FPDF_PAGEOBJ_IMAGE, raw.FPDF_PAGEOBJ_FORM], max_depth=16)
                for ordinal, obj in enumerate(objects, 1):
                    if ordinal > pdf.MAX_OBJECTS:
                        raise ValueError(f'Page {index+1} has too many objects to screen safely.')
                    if obj.type == raw.FPDF_PAGEOBJ_FORM:
                        if obj.level >= 15:
                            raise ValueError(f'Page {index+1} contains deeply nested forms. Screening stopped.')
                        continue
                    total += 1
                    try:
                        placement = _placement(obj, matrix, raw)
                        if placement is None:
                            outside += 1
                            continue
                        (x0, y0, x1, y1), short = placement
                        if x1 <= 0 or y1 <= 0 or x0 >= info['widthPt'] or y0 >= info['heightPt'] or short <= 0:
                            outside += 1
                            continue
                        width, height = obj.get_px_size()
                        if min(width, height) < min_pixels or short < min_points:
                            skipped += 1
                            continue
                        if width*height > screening.MAX_PIXELS or max(width, height) > 30000:
                            raise ValueError(f'Page {index+1} contains an image larger than the 20 MP / 30000 px limit.')
                        if len(images) >= screening.MAX_IMAGES:
                            raise ValueError('More than 60 eligible image placements. No partial report was written.')
                        value = _data_url(obj)
                    except (engine.PdfiumError, OSError) as exc:
                        raise ValueError(f'Could not read raster {total} on page {index+1}. No report written.') from exc
                    encoded += len(value)
                    if encoded > screening.MAX_ENCODED_BYTES:
                        raise ValueError('Encoded images exceed 40 MB. No partial report was written.')
                    key = f'pdf-{total}'
                    label = f'Page {index+1} · #{total} · x {x0:.1f} y {y0:.1f} · {x1-x0:.1f} × {y1-y0:.1f} pt'
                    locations[key] = {'page': index+1, 'imageNumber': total,
                                      'bboxPt': [round(v, 3) for v in (x0, y0, x1, y1)],
                                      'rotation': info['rotation']}
                    images.append({'id': key, 'label': label, 'data': value, 'width': width, 'height': height})
    return images, locations, {'pageCount': page_count, 'rasterCount': total, 'skippedSmall': skipped,
                               'skippedOutsideOrInactive': outside, 'minPixels': min_pixels, 'minPoints': min_points,
                               'coordinateSystem': 'rotated-page-top-left-pt [left, top, right, bottom]'}


def check_pdf(path, min_pixels=64, min_points=12):
    path = Path(path)
    if not isinstance(min_pixels, int) or min_pixels < 1 or not math.isfinite(min_points) or min_points < 0:
        raise ValueError('Use --min-pixels >= 1 and a finite --min-points >= 0.')
    if not path.is_file() or path.suffix.lower() != '.pdf':
        raise ValueError('Choose a local PDF file.')
    if path.stat().st_size > pdf.MAX_PDF_BYTES:
        raise ValueError('Choose a PDF up to 20 MB.')
    data = path.read_bytes()
    engine, _ = pdf._engine()
    try:
        images, locations, info = _collect(data, min_pixels, min_points)
    except engine.PdfiumError as exc:
        raise ValueError('Could not read the whole PDF. No partial report was written.') from exc
    pages = {k: item['page'] for k, item in locations.items()}
    if len(set(pages.values())) < 2:
        result = {'schema': 'image-duplicate-check/1', 'status': 'not_comparable', 'pairCount': 0,
                  'matches': [], 'images': [{k: v for k, v in i.items() if k != 'data'} for i in images]}
    else:
        result = screening.scan_images(images, different_pages=pages)
    for image in result['images']:
        image.update(locations[image['id']])
    result['scope'] = 'cross_page_embedded_rasters'
    result['pdf'] = dict(info, name=path.name, sha256=hashlib.sha256(data).hexdigest())
    result['interpretation'] = NOTE
    result.setdefault('warnings', []).insert(0, NOTE)
    return result


def run_cli(args):
    out = Path(args.out)
    if out.exists():
        raise ValueError(f'Report folder already exists. Choose a new path: {out}')
    result = check_pdf(args.input, args.min_pixels, args.min_points)
    report = write_report(result, out)
    summary = dict(status=result['status'], report=str(report.resolve()), pages=result['pdf']['pageCount'],
                   images=len(result['images']), skippedSmall=result['pdf']['skippedSmall'],
                   pairs=result['pairCount'], matches=len(result['matches']), warnings=result['warnings'])
    if args.json:
        print(json.dumps(summary, ensure_ascii=True, indent=2))
    else:
        print(f'{summary["pages"]} pages, {summary["images"]} images, {summary["pairs"]} cross-page comparisons. '
              f'{summary["matches"]} candidates for manual review. Report: {report.resolve()}')
        if not summary['pairs']:
            print('No comparable page pair. Check the inventory and size filters.')
    return 0
