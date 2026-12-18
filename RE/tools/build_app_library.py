"""Build app/data/library.json: effect names, parameters, value names and mono / stereo flag (no descriptions).
Sources: dtnprt algorithms.json + jpfaria catalog.json. Both derive from Hotone's editor data (not covered by their MIT licence)."""
import json, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'refs', 'projects')
a = json.load(open(os.path.join(R, 'dtnprt_dtnprt.github.io/ampero/data/algorithms.json'), encoding='utf8'))
c = json.load(open(os.path.join(R, 'jpfaria_hotone-ampero-2/ampero2/catalog.json'), encoding='utf8'))
sig = {str(m['code']): m['signal'] for k in c['categories'] for m in k['models']}
for k, v in a['algs'].items():
    v.pop('x', None)
    if sig.get(k) in ('1', '2'): v['sig'] = int(sig[k])   # 1 mono in / stereo out, 2 stereo in / out
out = {'note': 'Names and ranges from Hotone editor data. Not covered by the MIT licence of this app.', 'categories': a['categories'], 'algs': a['algs']}
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'app', 'data', 'library.json')
json.dump(out, open(p, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(out['algs']), os.path.getsize(p))
for k in (0x06000004, 0x06000005, 0x06000006): print(json.dumps(a['algs'].get(str(k)))[:700])
print([ (v['n'],p.get('o')) for v in a['algs'].values() for p in v['p'] if p['n']=='Side Chain'][:2])
print({k:v['n'] for k,v in a['algs'].items() if v['n'] in ('AI Gate','Squeezer','Green Drive','Black Twin','Marshell 800','Digital Delay HQ','140 Plate HQ','Velvet Verb HQ','Cry Wah','Volume','3D Chorus','Graphic EQ','Voxy 30HW TB','Noble Drive','Ping-Pong','Rotary')}, [ (k,v['n']) for k,v in a['algs'].items() if v['c']==6][:3])
