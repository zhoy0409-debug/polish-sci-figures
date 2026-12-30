"""Editable template registry. Geometry is rendered from tables at each physical size."""
import hashlib
import importlib
import io
import json
from html import escape
from collections import OrderedDict
from pathlib import Path
import pandas as pd
import matplotlib.pyplot as plt
from figure_workbench import style, resolve_palette
from data_family_workbench import _save_bundle, _relative_input
from gallery_fonts import apply_font_fallback
from gallery_layout import apply_layout
from gallery_heatmap import tag_heatmap_colorbars
from gallery_marks import prepare_marks, embed_marks
from gallery_axes import apply_axes, validate_settings, compatible_settings, controls_from_svg, geometry_dimensions, GEOMETRY_FIELDS

MODULES = [importlib.import_module(name) for name in (
    'gallery_workbench', 'gallery_compare', 'gallery_time_composition',
    'gallery_clinical', 'gallery_omics_special', 'gallery_misc',
    'gallery_model_extras','gallery_temporal_extras','gallery_structure_extras','gallery_discovery_summary')]
OWNERS = {key: module for module in MODULES for key in module.CONTRACTS}
CONTRACTS = {key: module.CONTRACTS[key] for key,module in OWNERS.items()}
NOTES = {key: module.NOTES[key] for key,module in OWNERS.items()}
SOURCE_MAP = {source:key for module in MODULES for source,key in getattr(module,'SOURCE_MAP',{}).items()}
SIZES = {'original':(4.8,3.6),'portrait':(3.6,4.8),'wide':(7.2,3.6),
         'spanWide':(9.7667,3.6),'spanThree':(14.7333,3.6),
         'spanTall':(4.8,7.3667),'large':(9.7667,7.3667)}
BASE_GROUPS = [{'composition_ring','composition_waffle'},
               {'correlation_circles','correlation_values'}]
_SVG_CACHE=OrderedDict()
_CACHE_LIMIT=24_000_000

def validate(data,view):
    if view not in OWNERS:raise ValueError('Unknown editable template: '+str(view))
    return OWNERS[view].validate(data,view)

def compatible(data,view):
    """Only explicitly reviewed alternatives; matching column names alone is insufficient."""
    candidates=[view]
    groups=BASE_GROUPS+[g for m in MODULES for g in getattr(m,'COMPATIBLE_GROUPS',[])]
    for group in groups:
        if view in group:
            for key in sorted(group):
                if key not in candidates and key in OWNERS:
                    try:validate(data,key)
                    except (ValueError,TypeError,KeyError):continue
                    candidates.append(key)
    return candidates

COLORS=['#3f6da3','#c95770','#93accb','#69758b','#b68b56','#9c83a2','#263b58','#d2b6bb']

def colors_for(palette='zhoy_muted',colors_text=None):
    return COLORS if palette=='zhoy_muted' and not colors_text else resolve_palette(palette,colors_text,8)

def set_contrast(data,view,recipe):
    """Keep normalized fields, record identities and the displayed condition names distinct."""
    labels=recipe.get('pair_labels')
    groups=recipe.get('group_order')
    fields=CONTRACTS[view][3].split()
    if 'unit' in fields and 'unit' in data:
        from table_input import check_unit_spelling
        check_unit_spelling(data['unit'])
    for names in (labels,groups):
        if names is None:continue
        if (not isinstance(names,list) or not 2<=len(names)<=6 or
            not all(isinstance(v,str) and v.strip() and len(v)<=120 and not any(ord(c)<32 for c in v) for v in names)
            or len(names)!=len(set(names))):
            raise ValueError('Review the distinct names and order of the two conditions or groups.')
    if labels is not None:
        if fields!=['unit','before','after'] or len(labels)!=2:
            raise ValueError('The paired conditions do not match this table.')
        data.attrs['pair_labels']=list(labels)
    if groups is not None:
        if fields!=['group','unit','value'] or set(groups)!=set(data['group'].astype(str)):
            raise ValueError('组别与已确认的顺序不符，请重新核对参照组。 Review the group labels and reference before updating.')
        data.attrs['group_order']=list(groups)

def recipe_colors(recipe):
    palette=recipe.get('palette','zhoy_muted')
    colors=recipe.get('colors')
    # New Discovery comparisons must use the same series palette as the estimation view.
    if recipe.get('group_order'):
        return resolve_palette(palette,colors,8)
    return colors_for(palette,colors)

def render(data,view,colors=None,figsize=(4.8,3.6),axes=None):
    colors=COLORS if colors is None else colors
    with plt.rc_context():
        apply_font_fallback()
        fig=OWNERS[view].render(data,view,colors=colors,figsize=figsize)
        try:
            apply_axes(fig,view,axes)
            apply_layout(fig,view)
        except Exception:
            plt.close(fig)
            raise
        return tag_heatmap_colorbars(fig)

def svg_at_size(data,view,colors,font,dimensions,axes=None):
    axes=validate_settings(view,axes)
    labels=[data.attrs.get(k) for k in ('pair_labels','group_order')]
    signature=hashlib.sha256((data.to_csv(index=False)+json.dumps([view,colors,font,dimensions,axes,labels],sort_keys=True)).encode()).hexdigest()
    if signature in _SVG_CACHE:
        _SVG_CACHE.move_to_end(signature);return _SVG_CACHE[signature]
    with plt.rc_context():
        apply_font_fallback(font)
        fig=render(data,view,colors,dimensions,axes=axes)
    try:
        output=io.StringIO()
        prepare_marks(fig)
        with plt.rc_context({'svg.fonttype':'none'}):
            fig.savefig(output,format='svg',metadata={'Date':None})
        metadata=escape(json.dumps(fig._studio_axis_controls,ensure_ascii=False,allow_nan=False))
        series_colors=escape(json.dumps(list(COLORS if colors is None else colors),ensure_ascii=False,allow_nan=False))
        text=output.getvalue().replace('</svg>',f'<metadata id="studio-axis-controls">{metadata}</metadata>\n<metadata id="studio-series-colors">{series_colors}</metadata>\n</svg>')
        raw=embed_marks(text,fig).encode('utf-8')
    finally:plt.close(fig)
    _SVG_CACHE[signature]=raw
    while sum(map(len,_SVG_CACHE.values()))>_CACHE_LIMIT:_SVG_CACHE.popitem(last=False)
    return raw

def read_gallery_table(input_path,view):
    # Use the same lexical IDs for the initial plot, size variants and redraws.
    from table_input import gallery_frame
    return gallery_frame(input_path,CONTRACTS[view])


def generate(input_path,outdir,view,palette='zhoy_muted',colors_text=None,font='Arial',axes=None,*,pair_labels=None,group_order=None):
    style(font);data=read_gallery_table(input_path,view)
    contrast={k:v for k,v in [('pair_labels',pair_labels),('group_order',group_order)] if v is not None}
    set_contrast(data,view,contrast)
    colors=recipe_colors(dict(contrast,palette=palette,colors=colors_text))
    axes=validate_settings(view,axes)
    keys=[key for key in compatible(data,view) if compatible_settings(view,key,axes)]
    destination=Path(outdir);destination.mkdir(parents=True,exist_ok=True)
    active_controls=None
    for key in keys:
        raw=svg_at_size(data,key,colors,font,geometry_dimensions(axes,SIZES['original']),axes=axes)
        (destination/(key+'.svg')).write_bytes(raw)
        if key==view:active_controls=controls_from_svg(raw)
    recipe={'family':'gallery','input':_relative_input(Path(input_path),Path(outdir)),
            'palette':palette,'colors':colors_text,'font':font,'parameters':{'view':view}}
    if axes:recipe['axis_settings']=axes
    analysis={'family':'gallery','view':view,'input_contract':CONTRACTS[view][3].split(),
              'description':NOTES[view][1],'source_sha256':hashlib.sha256(Path(input_path).read_bytes()).hexdigest(),
              'inference':'Uses observations or explicitly supplied model results according to the template contract.'}
    recipe.update(contrast)
    analysis.update(contrast)
    if pair_labels is not None:
        analysis['contrast']=pair_labels[1]+' − '+pair_labels[0]
        analysis['description']='Paired measurements, one row per unit. Difference = '+analysis['contrast']+'.'
    analysis['axis_controls']=active_controls
    for name,value in [('figure_recipe.json',recipe),('analysis_plan.json',analysis),('data_profile.json',{})]:
        (destination/name).write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
    return [destination/(key+'.svg') for key in keys]

def render_sizes(data,view,colors=None,font='Arial',axes=None):
    style(font)
    # A user-specified physical plotting frame has one exact geometry. Generic
    # responsive variants must not silently override it or stretch its typography.
    if axes and any(key in axes for key in GEOMETRY_FIELDS):return
    # Other chart types are switched at their original size; only the active view
    # needs all responsive geometries. This keeps data edits responsive.
    for size,dimensions in SIZES.items():
        if size=='original':continue
        yield view,size,svg_at_size(data,view,colors,font,dimensions,axes=axes)
