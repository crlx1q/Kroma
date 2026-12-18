"""Build the dependency-free offline edition with Python 3.10+.

Usage: python tools/portable.py. The output is both a page and the template
for the downloadable, one-page prototype generated in the editor.
"""
import base64
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'


def binary(path):
    return base64.b64encode(path.read_bytes()).decode('ascii')


def literal(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')


def script(m):
    code = (dist / m[1]).read_text(encoding='utf-8')
    if '</script' in code.lower():
        raise ValueError(f'Unsafe inline script delimiter in {m[1]}')
    return '<script>\n' + code + '\n</script>'


html = (dist / 'index.html').read_text(encoding='utf-8')
css = (dist / 'app.css').read_text(encoding='utf-8')
fonts = {}
for path in sorted((dist / 'fonts').glob('inter-*.woff2')):
    variant = path.stem.removeprefix('inter-')
    fonts[variant] = 'data:font/woff2;base64,' + binary(path)
    css = css.replace('./fonts/' + path.name, fonts[variant])
notices = '\n\n'.join((dist / 'licenses' / (name+'.txt')).read_text(encoding='utf-8')
                      for name in ['NOTICE', 'liquid-glass', 'inter', 'tabler', 'rust'])
data = '\n'.join([
    '<script id="kromaProject" type="application/octet-stream"></script>',
    '<script>',
    'window.KROMA_PACKED=' + literal(binary(dist / 'kroma.wasm')) + ';',
    'window.KROMA_FONTS=' + literal(fonts) + ';',
    'window.KROMA_LICENSES=' + literal(notices) + ';',
    '</script>', '',
])
html = html.replace('<link rel="stylesheet" href="app.css">', '<style>\n'+css+'\n</style>')
html = html.replace('<script src="kernel.js">', data+'<script src="kernel.js">')
html = re.sub(r'<script src="([a-zA-Z]+\.js)"></script>', script, html)
assert '<script src=' not in html and 'url("./fonts' not in html
out = dist / 'Kroma.html'
out.write_text(html, encoding='utf-8', newline='\n')
print('Built', out.name, out.stat().st_size, 'bytes')

