"""Bundle unchanged Tabler SVG contours from the verified local MIT subset."""
import hashlib
import json
import re
from pathlib import Path
import xml.etree.ElementTree as ET
root = Path(__file__).resolve().parents[1]
base = root / "vendor" / "tabler"
manifest = json.loads((base / "manifest.json").read_text())
aliases = json.loads((base / "map.json").read_text())
draw = {}
for name in sorted(set(aliases.values())):
    src = (base / (name + ".svg")).read_bytes()
    assert hashlib.sha256(src).hexdigest() == manifest["sha256"][name], name
    svg = ET.fromstring(src)
    assert svg.attrib["viewBox"] == "0 0 24 24" and svg.attrib["stroke-linecap"] == "round", name
    tags = []
    for el in svg:
        tag = el.tag.split('}')[-1]
        assert tag in ('path','circle','line','rect','polygon','polyline','ellipse'), (name, tag)
        kv = []
        for k, v in el.attrib.items():
            assert k in ('d','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','width','height','points','fill','stroke','transform'), (name,k)
            assert re.fullmatch(r'[a-zA-Z0-9., ()+\-]+', v), (name,k,v)
            kv.append(f'{k}="{v}"')
        assert not list(el), name
        tags.append(f'<{tag} {" ".join(kv)} />')
    draw[name] = "".join(tags)
(out := root / "dist" / "icons.js").write_text("""'use strict';
// Official Tabler Icons 3.35.0 outline SVGs, MIT, see licenses/tabler.txt.
// The viewport shrinks the art, not the existing click targets; source contours unchanged.
const tabler=""" + json.dumps(draw,separators=(',',':'),ensure_ascii=False) + ";\nconst iconNames=" +
    json.dumps(aliases,separators=(',',':'),ensure_ascii=False) + ";\n" + """
function ic(k,s=18){
    const n=tabler[iconNames[k]]||tabler.square, pad=s<16?1:2;
    return `<svg class="ic" aria-hidden="true" focusable="false" width="${s}" height="${s}" viewBox="${-pad} ${-pad} ${24+2*pad} ${24+2*pad}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${n}</svg>`;
}
function brandMark(){
    return '<svg class="ic" width="23" height="23" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M3 3h6v18H3Zm7 9 6-9h6l-6 9 6 9h-6Z"/></svg>';
}
function btn(cmd,icon,title,cls='',txt='',extra=''){
    title=shortcut(title);
    return `<button type="button" class="btn ${cls}" data-do="${esc(cmd)}" data-tip="${esc(title)}" aria-label="${esc(title)}" ${extra}>${icon?ic(icon):''}${txt?'<span>'+esc(txt)+'</span>':''}</button>`;
}
function opt(v,label,cur){return `<option value="${esc(v)}"${String(v)===String(cur)?' selected':''}>${esc(label)}</option>`;}
""" )
print(out.name, len(draw), "Tabler icons", out.stat().st_size, "bytes")

