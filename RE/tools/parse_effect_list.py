"""Hotone effect list PDF (V1.7.0) -> RE/analysis/effects/hotone_effect_list_raw.json: title, Hotone's description, parameters, matched app names.
The text is Hotone's: for reading only. The app uses our own descriptions (app/data/effect_info.json)."""
from pypdf import PdfReader
import json, re, subprocess, difflib
r = PdfReader('RE/refs/manual/Ampero_II_Stage_Effect_List_EN_V1.7.0.pdf')
entries = []
def blocks(lines):
    out = []
    for l in sorted(lines, key=lambda l: -l[1]):
        if out and out[-1][-1][1] - l[1] <= 30: out[-1].append(l)
        else: out.append([l])
    return out
for pi, pg in enumerate(r.pages):
    if pi < 2: continue
    L = []
    def v(t, cm, tm, fd, fs):
        t = t.replace('®', '').replace('™', '').replace('�', '')
        if t.strip(): L.append((tm[4] * cm[0] + cm[4], tm[5] * cm[3] + cm[5], fs * tm[0] * cm[0], t.strip()))
    pg.extract_text(visitor_text=v)
    body = [l for l in L if l[2] < 23 and 120 < l[1] < 1460 and not l[3].startswith('*The manufacturers') and 'trademarks were used' not in l[3]]
    heads = [l for l in L if l[2] >= 23 and 60 < l[1] < 1460]
    T = blocks([l for l in body if l[0] < 235]); D = blocks([l for l in body if 235 <= l[0] < 600]); P = blocks([l for l in body if l[0] >= 600])
    here = []
    for tb in T:
        y = sum(l[1] for l in tb) / len(tb)
        e = {'page': pi + 1, 'y': y, 'title': ' '.join(l[3] for l in tb), 'heads': [h[3] for h in heads if h[1] > tb[0][1]], 'desc': '', 'params': ''}
        here.append(e); entries.append(e)
    for kind, B in (('desc', D), ('params', P)):
        for b in B:
            if not here: continue
            y = sum(l[1] for l in b) / len(b)
            e = min(here, key=lambda e: abs(e['y'] - y)); e[kind] += (' ' if e[kind] else '') + ' '.join(l[3] for l in b)
for e in entries:
    m = re.search(r'\((Mono|Stereo)[^)]*\)', e['title']); e['io'] = m and m.group(0)[1:-1]
    e['title'] = re.sub(r'\s*\((Mono|Stereo)[^)]*\)\s*', ' ', e['title']).strip()
    e['desc'] = re.sub(r'(\w)- (\w)', r'\1\2', e['desc']); del e['y']
names = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import {readFileSync as r} from 'node:fs';import * as L from './app/js/library.js';L.setLibrary(JSON.parse(r('app/data/library.json')));console.log(JSON.stringify(L.allEffects().map(e=>[e.name,e.category])))"], capture_output=True, text=True).stdout)
key = lambda s: re.sub(r'[^a-z0-9+]', '', s.lower())
by = {}
for n, c in names: by.setdefault(key(n), []).append([n, c])
for e in entries: e['app'] = by.get(key(e['title']), [])
miss = [e['title'] for e in entries if not e['app']]
known = {key(e['title']) for e in entries}
nodesc = sorted({n for n, c in names if key(n) not in known and c < 12})
json.dump(entries, open('RE/analysis/effects/hotone_effect_list_raw.json', 'w', encoding='utf8'), indent=1, ensure_ascii=False)
print(len(entries), 'entries;', len(miss), 'titles not in the app:', miss[:60]); print(len(nodesc), 'app effects without entry:', nodesc[:80])
for t in miss[:40]: print('  ', t, '->', difflib.get_close_matches(key(t), list(by), 2, 0.7))
