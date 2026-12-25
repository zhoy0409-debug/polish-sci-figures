"""Check the reviewed README images and optionally generate a local zoomable contact sheet.

Run python scripts/check_readme_figures.py --preview-dir .cache/readme-visual-check
and open index.html. Review the actual images before changing baseline values.
"""
import argparse
import hashlib
from html import escape
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit
import xml.etree.ElementTree as ET

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
BASELINE = Path(__file__).with_name('readme_figures_baseline.json')
PAGES = ('README.md', 'README.zh-CN.md', 'README.en.md')
# Include the panel letters, legends, thresholds, leader lines and both axes.
REGIONS = {
    'Figure 1 C': ('demo/composite_showcase/Figure_1_Bioinformatics.png', (1010, 0, 1480, 438)),
    'Figure 3 C': ('demo/composite_showcase/Figure_3_Sequencing.png', (982, 54, 1474, 453)),
    'Figure 3 E': ('demo/composite_showcase/Figure_3_Sequencing.png', (516, 464, 975, 858)),
}


def paths_in(markdown):
    """Read inline, reference-style and HTML image sources. Skip external badges."""
    refs = dict(re.findall(r'^\s*\[([^\]]+)\]:\s*<?([^>\s]+)', markdown, re.M))
    images = re.findall(r'!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^)\s]+))', markdown)
    paths = [angled or plain for angled, plain in images]
    for alt, key in re.findall(r'!\[([^\]]*)\]\[([^\]]*)\]', markdown):
        paths.append(refs[key or alt])
    paths.extend(re.findall(r'''<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']''', markdown, re.I))
    local = set()
    for raw in paths:
        url = urlsplit(raw)
        if url.netloc or url.scheme:
            continue
        file = (ROOT / unquote(url.path).lstrip('/')).resolve()
        local.add(file.relative_to(ROOT).as_posix())
    return sorted(local)


def image_info(path):
    file = ROOT / path
    data = file.read_bytes()
    result = {'sha256': hashlib.sha256(data).hexdigest()}
    if path.lower().endswith('.svg'):
        root = ET.fromstring(data)
        if root.tag != '{http://www.w3.org/2000/svg}svg':
            raise ValueError('Invalid SVG ' + path)
        result.update(width=root.attrib['width'], height=root.attrib['height'], viewBox=root.attrib['viewBox'])
    else:
        with Image.open(file) as im:
            result.update(width=im.width, height=im.height)
            if im.is_animated:
                result['frames'] = im.n_frames
            im.load()
    return result


def region_info(path, bounds):
    with Image.open(ROOT / path) as im:
        left, top, right, bottom = bounds
        if not (0 <= left < right <= im.width and 0 <= top < bottom <= im.height):
            raise ValueError(f'Review region outside {path} {im.size}')
        rgba = im.crop(bounds).convert('RGBA')
        return {'file': path, 'box': list(bounds), 'rgba_sha256': hashlib.sha256(rgba.tobytes()).hexdigest()}


def inspect():
    pages = {name: paths_in((ROOT / name).read_text(encoding='utf-8')) for name in PAGES}
    names = sorted({name for paths in pages.values() for name in paths})
    return {'pages': pages, 'images': {name: image_info(name) for name in names},
            'regions': {key: region_info(*region) for key, region in REGIONS.items()}}


def preview(report, folder):
    """Use the original files in the local browser, with CSS-only magnification."""
    folder.mkdir(exist_ok=True, parents=True)
    parts = ['''<!doctype html><html lang="en"><meta charset="utf-8">
<title>README image review</title><style>
body{background:#eef2f5;color:#102234;margin:24px;font:15px system-ui}
h1{font-size:22px}h2{font-size:16px}section{margin:24px 0;padding:14px;background:white;border-radius:8px}
.crop{position:relative;overflow:hidden}.crop img{position:absolute;max-width:none}
.full img{max-width:100%;height:auto;display:block}a{color:#185f96}small{margin-left:10px}
</style><h1>README image review</h1>
<p>Click a panel to inspect its source. Check for crossed labels, clipped axes, missing leaders and overlaps.</p>''']
    for key, region in report['regions'].items():
        path = region['file']
        url = escape((ROOT / path).as_uri(), quote=True)
        x, y, right, bottom = region['box']
        w, h = (right-x)*2, (bottom-y)*2
        size = report['images'][path]['width']*2
        parts.append(f'<section><h2>{escape(key)} <small>2×</small></h2><a href="{url}">'
                     f'<div class="crop" style="width:{w}px;height:{h}px"><img src="{url}" alt="{escape(key)}" '
                     f'style="width:{size}px;left:{-2*x}px;top:{-2*y}px"></div></a></section>')
    for path, image in report['images'].items():
        url = escape((ROOT / path).as_uri(), quote=True)
        parts.append(f'<section class="full"><h2>{escape(path)} <small>{escape(str(image["width"]))} × '
                     f'{escape(str(image["height"]))}</small></h2><a href="{url}">'
                     f'<img src="{url}" alt="{escape(path)}"></a></section>')
    out = folder / 'index.html'
    out.write_text('\n'.join(parts) + '\n</html>\n', encoding='utf-8')
    print(f'Local preview: {out}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preview-dir', type=Path)
    args = parser.parse_args()
    expected = json.loads(BASELINE.read_text(encoding='utf-8'))
    actual = inspect()
    if args.preview_dir:
        preview(actual, args.preview_dir)
    failed = []
    for group, records in actual.items():
        for name in sorted(set(records) | set(expected[group])):
            if records.get(name) != expected[group].get(name):
                failed.append(f'{group} / {name} changed\n  expected {expected[group].get(name)}\n  current  {records.get(name)}')
    if failed:
        print('\n'.join(failed), file=sys.stderr)
        print('Inspect the preview before revising the baseline. This check never updates it.', file=sys.stderr)
        return 1
    print(f'PASS {len(PAGES)} README files, {len(actual["images"])} local images and {len(REGIONS)} panel regions')
    return 0


if __name__ == '__main__':
    sys.exit(main())
