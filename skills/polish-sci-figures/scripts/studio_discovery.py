"""Bounded local workbook import. No filename, path or network accepted."""
import base64, binascii, io, zipfile

def import_table(payload):
    if not isinstance(payload,dict) or set(payload)-{'data','sheet','action','headerRow'} or not isinstance(payload.get('data'),str) or len(payload['data'])>2800000:
        raise ValueError('Invalid local workbook payload')
    action=payload.get('action','read')
    sheet=payload.get('sheet',0)
    header=payload.get('headerRow',1)  # worksheet row numbers start at 1
    if (action not in ('sheets','inspect','read') or type(header) is not int or not 1<=header<=10001
            or type(sheet) not in (str,int) or isinstance(sheet,int) and sheet<0):
        raise ValueError('Invalid local workbook selection')
    try:
        raw=base64.b64decode(payload['data'],validate=True)
        if len(raw)>2000000:raise ValueError()
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            if len(z.infolist())>1000 or sum(i.file_size for i in z.infolist())>20000000:raise ValueError()
        import pandas as pd
        with pd.ExcelFile(io.BytesIO(raw),engine='openpyxl') as book:
            names=book.sheet_names
            # A cover sheet may have no table at all. List names independently.
            if action=='sheets':
                return {'sheets':names}
            data=pd.read_excel(book,sheet_name=sheet,header=None,skiprows=header-1,
                               dtype=str,nrows=10002,keep_default_na=False)
        if len(data)>10001 or len(data.columns)>100:
            if action=='inspect':return {'issue':'size'}
            raise ValueError()
        rows=data.astype(str).values.tolist()
        from studio_server import validate_table
        try:
            validate_table({},rows)
        except ValueError:
            if action!='inspect':raise
            issue=('empty' if len(rows)<2 else 'cell' if any(len(cell)>1000 for row in rows for cell in row) else 'header')
            # Keep invalid data out of recommendation inputs, but let the user
            # identify the header row even when the first row is a merged title.
            return {'issue':issue,'preview':[[cell[:120] for cell in row[:12]] for row in rows[:5]]}
        return {'rows':rows,'sheets':names}
    except (ValueError,KeyError,IndexError,OSError,zipfile.BadZipFile,binascii.Error):
        raise ValueError('Cannot read workbook; use a bounded XLSX sheet or export CSV / 无法读取工作表，请使用 XLSX 或导出 CSV') from None
