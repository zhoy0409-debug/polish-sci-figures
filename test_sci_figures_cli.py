#!/usr/bin/env python3
"""Behavioral regression tests for the unified safe CLI."""
from __future__ import annotations
import json, subprocess, sys
from pathlib import Path
from tempfile import TemporaryDirectory
import pandas as pd
import sci_figures as sf

ROOT=Path(__file__).resolve().parent; CLI=ROOT/"sci_figures.py"; PYTHON=sys.executable
def run(*args, check=True):
    p=subprocess.run([PYTHON,str(CLI),*map(str,args)],cwd=ROOT,text=True,encoding="utf-8",stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    if check and p.returncode: raise AssertionError(p.stdout+"\nSTDERR:\n"+p.stderr)
    return p
def run_argv(argv):
    command=[PYTHON,"-X","utf8",*argv[1:]] if argv and argv[0]=="python" else argv
    if "--font" not in command:
        command=[*command,"--font","DejaVu Sans"]
    return subprocess.run(command,cwd=ROOT,text=True,encoding="utf-8",errors="replace",stdout=subprocess.PIPE,stderr=subprocess.PIPE)

def check_group_outcomes():
    import contextlib, io
    with TemporaryDirectory() as folder:
        path = Path(folder) / "codes.csv"
        def probe(values, outcome=None):
            pd.DataFrame({"unit": list("abcdefgh"), "group": ["A"]*4+["B"]*4, "value": values}).to_csv(path, index=False)
            options = ["--outcome-type", outcome] if outcome else []
            args = sf.parser().parse_args(["route", str(path), "--structure", "group-comparison",
                                          "--order", "A,B", "--design", "independent", "--json", *options])
            stream = io.StringIO()
            with contextlib.redirect_stdout(stream):
                sf.route(args)
            return json.loads(stream.getvalue())
        events = [0,0,1,0,1,0,1,1]
        for values in [events, [1,2]*4, [0,1,2,3,4,2,3,2], [0,1,None,0,1,0,1,1],
                       [1,1,2,3,2,4,5,3], [1.,1.,2.,3.,2.,4.,5.,3.], ['1e0','2e0','3e0','4e0']*2]:
            pending = probe(values)
            assert pending["argv"] is None and "outcome_type" in pending["missing_declarations"], pending
        for outcome in ["binary", "count", "ordinal"]:
            answer = probe(events, outcome)
            assert answer["argv"] is None and answer["results"][0]["code"] == "SPECIALIST_OUTCOME_REQUIRED"
        conflict = probe(events, "continuous")
        assert conflict["argv"] is None and conflict["summary"]["exit_code"] == 2
        assert probe([1,2,3,5,2,3,4,5], "continuous")["argv"]
        assert probe([1.2,2.1,3.1,5,2,3,4,5])["argv"]


def main():
    check_group_outcomes()
    for args in (("--help",),("doctor","--help"),("inspect","--help"),("route","--help"),("qa","--help")):
        assert "usage:" in run(*args).stdout.lower()
    doctor=json.loads(run("doctor","--font","DejaVu Sans","--json").stdout)
    assert doctor["schema_version"]=="1.3.3" and doctor["summary"]["exit_code"]==0
    assert all({"status","code","name","detail","path","blocking","manual_review"} <= set(x) for x in doctor["results"])
    composition=ROOT/"skills"/"make-sci-data-figures"/"examples"/"synthetic_composition.csv"
    composition_info=json.loads(run("inspect",composition,"--json").stdout)
    assert composition_info["candidate_roles"]["sample"][0]["column"]=="sample"
    assert composition_info["candidate_roles"]["category"][0]["column"]=="cell_type"
    assert composition_info["candidate_roles"]["value"][0]["column"]=="count"
    assert composition_info["candidate_structures"]==["composition"],composition_info["candidate_structures"]
    assert not any("paired" in question for question in composition_info["questions"])
    composition_route=json.loads(run("route",composition,"--structure","composition","--json").stdout)
    assert composition_route["command"] and "--category cell_type" in composition_route["command"]
    assert not any("paired" in question for question in composition_route["questions"])
    relationship=ROOT/"skills"/"make-sci-data-figures"/"examples"/"synthetic_relationship.csv"
    relationship_info=json.loads(run("inspect",relationship,"--json").stdout)
    assert "dose-response" not in relationship_info["candidate_structures"],relationship_info["candidate_structures"]
    with TemporaryDirectory() as tmp:
        root=Path(tmp); special=root/"中文 data (final).csv"
        frame=pd.DataFrame({"lipid_level":[1.,2.,3.,4.],"width":[3.,4.,5.,6.],"candidate_score":[.1,.2,.3,.4],
                            "condition":["A","A","B","B"],"response":[1.,2.,3.,4.]})
        frame.to_csv(special,index=False)
        payload=json.loads(run("inspect",special,"--json").stdout)
        units=[x["column"] for x in payload["candidate_roles"]["unit"]]
        assert not ({"lipid_level","width","candidate_score"}&set(units)), units
        routed=json.loads(run("route",special,"--json").stdout)
        assert routed["summary"]["exit_code"]==0 and routed["command"] is None
        assert "structure" in routed["missing_declarations"]
        assert "--design independent" not in json.dumps(routed)
        explicit=json.loads(run("route",special,"--structure","group-comparison","--json").stdout)
        assert {"unit","design"} <= set(explicit["missing_declarations"])

        good=pd.DataFrame({"subject_id":["S1","S2","S3","S4"],"condition":["A","A","B","B"],"response":[1.,2.,3.,4.]})
        good_path=root/"patient data (中文).csv"; good.to_csv(good_path,index=False)
        inspected=json.loads(run("inspect",good_path,"--json").stdout)
        assert inspected["candidate_roles"]["unit"][0]["column"]=="subject_id"
        no_design=json.loads(run("route",good_path,"--structure","group-comparison","--json").stdout)
        assert no_design["command"] is None and "design" in no_design["missing_declarations"]
        comparison_path=root/"对照 data (中文).csv"
        pd.DataFrame({"subject_id":list("ABCDEF"),"condition":["A"]*3+["B"]*3,
                      "response":[1.,2.,4.,6.,7.,9.]}).to_csv(comparison_path,index=False)
        command=("route",comparison_path,"--structure","group-comparison","--design","independent","--outcome-type","continuous","--json")
        pending=json.loads(run(*command).stdout)
        assert pending["command"] is None and "order" in pending["missing_declarations"]
        bad_order=json.loads(run(*command,"--order","A,B,B",check=False).stdout)
        assert bad_order["argv"] is None and bad_order["results"][0]["code"]=="ROUTE_INVALID_ORDER"
        confirmed=json.loads(run(*command,"--order","B,A","--font","DejaVu Sans","--outdir",root/"two").stdout)
        assert confirmed["command"] and confirmed["argv"][3]==str(comparison_path)
        assert confirmed["argv"][confirmed["argv"].index("--font")+1]=="DejaVu Sans"
        rendered=run_argv(confirmed["argv"])
        assert rendered.returncode==0, rendered.stderr
        result=json.loads((root/"two"/"analysis_plan.json").read_text(encoding="utf-8"))
        assert result["group_order"]==["B","A"] and result["primary_estimand"]["estimate"]<0

        # Leading zeros identify distinct units. Cover declared and inferred group labels.
        mismatched = root / "不同编号.csv"
        pd.DataFrame({
            "subject_id": ["001", "002", "003", "1", "2", "3"],
            "condition": ["A"] * 3 + ["B"] * 3,
            "response": [1., 2., 4., 6., 7., 9.],
        }).to_csv(mismatched, index=False, encoding="utf-8")
        for roles in ((), ("--group", "condition", "--value", "response")):
            pair = run("route", mismatched, "--structure", "group-comparison", "--design", "paired",
                       "--unit", "subject_id", "--order", "A,B", *roles, "--json", check=False)
            mismatch = json.loads(pair.stdout)
            assert pair.returncode == 2 and mismatch["argv"] is None, mismatch
            assert mismatch["results"][0]["code"] == "ROUTE_NO_VALID_PAIRS", mismatch
        separate = json.loads(run("route", mismatched, "--structure", "group-comparison",
                                  "--unit", "subject_id", "--design", "independent", "--order", "A,B", "--outcome-type", "continuous", "--json").stdout)
        assert separate["argv"] and separate["results"][0]["code"] == "ROUTE_CONFIRMED", separate
        matched = root / "匹配编号.csv"
        pd.DataFrame({
            "subject_id": ["001", "1", "2"] * 2,
            "condition": ["A"] * 3 + ["B"] * 3,
            "response": [1., 2., 4., 6., 7., 8.],
        }).to_csv(matched, index=False, encoding="utf-8")
        paired = json.loads(run("route", matched, "--structure", "group-comparison",
                                "--unit", "subject_id", "--design", "paired", "--order", "A,B", "--outcome-type", "continuous", "--json").stdout)
        assert paired["argv"] and paired["results"][0]["code"] == "ROUTE_CONFIRMED", paired
        repeated=json.loads(run("route",good_path,"--structure","group-comparison","--design","repeated","--json").stdout)
        assert repeated["command"] is None and repeated["results"][0]["code"]=="SPECIALIST_DESIGN_REQUIRED"
        assert "'" in sf.format_command(confirmed["argv"],"posix") and "'" in sf.format_command(confirmed["argv"],"windows")
        route_frame=pd.DataFrame({"unit":["U1","U1","U2","U2"],"group":["A","B","A","B"],"x":[1.,2.,3.,4.],"y":[2.,3.,4.,5.],
            "time":[0.,1.,0.,1.],"value":[3.,4.,5.,6.],"sample":["S1","S1","S2","S2"],"category":["C1","C2","C1","C2"],
            "row":["R1","R1","R2","R2"],"column":["K1","K2","K1","K2"],"event":[0,1,0,1],"dose":[.1,1.,.1,1.],
            "response":[10.,12.,11.,13.],"outcome":[0,1,0,1],"score":[.1,.8,.2,.9],"term":["T1","T2","T3","T4"],
            "estimate":[1.,2.,3.,4.],"low":[.5,1.5,2.5,3.5],"high":[1.5,2.5,3.5,4.5],"bad_type":["a","b","c","d"]})
        route_path=root/"route_cases.csv"; route_frame.to_csv(route_path,index=False)
        declarations={
            "relationship":{"x":"x","y":"y","unit":"unit"}, "timecourse":{"time":"time","value":"value","group":"group","unit":"unit"},
            "composition":{"sample":"sample","category":"category","value":"value"}, "matrix":{"row":"row","column":"column","value":"value"},
            "dose-response":{"dose":"dose","response":"response","group":"group"},
            "supplied-results":{"term":"term","estimate":"estimate","low":"low","high":"high"},
        }
        for structure, values in declarations.items():
            args=["route",str(route_path),"--structure",structure,"--json"]
            for key,value in values.items(): args += ["--"+key,value]
            route_payload=json.loads(run(*args).stdout)
            assert route_payload["command"] and route_payload["selected_structure"]==structure,route_payload
        def routed_case(*args): return json.loads(run("route",route_path,*args,"--json",check=False).stdout)
        assert routed_case("--structure","relationship","--x","x","--y","x","--unit","unit")["results"][0]["code"]=="ROUTE_ROLE_CONFLICT"
        assert routed_case("--structure","relationship","--x","DOES_NOT_EXIST","--y","y","--unit","unit")["results"][0]["code"]=="ROUTE_COLUMN_NOT_FOUND"
        assert routed_case("--structure","relationship","--x","bad_type","--y","y","--unit","unit")["results"][0]["code"]=="ROUTE_NON_NUMERIC"
        assert routed_case("--structure","group-comparison","--group","group","--value","value","--unit","unit","--design","independent")["results"][0]["code"]=="ROUTE_INDEPENDENT_UNIT_CROSSES_GROUPS"
        assert json.loads(run("route",good_path,"--structure","group-comparison","--group","condition","--value","response","--unit","subject_id","--design","paired","--json",check=False).stdout)["results"][0]["code"]=="ROUTE_NO_VALID_PAIRS"
        for name,changes,args,code in (
            ("bad_dose",{"dose":[0.,1.,2.,3.]},("--structure","dose-response","--dose","dose","--response","response","--group","group"),"ROUTE_NONPOSITIVE_DOSE"),
            ("bad_comp",{"value":[1.,-1.,2.,3.]},("--structure","composition","--sample","sample","--category","category","--value","value"),"ROUTE_NEGATIVE_COMPOSITION"),
            ("bad_interval",{"low":[2.,1.5,2.5,3.5]},("--structure","supplied-results","--term","term","--estimate","estimate","--low","low","--high","high"),"ROUTE_INTERVAL_ORDER")):
            changed=route_frame.assign(**changes); path=root/f"{name}.csv"; changed.to_csv(path,index=False)
            result=json.loads(run("route",path,*args,"--json",check=False).stdout)
            assert result["results"][0]["code"]==code,result

        survival_args=("--structure","survival","--time","time","--event","event","--group","group","--unit","unit")
        survival_good=pd.DataFrame({"time":[1.,2.,3.,4.],"event":[0,1,0,1],"group":["A","A","B","B"],"unit":["U1","U2","U3","U4"]})
        survival_path=root/"survival_zero_one.csv"; survival_good.to_csv(survival_path,index=False)
        survival_ok=json.loads(run("route",survival_path,*survival_args,"--outdir",root/"survival_route_out","--json").stdout)
        assert survival_ok["command"] and survival_ok["summary"]["exit_code"]==0
        downstream=run_argv(survival_ok["argv"])
        assert downstream.returncode==0,downstream.stdout+downstream.stderr
        for name,changes,code in (
            ("survival_strings",{"event":["alive","dead","alive","dead"]},"ROUTE_EVENT_NOT_ZERO_ONE"),
            ("survival_one_two",{"event":[1,2,1,2]},"ROUTE_EVENT_NOT_ZERO_ONE"),
            ("survival_only_zero",{"event":[0,0,0,0]},"ROUTE_EVENT_NOT_ZERO_ONE"),
            ("survival_only_one",{"event":[1,1,1,1]},"ROUTE_EVENT_NOT_ZERO_ONE"),
            ("survival_boolean",{"event":[False,True,False,True]},"ROUTE_EVENT_NOT_ZERO_ONE"),
            ("survival_negative",{"time":[-1.,2.,3.,4.]},"ROUTE_NEGATIVE_TIME"),
            ("survival_duplicate",{"unit":["U1","U1","U3","U4"]},"ROUTE_SURVIVAL_DUPLICATE_UNIT"),
        ):
            path=root/f"{name}.csv"; survival_good.assign(**changes).to_csv(path,index=False)
            process=run("route",path,*survival_args,"--json",check=False)
            result=json.loads(process.stdout)
            assert process.returncode==2,result
            assert result["summary"]["exit_code"]==2 and result["command"] is None,result
            assert code in {item["code"] for item in result["results"]},result
        too_many_groups=pd.DataFrame({"time":range(1,8),"event":[0,1,0,1,0,1,0],"group":list("ABCDEFG"),"unit":[f"U{i}" for i in range(7)]})
        too_many_path=root/"survival_too_many_groups.csv"; too_many_groups.to_csv(too_many_path,index=False)
        too_many=json.loads(run("route",too_many_path,*survival_args,"--json",check=False).stdout)
        assert "ROUTE_SURVIVAL_GROUP_COUNT" in {item["code"] for item in too_many["results"]},too_many

        roc_args=("--structure","roc-pr","--outcome","outcome","--score","score","--unit","unit")
        roc_numeric=pd.DataFrame({"outcome":[0,1,0,1],"score":[.1,.8,.2,.9],"unit":["U1","U2","U3","U4"]})
        roc_numeric_path=root/"roc_numeric.csv"; roc_numeric.to_csv(roc_numeric_path,index=False)
        roc_default=json.loads(run("route",roc_numeric_path,*roc_args,"--json").stdout)
        assert roc_default["effective_positive_class"]=="1" and "--positive 1" in roc_default["command"]
        roc_strings=roc_numeric.assign(outcome=["control","case","control","case"])
        roc_strings_path=root/"roc_strings.csv"; roc_strings.to_csv(roc_strings_path,index=False)
        needs_positive=json.loads(run("route",roc_strings_path,*roc_args,"--json").stdout)
        assert needs_positive["results"][0]["code"]=="ROUTE_POSITIVE_CLASS_REQUIRED" and needs_positive["command"] is None
        roc_ok=json.loads(run("route",roc_strings_path,*roc_args,"--positive","case","--outdir",root/"roc_route_out","--json").stdout)
        assert roc_ok["effective_positive_class"]=="case" and roc_ok["argv"][-4:-2]==["--positive","case"],roc_ok["argv"]
        downstream=run_argv(roc_ok["argv"])
        assert downstream.returncode==0,downstream.stdout+downstream.stderr
        for name,frame_value,extra,code in (
            ("roc_missing_positive",roc_strings,("--positive","missing"),"ROUTE_POSITIVE_CLASS_NOT_FOUND"),
            ("roc_one_class",roc_numeric.assign(outcome=[1,1,1,1]),(),"ROUTE_OUTCOME_NOT_BINARY"),
            ("roc_three_class",roc_numeric.assign(outcome=[0,1,2,0]),(),"ROUTE_OUTCOME_NOT_BINARY"),
            ("roc_duplicate",roc_numeric.assign(unit=["U1","U1","U3","U4"]),(),"ROUTE_ROC_DUPLICATE_UNIT"),
            ("roc_bad_score",roc_numeric.assign(score=["bad",.8,.2,.9]),(),"ROUTE_NON_NUMERIC"),
        ):
            path=root/f"{name}.csv"; frame_value.to_csv(path,index=False)
            result=json.loads(run("route",path,*roc_args,*extra,"--json",check=False).stdout)
            assert result["command"] is None and code in {item["code"] for item in result["results"]},result

        canonical_timecourse=ROOT/"skills"/"make-sci-data-figures"/"examples"/"synthetic_timecourse.csv"
        timecourse=json.loads(run("route",canonical_timecourse,"--structure","timecourse","--outdir",root/"timecourse_route_out","--json").stdout)
        assert timecourse["command"] and all(x in timecourse["argv"] for x in ["day","signal","group","unit"]),timecourse
        assert all("paired" not in question for question in timecourse["questions"])
        downstream=run_argv(timecourse["argv"])
        assert downstream.returncode==0,downstream.stdout+downstream.stderr
        duplicate_time=pd.DataFrame({"unit":["U1","U1","U1"],"group":["A","A","A"],"day":[0,0,1],"signal":[1.,2.,3.]})
        duplicate_time_path=root/"duplicate_time.csv"; duplicate_time.to_csv(duplicate_time_path,index=False)
        duplicate_result=json.loads(run("route",duplicate_time_path,"--structure","timecourse","--json",check=False).stdout)
        assert duplicate_result["results"][0]["code"]=="ROUTE_DUPLICATE_UNIT_TIME" and duplicate_result["command"] is None,duplicate_result

        xlsx=root/"multi sheet 中文.xlsx"
        with pd.ExcelWriter(xlsx) as writer:
            good.to_excel(writer,sheet_name="First",index=False); frame.to_excel(writer,sheet_name="数据 二",index=False)
        assert json.loads(run("inspect",xlsx,"--sheet","0","--json").stdout)["rows"]==4
        named=json.loads(run("inspect",xlsx,"--sheet","数据 二","--json").stdout); assert "lipid_level" in named["columns"]
        missing=run("inspect",xlsx,"--sheet","99","--json",check=False); assert missing.returncode==2
        assert json.loads(missing.stdout)["results"][0]["code"]=="INPUT_ERROR"

        # Same columns, opposite slopes. Routing must pass the selected worksheet through to export.
        workbook=root/"source.xlsx"
        xy=pd.DataFrame({"unit":list("ABCDEFGH"),"x":range(8),"y":[1,2,4,3,6,5,8,7]})
        with pd.ExcelWriter(workbook) as writer:
            xy.to_excel(writer,index=False,sheet_name="draft")
            xy.assign(y=-xy.y).to_excel(writer,index=False,sheet_name="数据 二")
        routed=json.loads(run("route",workbook,"--sheet","数据 二","--structure","relationship",
                              "--x","x","--y","y","--unit","unit","--outdir",root/"xy","--json").stdout)
        process=run_argv(routed["argv"])
        assert process.returncode==0,process.stderr
        analysis=json.loads((root/"xy"/"analysis_plan.json").read_text(encoding="utf-8"))
        assert analysis["source_sheet"]=="数据 二" and analysis["estimands"]["overall"]["pearson_r"]<-.9
        recipe=root/"xy"/"figure_recipe.json"
        recolor=[PYTHON,"-X","utf8",routed["argv"][1],"recolor",str(recipe),"--outdir",str(root/"palette")]
        subprocess.run(recolor,cwd=ROOT,check=True,capture_output=True)
        assert analysis==json.loads((root/"palette"/"analysis_plan.json").read_text(encoding="utf-8"))
        altered = json.loads(recipe.read_text(encoding="utf-8"))
        altered["source_sheet"] = "draft"
        recipe.write_text(json.dumps(altered), encoding="utf-8")
        wrong_sheet = subprocess.run(recolor[:-1]+[str(root/"wrong-sheet")],cwd=ROOT,capture_output=True)
        assert wrong_sheet.returncode and b"Worksheet changed" in wrong_sheet.stderr
        altered["source_sheet"] = "数据 二"
        recipe.write_text(json.dumps(altered), encoding="utf-8")
        xy.to_excel(workbook,index=False,sheet_name="数据 二")
        stale=subprocess.run(recolor[:-1]+[str(root/"stale")],cwd=ROOT,capture_output=True)
        assert stale.returncode and b"Source data changed" in stale.stderr and not (root/"stale").exists()

        # Exercise the advanced renderer with a zero-based sheet index.
        with pd.ExcelWriter(workbook) as writer:
            xy.to_excel(writer, index=False, sheet_name="unused")
            survival_good.to_excel(writer, index=False, sheet_name="selected")
        advanced = json.loads(run("route", workbook, "--sheet", "1", *survival_args,
                                  "--outdir", root/"selected", "--json").stdout)
        rendered = run_argv(advanced["argv"])
        assert rendered.returncode == 0, rendered.stderr
        for name in ("analysis_plan.json", "figure_recipe.json", "data_profile.json"):
            record = json.loads((root/"selected"/name).read_text(encoding="utf-8"))
            assert record["source_sheet"] == 1 and record["source_sha256"], record

        svg=root/"科研图片_α.svg"; svg.write_text('<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="30mm" viewBox="0 0 500 300"><text style="font-family:Arial">Live</text></svg>',encoding="utf-8")
        qa=json.loads(run("qa",svg,"--font","Arial","--json").stdout); assert qa["summary"]["manual_review"]>=1
        assert all(item['path']==str(svg) for item in qa['results'] if item.get('path')), 'UTF-8 paths must survive nested QA subprocess JSON'
        broken=root/"broken.svg"; broken.write_text("<svg>",encoding="utf-8")
        bad=run("qa",broken,"--json",check=False); assert bad.returncode==2 and json.loads(bad.stdout)["results"][0]["status"]=="FAIL"
        unsupported=root/"x.bin"; unsupported.write_bytes(b"x")
        assert json.loads(run("qa",unsupported,"--json",check=False).stdout)["results"][0]["code"]=="UNSUPPORTED_QA_TYPE"

    sample="name type encoding emb sub uni object ID\n----------------------------------------------\nArial TrueType WinAnsi yes no no 10 0\nBadFont Type1 Custom no yes no 11 0\n"
    fonts=sf.parse_pdffonts(sample); assert fonts[0]["emb"]=="yes" and fonts[1]["emb"]=="no"
    print("sci_figures.py behavioral tests passed")
if __name__=="__main__": main()
