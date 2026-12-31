"""Real existing renderers, CLI imports, XLSX import and versioned registry checks."""
from pathlib import Path
import base64, io, json, subprocess, sys, tempfile, unittest
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'skills/make-sci-data-figures/scripts'),str(ROOT/'skills/polish-sci-figures/scripts'),str(ROOT/'scripts')]
from figure_discovery import discover, discovery_project, summary
from studio_server import regenerate
from studio_discovery import import_table
from build_discovery_registry import build

class DiscoveryTests(unittest.TestCase):
    def test_ambiguous_unit_ids_stop_discovery_and_both_renderers_without_rewriting_values(self):
        import pandas as pd
        from figure_workbench import analyse
        from studio_statistics import analyze
        context=dict(data_level='raw', design='independent', unit_confirmed=True, outcome_type='continuous',
                     technical_replicates='no', nesting='none', reference_group='A')
        rows=[['unit','group','value'],['private01','A','1'],['02','A','3'],['2','A','2'],
              ['p 1','B','5'],['p1','B','6'],['private02','B','8']]
        self.assertTrue(discover(rows,context)['candidates'])
        config=dict(mode='raw',group='group',unit='unit',value='value',design='independent',
                    method='welch',family='all_pairs',design_confirmed=True,unit_role='independent_experimental_unit')
        for suffix in [' ', '\u200b', '\u2060', '\ufeff']:
            with self.subTest(suffix=repr(suffix)):
                rows[-1][0]='private01'+suffix
                result=discover(rows,context)
                self.assertFalse(result['candidates'])
                self.assertIn('ambiguous_id',result['profile']['confirmation_needed'])
                message='\n'.join(summary(result))
                self.assertIn('2, 7',message)
                self.assertNotIn('private01',message)
                with self.assertRaisesRegex(ValueError,'2 and 7'):
                    analyse(pd.DataFrame(rows[1:], columns=rows[0]),'group','value',['A','B'],'independent','unit')
                with self.assertRaisesRegex(ValueError,'2 and 7'):
                    analyze({},rows,config)
                self.assertEqual(rows[-1][0],'private01'+suffix)
        paired=[['unit','before','after'],['A','1','2'],['B','2','6'],['C','5','1']]
        candidate=discover(paired,{**context,'design':'paired'})['candidates'][0]
        rendering=candidate['rendering']
        rendering['rows'][2][0]='A\u200b'
        with self.assertRaisesRegex(ValueError,'2 and 3'):
            regenerate(**rendering)

    def test_pair_names_survive_regeneration_reflow_and_cache(self):
        import xml.etree.ElementTree as ET
        from studio_server import reflow
        def texts(variant):
            return [''.join(e.itertext()) for e in ET.fromstring(variant['svg']).iter() if e.tag.endswith('}text')]
        rows=[['unit','group','value']]
        for i,(a,b) in enumerate(zip([1,2,3,4],[5,7,7,9])):
            rows.extend([[str(i),'Before',str(a)],[str(i),'After',str(b)]])
        context=dict(data_level='raw',design='paired',unit_confirmed=True,outcome_type='continuous',
                     technical_replicates='no',nesting='none',pair_order=['After','Before'])
        result=discover(rows,context)
        selected=next(c for c in result['candidates'] if c['chart_id']=='compare_paired_change')
        panel=regenerate(**selected['rendering'])
        self.assertEqual(panel['table']['rows'][1],['0','5','1'])
        self.assertEqual(panel['analysis']['contrast'],'Before − After')
        self.assertEqual(panel['recipe']['pair_labels'],['After','Before'])
        self.assertIn("'Before' minus 'After'",'\n'.join(summary(result)))
        for v in panel['variants']:
            if v['name']=='compare_paired_change':
                self.assertIn('Before − After',texts(v))
            if v['name'] in ('compare_paired_lines','compare_paired_change','paired_dumbbell'):
                self.assertIn('After',texts(v))
                self.assertIn('Before',texts(v))
        # Same normalized data, different conditions: must not hit the old SVG cache.
        line_recipe=dict(panel['recipe'],parameters={'view':'compare_paired_lines'})
        for a,b in [('Placebo','Drug'),('Drug','Placebo')]:
            variant=reflow(dict(line_recipe,pair_labels=[a,b]),panel['table']['rows'],360,270)
            self.assertLess(texts(variant).index(a),texts(variant).index(b))
            self.assertNotIn('Before',texts(variant))
        with self.assertRaises(ValueError):
            reflow(dict(line_recipe,pair_labels=['A','A']),panel['table']['rows'],360,270)

    def test_stable_group_palette_order_and_legacy_bootstrap(self):
        import pandas as pd, numpy as np, figure_workbench as wb, gallery_registry as gallery
        from studio_server import reflow
        a=[1.1,1.25,3.98,.21,4.56,3.98,8.09,3.14]
        b=[7.68,5.83,4.01,7.35,8.12,4.99,6.68,9.51]
        order=['Treatment','Control']
        body=[[g,g+str(i),str(v)] for g,values in zip(order,[a,b]) for i,v in enumerate(values)]
        intervals=[]
        for table in (body,body[::-1]):
            frame=pd.DataFrame(table,columns=['group','unit','value'])
            record,plot=wb.analyse(frame,'group','value',order,'independent','unit')
            self.assertEqual(list(plot.unit),list(frame.unit))
            self.assertEqual(record['bootstrap_order'],'unit-id-v1')
            intervals.append(record['primary_estimand']['bootstrap_ci95_sensitivity'])
            recipe={'family':'gallery','parameters':{'view':'compare_strip_median'},'group_order':order}
            self.assertEqual(gallery.recipe_colors(recipe)[:2],wb.resolve_palette('zhoy_muted',None,2))
            svg=reflow(recipe,[list(frame.columns),*table],360,270)['svg']
            self.assertLess(svg.index('>Treatment<'),svg.index('>Control<'))
            for color in gallery.recipe_colors(recipe)[:2]:self.assertIn(color.lower(),svg.lower())
        self.assertEqual(intervals[0],intervals[1])
        legacy,_=wb.analyse(frame,'group','value',order,'independent','unit',bootstrap_order=None)
        self.assertNotIn('bootstrap_order',legacy)
        self.assertEqual(legacy['primary_estimand']['bootstrap_ci95_sensitivity'],
                         np.percentile(wb.bootstrap_mean_difference(a[::-1],b[::-1]),[2.5,97.5]).tolist())
        with self.assertRaises(ValueError):
            regenerate(dict(design='independent',group='group',value='value',subject='unit',
                            order=['Missing','Control']),[list(frame.columns),*body])
        paired=pd.DataFrame(body,columns=['group','unit','value'])
        paired['unit']=[str(i%8) for i in range(16)]
        p1,pairs=wb.analyse(paired,'group','value',order,'paired','unit')
        p2,_=wb.analyse(paired.iloc[::-1],'group','value',order,'paired','unit')
        self.assertEqual(p1['primary_estimand'],p2['primary_estimand'])
        np.testing.assert_allclose(pairs['Control']-pairs['Treatment'],np.array(b)-np.array(a))

    def test_binary_continuous_conflict_blocks_recommendation_and_rendering(self):
        import pandas as pd
        from gallery_compare import validate
        from figure_workbench import analyse
        data = pd.DataFrame({'group':['Control']*4+['Treatment']*4,
                             'unit':[f'u{i}' for i in range(8)], 'value':[0,0,1,0,1,0,1,1]})
        context = dict(data_level='raw', design='independent', unit_confirmed=True,
                       outcome_type='continuous', reference_group='Control',
                       technical_replicates='no', nesting='none',
                       roles={'unit':'unit','group':'group','value':'value'})
        result = discover([list(data.columns), *data.astype(str).values.tolist()], context, 'effect')
        self.assertFalse(result['candidates'])
        self.assertIn('binary_continuous_conflict', result['profile']['confirmation_needed'])
        self.assertIn('0/1', ' '.join(summary(result)))
        with self.assertRaisesRegex(ValueError, '0/1'):
            analyse(data,'group','value',['Control','Treatment'],'independent','unit')
        with self.assertRaisesRegex(ValueError, '0/1'):
            validate(data,'compare_mean_ci')

    def test_cli_summary_without_cell_values(self):
        proc = subprocess.run([sys.executable, str(ROOT/'sci_figures.py'), 'discover',
                               str(ROOT/'docs/media/demo-observations.csv')], text=True, encoding='utf-8',
                              capture_output=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn('24 observations', proc.stdout)
        self.assertIn('data_level', proc.stdout)
        self.assertIn('--context', proc.stdout)
        self.assertNotIn('C01', proc.stdout)
        self.assertLess(len(proc.stdout.splitlines()), 6)

    def test_summary_respects_declared_direction_after_reorder(self):
        import csv
        with (ROOT/'docs/media/demo-observations.csv').open(encoding='utf-8-sig', newline='') as data:
            header, *body = csv.reader(data)
        context = dict(data_level='raw', design='independent', unit_confirmed=True,
                       outcome_type='continuous', reference_group='Control',
                       technical_replicates='no', nesting='none',
                       roles={'unit':'unit','group':'group','value':'value'})
        result = discover([header, *reversed(body)], context, 'effect')
        text = '\n'.join(summary(result))
        self.assertIn('Mean difference', text)
        self.assertIn("Confirmed: 'Treatment' minus 'Control'", text)
        self.assertNotIn('C01', text)

    def test_preserve_ids_and_reject_duplicate_headers(self):
        sys.path.insert(0,str(ROOT));from sci_figures import read_table
        with tempfile.TemporaryDirectory() as tmp:
            source=Path(tmp)/'measurements.csv'
            source.write_text('unit,value\n001,1.2300\n002,2.1\n',encoding='utf-8')
            frame=read_table(source,preserve_text=True)
            self.assertEqual(frame.iloc[0].tolist(),['001','1.2300'])
            source.write_text('unit,unit\n001,1.2\n',encoding='utf-8')
            with self.assertRaises(ValueError):read_table(source,preserve_text=True)

    def test_registry_reproducible(self):
        actual=json.loads((ROOT/'skills/polish-sci-figures/assets/figure-studio/chart-knowledge.json').read_text(encoding='utf-8'))
        self.assertEqual(build(),actual)

    def test_real_renderers(self):
        import pandas as pd
        for name in ['independent','paired','technical','longitudinal','omics','summary','roc']:
            with self.subTest(name=name):
                data=pd.read_csv(ROOT/f'scripts/fixtures/discovery/{name}.csv',keep_default_na=False).astype(str)
                rows=[list(data.columns),*data.values.tolist()]
                declarations=json.loads((ROOT/f'scripts/fixtures/discovery/{name}.json').read_text())
                result=discover(rows,declarations)
                self.assertTrue(result['candidates'])
                for c in result['candidates']:
                    with self.subTest(chart=c['chart_id']):
                        panel=regenerate(c['rendering']['recipe'],c['rendering']['rows'])
                        self.assertIn('<svg',panel['variants'][panel['initialVariant']]['svg'])
                        self.assertEqual(panel['table']['rows'],c['rendering']['rows'])
                        self.assertTrue(panel['recipe'])

    def test_local_workbook(self):
        import pandas as pd
        book=io.BytesIO()
        with pd.ExcelWriter(book,engine='openpyxl') as writer:
            pd.DataFrame({'unit':['a','b'],'value':[1.2,2.3]}).to_excel(writer,index=False,sheet_name='Measurements')
        payload={'data':base64.b64encode(book.getvalue()).decode()}
        result=import_table(payload)
        self.assertEqual(result['rows'][0],['unit','value']);self.assertEqual(result['sheets'],['Measurements'])
        for invalid in [{'data':'bad'}, {'data':payload['data'],'filename':'private'}, {'data':payload['data'],'sheet':True}]:
            with self.assertRaises(ValueError):import_table(invalid)

    def test_discovery_links(self):
        rows=[['group','value'],['A','1'],['B','2']]
        def panel(i,table=rows,sha='a'*64):
            return dict(name=str(i),id=f'panel-{i}',initialVariant='source',table=dict(rows=table,sha256=sha))
        panels=[panel(0),panel(1),panel(2,rows[:-1]),panel(3,sha='b'*64)]
        independent=discovery_project(rows,{},panels,False)
        linked=discovery_project(rows,{},panels,True)
        self.assertNotEqual(independent['id'],linked['id'])
        self.assertNotEqual(linked['id'],discovery_project(rows,{'design':'paired'},panels,True)['id'])
        self.assertFalse(any('dataLink' in p for p in independent['initialState']['panels'].values()))
        states=list(linked['initialState']['panels'].values())
        self.assertEqual(states[0]['dataLink'],states[1]['dataLink'])
        self.assertFalse(any('dataLink' in p for p in states[2:]))

    def test_cli_export(self):
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/'results'
            proc=subprocess.run([sys.executable,str(ROOT/'sci_figures.py'),'discover',str(ROOT/'scripts/fixtures/discovery/summary.csv'),'--context',str(ROOT/'scripts/fixtures/discovery/summary.json'),'--out',str(target),'--json'],capture_output=True,text=True,encoding='utf-8')
            self.assertEqual(proc.returncode,0,proc.stderr)
            result=json.loads(proc.stdout);self.assertEqual(result['candidates'][0]['renderer_status'],'rendered')
            self.assertIn(str(target/'figure-discovery.html'), '\n'.join(summary(result, target)))
            html=(target/'figure-discovery.html').read_text(encoding='utf-8')
            path=target/'figure-discovery.project.json'
            project=json.loads(path.read_text(encoding='utf-8'))
            self.assertEqual(result['project'],dict(file=path.name,id=project['project']['id'],linked_views=0))
            self.assertEqual(project['state'],project['project']['initialState'])
            inspect=subprocess.run([sys.executable,str(ROOT/'sci_figures.py'),'project-ops','inspect',str(path)],capture_output=True,text=True,encoding='utf-8')
            self.assertEqual(inspect.returncode,0,inspect.stderr)
            source=target/'results.txt'
            excerpt='Extended Data Fig. 2a: example.'
            source.write_text('Fig. 2a: main.\n'+excerpt+'\nSupplementary Fig. 2a: supplement.',encoding='utf-8')
            evidence=subprocess.run([sys.executable,str(ROOT/'sci_figures.py'),'project-ops','evidence',str(path),'--results',str(source),'--figure','ED2'],capture_output=True,text=True,encoding='utf-8')
            self.assertEqual(evidence.returncode,0,evidence.stderr)
            self.assertEqual(json.loads(evidence.stdout)['plan']['results'],excerpt)
            rejected=subprocess.run([sys.executable,str(ROOT/'sci_figures.py'),'project-ops','inspect',str(target/'discovery.json')],capture_output=True,text=True,encoding='utf-8')
            self.assertNotEqual(rejected.returncode,0)
            self.assertIn(path.name,rejected.stderr+rejected.stdout)
            invalid=subprocess.run([sys.executable,str(ROOT/'sci_figures.py'),'discover','any.csv','--link-views'],capture_output=True,text=True,encoding='utf-8')
            self.assertNotEqual(invalid.returncode,0)
            self.assertIn('--out',invalid.stderr+invalid.stdout)
            self.assertIn('ResearchDiscovery',html);self.assertIn('figureDiscoveryDialog',html);self.assertNotIn('__STUDIO_KNOWLEDGE__',html)

if __name__=='__main__':unittest.main()
