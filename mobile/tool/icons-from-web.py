# The app draws the same icons as the website. Run after an icon changes there:  python tool/icons-from-web.py
import re
s = open('../web/index.html', encoding='utf8').read()
num = lambda v: f'{float(v):g}'
name = lambda k: ''.join(w.capitalize() if i else w for i, w in enumerate(k.split('-')))
o = "// Web ke icons, wohi shaklein (web/index.html). Haath se na badlein: tool/icons-from-web.py likhta hai.\npart of 'ico.dart';\n\nconst _icons = <String, List<(String, _Kind, double)>>{\n"
for n, body in re.findall(r'<symbol id="i-([\w-]+)"[^>]*>(.*?)</symbol>', s, re.S):
    parts = []
    for tag, attrs in re.findall(r'<(path|circle|rect)\b([^>]*?)/?>', body):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', attrs))
        c = a.get('class', '')
        if tag == 'path':
            d = a['d']
        elif tag == 'circle':
            x, y, r = (float(a[k]) for k in ('cx', 'cy', 'r'))
            d = f'M{num(x-r)} {num(y)}a{num(r)} {num(r)} 0 1 0 {num(2*r)} 0a{num(r)} {num(r)} 0 1 0 {num(-2*r)} 0z'
        else:
            x, y, w, h = (float(a[k]) for k in ('x', 'y', 'width', 'height'))
            r = float(a.get('rx', 0))
            t = f'a{num(r)} {num(r)} 0 0 1 '
            d = f'M{num(x+r)} {num(y)}h{num(w-2*r)}{t}{num(r)} {num(r)}v{num(h-2*r)}{t}{num(-r)} {num(r)}h{num(2*r-w)}{t}{num(-r)} {num(-r)}v{num(2*r-h)}{t}{num(r)} {num(-r)}z'
        kind = 'bare' if 'bare' in c else 'cut' if 'cut-line' in c else 'solid' if 'solid' in c else 'lit' if 'lit' in c else 'line'
        parts.append(f"('{d}', _Kind.{kind}, {a.get('stroke-width', '0')})")
    o += f"  '{name(n)}': [{', '.join(parts)}],\n"
open('lib/look/icons.g.dart', 'w', encoding='utf8', newline='\n').write(o + '};\n')
