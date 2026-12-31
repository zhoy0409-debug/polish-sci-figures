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
    if 'ambiguous_id' in pending and profile.get('unit_issue'):
        pending.remove('ambiguous_id')
        problem = profile['unit_issue']
        lines = ', '.join(str(i + 1) for i in dict.fromkeys((problem['first'], problem['row'])))
        yield f"Check unit IDs in imported table row(s) {lines} for surrounding spaces or invisible characters. No records were merged."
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
            if result.get('project'):
                yield f"Open project / 打开工程: {Path(destination) / result['project']['file']}"
                if result['project']['linked_views']:
                    yield f"Linked views / 联动图: {result['project']['linked_views']}"
            yield f"Browser preview / 网页预览: {Path(destination) / 'figure-discovery.html'}"
        else:
            yield "No preview rendered. Review the table and renderer requirements."
    if destination:
        yield f"Report: {Path(destination) / 'discovery.json'}"


def discovery_project(rows, declarations, panels, link_views):
    from figure_studio import digest
    # Identical values do not imply the same project: role and design changes
    # must not inherit another analysis's autosave or reviewer log.
    identity = {'rows': rows, 'declarations': declarations,
                'views': [p['name'] for p in panels], 'link_views': link_views}
    key = digest(json.dumps(identity, ensure_ascii=False, sort_keys=True).encode())[:20]
    states = {p['id']: {'variant': p['initialVariant'], 'edits': {}} for p in panels}
    if link_views:
        # All panels are from this one import. Do not equate a projection
        # with the full table, or link merely by matching file name or size.
        for i, panel in enumerate(panels):
            if 'dataLink' in states[panel['id']]:
                continue
            table = panel['table']
            same = [other for other in panels[i:] if table.get('sha256')
                    and table['sha256'] == other['table'].get('sha256')
                    and table['rows'] == other['table']['rows']]
            if len(same) > 1:
                for item in same:
                    states[item['id']]['dataLink'] = f'table-{key}-{i}'
    state = {'order': list(states), 'columns': min(2, len(states)), 'gap': 12, 'panels': states}
    return {'schema': 'figure-studio/1', 'id': key, 'title': 'Figure Discovery',
            'panels': panels, 'initialState': state}


def command(args):
    link_views = bool(getattr(args, 'link_views', False))
    if link_views and not args.out:
        raise ValueError('--link-views requires --out NEW_DIRECTORY')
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
        from figure_studio import write_html, write_project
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
            project = discovery_project(rows, declarations, panels, link_views)
            filename = 'figure-discovery.project.json'
            write_project(project, dest / filename)
            write_html(project,dest/'figure-discovery.html')
            states = project['initialState']['panels']
            result['project'] = {'file': filename, 'id': project['id'],
                                 'linked_views': sum('dataLink' in v for v in states.values())}
        (dest/'discovery.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    if args.json:
        print(json.dumps(result,ensure_ascii=False,indent=2))
    else:
        print(*summary(result, args.out), sep='\n')
    return 0
