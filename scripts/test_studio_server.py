"""Exercise actual recomputation and reject malformed tables without changing input files."""
import csv, io, json, sys, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'skills/polish-sci-figures/scripts'))
from studio_server import Handler, regenerate
from unittest.mock import Mock

def check_cancelled_responses():
    for failure in (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
        for stage in ('headers', 'body'):
            handler=Mock(close_connection=False)
            target=handler.end_headers if stage=='headers' else handler.wfile.write
            target.side_effect=failure()
            Handler.send_json(handler,200,{'ok':True})
            assert handler.close_connection is True
            handler.send_response.assert_called_once_with(200)
    handler=Mock()
    handler.wfile.write.side_effect=OSError('unexpected write failure')
    try: Handler.send_json(handler,200,{'ok':True})
    except OSError as exc: assert 'unexpected write' in str(exc)
    else: raise AssertionError('non-disconnect I/O error suppressed')
    try: Handler.send_json(handler,200,{'bad':float('nan')})
    except ValueError: pass
    else: raise AssertionError('invalid JSON accepted')

def main():
    check_cancelled_responses()
    source=ROOT/'demo/workbench/figure_recipe.json'
    recipe=json.loads(source.read_text(encoding='utf-8'))
    rows=list(csv.reader((ROOT/'skills/make-sci-data-figures/examples/synthetic_group_comparison.csv').open(encoding='utf-8-sig')))
    original=source.read_bytes()
    first=regenerate(recipe,rows)
    column=rows[0].index(recipe['value'])
    rows[1][column]=str(float(rows[1][column])+1)
    second=regenerate(recipe,rows)
    assert first['table']['sha256']!=second['table']['sha256']
    assert first['analysis']['primary_estimand']['estimate']!=second['analysis']['primary_estimand']['estimate']
    assert source.read_bytes()==original
    assert any(v['name']=='bar_raw_points' for v in second['variants'])
    for bad in ([['x','x'],['1','2']], [['x'],['1','2']]):
        try: regenerate(recipe,bad)
        except ValueError: pass
        else: raise AssertionError('invalid table accepted')
    rows[1][column]='unfinished numeric input'
    try: regenerate(recipe,rows)
    except ValueError: pass
    else: raise AssertionError('invalid numeric observation accepted')
    print('Data revisions recompute statistics and figures; invalid drafts rejected; sources unchanged')

if __name__=='__main__': main()
