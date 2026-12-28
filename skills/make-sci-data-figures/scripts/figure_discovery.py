"""Python CLI adapter to the single JavaScript rules engine; all research data stay local."""
from pathlib import Path
import json, shutil, subprocess, sys
ROOT=Path(__file__).resolve().parents[3]

def discover(rows,declarations=None,goal='auto'):
    node=shutil.which('node')
    if not node:raise ValueError('Figure discovery CLI requires Node.js 18+; Studio uses its embedded browser runtime.')
    result=subprocess.run([node,str(ROOT/'scripts/discover_figures.cjs')],input=json.dumps({'rows':rows,'declarations':declarations or {},'goal':goal},ensure_ascii=False),text=True,encoding='utf-8',capture_output=True,timeout=30)
    if result.returncode:raise ValueError('Invalid discovery input; inspect the local table and declarations.')
    return json.loads(result.stdout)


def summary(result, destination=None):
    """Expose the next decision without echoing data rows or the full trace."""
    profile = result['profile']
    candidates = result['candidates']
    yield f"[{result['status'].upper()}] {profile['rows']} observations, {len(candidates)} candidate views."
    for warning in result.get('workbook_warnings', []):
        yield f"[WORKBOOK REVIEW] {warning}"
    pending = list(profile['confirmation_needed'])
    if 'binary_continuous_conflict' in pending:
        pending.remove('binary_continuous_conflict')
        yield "Only 0/1 values were found. Check the outcome column or choose a binary analysis instead of continuous comparisons."
    reasons = [reason for item in result['excluded'] for reason in item['reasons']]
    if 'reference_group' in reasons and 'reference_group' not in pending:
        pending.append('reference_group')
    if pending:
        yield "Confirm in --context research-context.json: " + ", ".join(pending)
    if not candidates:
        if not pending:
            yield "Review column roles and design in --context. Use --json for the exclusions by view."
        yield "No preview created. See docs/figure-discovery.md for context examples."
    else:
        for item in candidates:
            status = f" [{item['renderer_status']}]" if destination else ""
            yield f"- {item['estimand']['en']} ({item['chart_id']}){status}"
            pair = item.get('trace', {}).get('pair_order')
            if pair:
                yield f"  Paired observations: {pair[0]!r}, {pair[1]!r}. Difference = {pair[1]!r} minus {pair[0]!r}"
            ref = item.get('trace', {}).get('reference_group')
            if ref:
                order = item['rendering']['recipe']['order']
                label = "Confirmed" if ref['source'] == 'declared' else "Suggested, confirm reference_group"
                yield f"  {label}: {order[1]!r} minus {order[0]!r}"
        if not destination:
            yield "Add --out NEW_DIRECTORY to render editable previews."
        elif any(c['renderer_status'] == 'rendered' for c in candidates):
            yield f"Open: {Path(destination) / 'figure-discovery.html'}"
        else:
            yield "No preview rendered. Review the table and renderer requirements."
    if destination:
        yield f"Report: {Path(destination) / 'discovery.json'}"


def command(args):
    sys.path.insert(0,str(ROOT));from sci_figures import read_table, excel_warnings
    frame=read_table(Path(args.input),args.sheet,preserve_text=True,excel_options_file=getattr(args,'excel_options',None)).fillna('')
    rows=[list(map(str,frame.columns)),*frame.astype(str).values.tolist()]
    declarations=json.loads(Path(args.context).read_text(encoding='utf-8-sig')) if args.context else {}
    result=discover(rows,declarations,args.goal)
    result['source']=frame.attrs['data_source']
    warnings=excel_warnings(args.input,args.sheet,result['source'])
    if warnings:result['workbook_warnings']=warnings
    if args.out:
        dest=Path(args.out)
        if dest.exists():raise ValueError('Output already exists; choose a new output directory')
        dest.mkdir(parents=True)
        sys.path.insert(0,str(ROOT/'skills/polish-sci-figures/scripts'))
        from studio_server import regenerate
        from figure_studio import write_html, digest
        panels=[]
        for candidate in result['candidates']:
            try:
                rendering=candidate['rendering'];panel=regenerate(rendering['recipe'],rendering['rows'])
                panel['id']='panel-'+str(len(panels));panel['name']=candidate['chart_id'];panel['discovery']={'declarations':declarations,'sourceRows':rows,'tableKey':panel['table']['sha256'],'trace':candidate['trace']}
                panel['table']['source']=result['source']
                panel['discovery']['chartId']=candidate['chart_id']
                candidate['renderer_status']='rendered';panels.append(panel)
            except (ValueError,KeyError,TypeError):candidate['renderer_status']='contract_rejected'
        if panels:
            # Use the existing project/state contract, preserving normal editing and undo.
            project={'schema':'figure-studio/1','id':digest(json.dumps(rows).encode())[:20],'title':'Figure Discovery','panels':panels,'initialState':{'order':[p['id'] for p in panels],'columns':min(2,len(panels)),'gap':12,'panels':{p['id']:{'variant':p['initialVariant'],'edits':{}} for p in panels}}}
            write_html(project,dest/'figure-discovery.html')
        (dest/'discovery.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    if args.json:
        print(json.dumps(result,ensure_ascii=False,indent=2))
    else:
        print(*summary(result, args.out), sep='\n')
    return 0
