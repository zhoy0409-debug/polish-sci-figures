"""Bounded local workbook import. No filename, path or network accepted."""
import base64
import binascii
from collections import Counter
import io
import math
import re
import zipfile


def _choices(value):
    if not isinstance(value, dict) or set(value) - {'hidden', 'ids', 'formulas'}:
        raise ValueError('Invalid workbook review choices')
    ids = value.get('ids', {})
    if (not isinstance(ids, dict) or len(ids) > 100
            or any(not isinstance(key, str) or not re.fullmatch(r'[1-9]\d?|100', key)
                   or mode not in ('raw', 'display') for key, mode in ids.items())
            or value.get('hidden', 'include') not in ('include', 'exclude')
            or value.get('formulas', 'cached') != 'cached'):
        raise ValueError('Invalid workbook review choices')
    return value


def _flags(archive, sheet, header):
    """Read row visibility and formula locations only, never the expressions.

    Read-only openpyxl does not expose row_dimensions. Use its selected
    worksheet part rather than guessing a sheet number from the tab position.
    """
    from openpyxl.xml.functions import iterparse
    from openpyxl.utils.cell import column_index_from_string
    hidden, formulas = set(), set()
    row = col = 0
    default_hidden = False
    with archive.open(sheet._worksheet_path) as stream:
        for _, elem in iterparse(stream, events=('end',)):
            tag = elem.tag.rsplit('}', 1)[-1]
            if tag == 'sheetFormatPr':
                default_hidden = elem.get('zeroHeight') in ('1', 'true')
            elif tag == 'row':
                row = int(elem.get('r', row + 1))
                if row >= header:
                    if elem.get('hidden', '1' if default_hidden else '0') in ('1', 'true'):
                        hidden.add(row)
                    col = 0
                    for cell in elem:
                        if not cell.tag.endswith('}c'):
                            continue
                        ref = cell.get('r')
                        col = column_index_from_string(ref.rstrip('0123456789')) if ref else col + 1
                        if any(child.tag.endswith('}f') for child in cell):
                            if row > header + 10000 or col > 100:
                                raise OverflowError
                            formulas.add((row, col))
                elem.clear()
    return hidden, formulas


def _text(value):
    if value is None:
        return ''
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def _record(review, kind, example):
    entry = review.setdefault(kind, {'count': 0, 'examples': []})
    entry['count'] += 1
    if len(entry['examples']) < 6:
        entry['examples'].append(example)


def _worksheet(sheet, header, archive, choices):
    from openpyxl.utils.cell import get_column_letter
    hidden, formulas = _flags(archive, sheet, header)
    # Stream cached values, ignoring unreliable worksheet dimension hints.
    sheet.reset_dimensions()
    review, padding, rows, numbers = {}, {}, [], []
    end, width = header - 1, 0
    for number, cells in enumerate(sheet.iter_rows(min_row=header), header):
        if number > header + 10000:
            raise OverflowError
        data = []
        included = number == header or number not in hidden or choices.get('hidden') != 'exclude'
        for column, cell in enumerate(cells, 1):
            value = cell.value
            is_formula = (number, column) in formulas
            if value is None and not is_formula:
                continue
            if column > 100:
                raise OverflowError
            width = max(width, column)
            end = number
            if not included:
                continue
            address = get_column_letter(column) + str(number)
            if cell.data_type == 'e':
                _record(review, 'errors', address)
            elif is_formula:
                _record(review, 'missing' if value is None else 'cached', address)
            raw = _text(value)
            if number > header and type(value) in (int, float) and math.isfinite(value):
                fmt = str(cell.number_format or '').strip()
                if re.fullmatch(r'0{2,100}', fmt) and value >= 0 and value == int(value):
                    display = raw.zfill(len(fmt))
                    if raw != display:
                        padding.setdefault(column, {})[number] = display
                elif re.search(r'(?<![.0])00', fmt.split('.')[0]):
                    # Never attempt to reproduce locale, literal or section-based formatting.
                    _record(review, 'ambiguous', address)
            data.extend([''] * (column - len(data)))
            data[column - 1] = raw
        if included:
            rows.append(data)
            numbers.append(number)
    if header in hidden:
        review['hiddenHeader'] = header
    for number in sorted(hidden):
        if header < number <= end:
            _record(review, 'hidden', number)
    while numbers and numbers[-1] > end:
        rows.pop()
        numbers.pop()
    for data in rows:
        data.extend([''] * (width - len(data)))
    for column, changed in padding.items():
        raw = [row[column - 1] for row in rows[1:]]
        display = [changed.get(n, v) for n, v in zip(numbers[1:], raw)]
        def duplicates(values):
            return sum(n - 1 for value, n in Counter(values).items() if value and n > 1)
        first = next(iter(changed))
        review.setdefault('padded', []).append({
            'column': column, 'name': rows[0][column - 1][:80], 'count': len(changed),
            'cell': get_column_letter(column) + str(first),
            'raw': raw[numbers.index(first) - 1], 'display': changed[first],
            'rawDuplicates': duplicates(raw), 'displayDuplicates': duplicates(display),
        })
        if choices.get('ids', {}).get(str(column)) == 'display':
            for data, value in zip(rows[1:], display):
                data[column - 1] = value
    return rows, numbers, review


def _inspect(raw, sheet, header, choices, action):
    from openpyxl import load_workbook
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        if len(archive.infolist()) > 1000 or sum(i.file_size for i in archive.infolist()) > 20000000:
            raise ValueError()
        book = load_workbook(io.BytesIO(raw), read_only=True, data_only=True, keep_links=False)
        try:
            names = [ws.title for ws in book.worksheets]
            if action == 'sheets':
                return {'sheets': names}
            if isinstance(sheet, int):
                sheet = names[sheet]
            if sheet not in names:
                raise ValueError()
            rows, numbers, review = _worksheet(book[sheet], header, archive, choices)
        finally:
            book.close()

    if action == 'warnings':
        return review
    from studio_server import validate_table
    issue = None
    try:
        validate_table({}, rows)
    except ValueError:
        issue = ('empty' if len(rows) < 2 else 'cell' if any(len(v) > 1000 for row in rows for v in row) else 'header')
    if 'errors' in review or 'missing' in review:
        issue = 'formula'
    elif not issue and (('hidden' in review and 'hidden' not in choices)
                        or ('cached' in review and 'formulas' not in choices)
                        or any(str(c['column']) not in choices.get('ids', {}) for c in review.get('padded', []))):
        issue = 'review'
    extra = {'review': review, 'previewRows': numbers[:5]} if review else {}
    if issue:
        if action != 'inspect':
            raise ValueError()
        # Incomplete data cannot enter recommendation inputs.
        return {'issue': issue, 'preview': [[cell[:120] for cell in row[:12]] for row in rows[:5]], **extra}
    return {'rows': rows, 'sheets': names, **extra}


def import_table(payload):
    if (not isinstance(payload, dict) or set(payload) - {'data', 'sheet', 'action', 'headerRow', 'choices'}
            or not isinstance(payload.get('data'), str) or len(payload['data']) > 2800000):
        raise ValueError('Invalid local workbook payload')
    action = payload.get('action', 'read')
    sheet = payload.get('sheet', 0)
    header = payload.get('headerRow', 1)
    choices = _choices(payload.get('choices', {}))
    if (action not in ('sheets', 'inspect', 'read') or type(header) is not int or not 1 <= header <= 10001
            or type(sheet) not in (str, int) or isinstance(sheet, int) and sheet < 0):
        raise ValueError('Invalid local workbook selection')
    try:
        raw = base64.b64decode(payload['data'], validate=True)
        if len(raw) > 2000000:
            raise ValueError()
        return _inspect(raw, sheet, header, choices, action)
    except OverflowError:
        if action == 'inspect':
            return {'issue': 'size'}
        raise ValueError('Workbook exceeds row or column limit') from None
    except (ValueError, KeyError, IndexError, OSError, zipfile.BadZipFile, binascii.Error):
        raise ValueError('Cannot read workbook; use a bounded XLSX sheet or export CSV / 无法读取工作表，请使用 XLSX 或导出 CSV') from None


def workbook_warnings(path, sheet, *, rules=None):
    """CLI companion to Studio's interactive review. Do not expose cell values."""
    if path.suffix.lower() != '.xlsx':
        return []
    unavailable = ['Workbook review unavailable. Check hidden rows, ID formats and formula results manually.']
    rules = rules or {}
    choices = rules.get('choices', {})
    try:
        if path.stat().st_size > 2000000:
            return unavailable
        review = _inspect(path.read_bytes(), sheet, rules.get('headerRow', 1), choices, 'warnings')
    except (ValueError, OSError, KeyError, IndexError, OverflowError, zipfile.BadZipFile):
        return unavailable
    warnings = []
    if review.get('hiddenHeader'):
        warnings.append('The header row is hidden.')
    if review.get('hidden'):
        mode = 'excluded' if choices.get('hidden') == 'exclude' else 'included'
        warnings.append(f"{review['hidden']['count']} hidden rows are {mode}. Verify the intended observations.")
    for col in review.get('padded', []):
        mode = choices.get('ids', {}).get(str(col['column']), 'unconfirmed')
        warnings.append(f"{col['cell']} and its column use zero padding. Chosen mode: {mode}. "
                        f"Repeated entries: {col['rawDuplicates']} stored, {col['displayDuplicates']} displayed.")
    for flag, message in [('ambiguous', 'Complex ID format, verify the stored values'),
                          ('cached', 'Saved formula results may be stale. The CLI does not recalculate them'),
                          ('missing', 'Missing formula results. Recalculate in a trusted workbook before analysis'),
                          ('errors', 'Excel errors. Resolve them before analysis')]:
        if flag in review:
            entry = review[flag]
            warnings.append(f"{message} ({entry['count']} cells, e.g. {', '.join(entry['examples'])}).")
    return warnings
