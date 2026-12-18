"""specs/*.json -> app/data/effect_info.json: per effect name {basedOn, about, tip, pic: "fx/<key>" | "amp/<model>" | "cab/<model>" | ...}."""
import json, glob, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
out, pics = {}, {}
for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'specs', '*.json'))):
    d = json.load(open(f, encoding='utf8'))
    for k, v in d.get('pics', {}).items():
        kind = v.get('kind')
        pics[k] = None if v.get('enclosure') == 'none' else f"amp/{v['model']}" if kind == 'amp' else f"cab/{v['model']}" if kind == 'cab' else f"spk/{v.get('model')}" if kind == 'speaker' else f"aco/{v.get('body')}" if kind == 'acoustic' else f"fx/{k}"
    for n, e in d['effects'].items():
        out[n] = {k: e[k] for k in ('basedOn', 'about', 'tip') if e.get(k)} | {'pic': pics.get(e.get('pic'))}
have = {os.path.relpath(p, os.path.join(ROOT, 'app', 'img')).replace('\\', '/')[:-5] for p in glob.glob(os.path.join(ROOT, 'app', 'img', '*', '*.webp'))}
for e in out.values():
    if e['pic'] not in have: e.pop('pic')
json.dump(out, open(os.path.join(ROOT, 'app', 'data', 'effect_info.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'effects,', sum('pic' in e for e in out.values()), 'with a picture')
