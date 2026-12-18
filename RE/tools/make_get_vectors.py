"""Write app/test/get_frames.json: the request frames of jpfaria/hotone-ampero-2 (used on a real Stage, V1.7.0)."""
import sys, json, os
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(H, '..', 'refs', 'projects', 'jpfaria_hotone-ampero-2'))
from ampero2 import protocol as P
v = {'scene': P.msg_query_scene(), 'patch0': P.msg_get_patch(0), 'patch138': P.msg_get_patch(138), 'patch299': P.msg_get_patch(299)}
for n in (0, 1, 2, 3, 6, 7, 8, 9, 10): v[f'page{n}'] = P.msg_query_global(n)
for k, h in P.INVENTORY.items(): v['inv_' + k] = P.msg_query_inventory(k)
json.dump({k: b.hex() for k, b in v.items()}, open(os.path.join(H, '..', '..', 'app', 'test', 'get_frames.json'), 'w'), indent=1)
print(list(v), P.INVENTORY)
