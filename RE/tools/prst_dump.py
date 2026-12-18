"""Decode Ampero II Stage patches (.prst export or 7705-byte USB image) and print the TLV sections + routing.
usage: python prst_dump.py file [file...]"""
import sys, base64, json, struct

def lzo1x(src):
    out = bytearray(); ip = 0
    def copy(dist, n):
        p = len(out) - dist
        if p < 0: raise ValueError('lookbehind')
        for i in range(n): out.append(out[p + i])
    def ext(base):
        nonlocal ip
        n = 0
        while src[ip] == 0: n += 255; ip += 1
        n += base + src[ip]; ip += 1
        return n
    state = 0
    if src[0] > 17:
        n = src[0] - 17; ip = 1; out += src[ip:ip + n]; ip += n; state = n if n < 4 else 4
    while True:
        t = src[ip]; ip += 1
        if t < 16:
            if state == 0:
                n = t + 3 if t else ext(18)
                out += src[ip:ip + n]; ip += n; state = 4; continue
            h = src[ip]; ip += 1
            if state == 4: copy((h << 2) + (t >> 2) + 2049, 3)
            else: copy((h << 2) + (t >> 2) + 1, 2)
            s = t & 3
        elif t >= 64:
            h = src[ip]; ip += 1; copy((h << 3) + ((t >> 2) & 7) + 1, (t >> 5) + 1); s = t & 3
        elif t >= 32:
            n = (t & 31) + 2 if t & 31 else ext(33)
            d = src[ip] | src[ip + 1] << 8; ip += 2; copy((d >> 2) + 1, n); s = d & 3
        else:
            n = (t & 7) + 2 if t & 7 else ext(9)
            d = src[ip] | src[ip + 1] << 8; ip += 2
            dist = ((t & 8) << 11) + (d >> 2)
            if dist == 0: return bytes(out)
            copy(dist + 16384, n); s = d & 3
        out += src[ip:ip + s]; ip += s; state = s

def load(path):
    b = open(path, 'rb').read()
    if path.endswith('.prst'): return lzo1x(bytes(json.loads(base64.b64decode(b))))
    if path.endswith('.hex'): b = bytes.fromhex(''.join(b.decode().split()))
    if len(b) in (7705, 7701, 7605): return b
    return lzo1x(b)

def sections(raw):
    for start in (0, 4):
        o, r = start, {}
        while o + 8 <= len(raw):
            t, n = struct.unpack_from('<II', raw, o)
            if t > 9 or o + 8 + n > len(raw): break
            r[t] = (o + 8, raw[o + 8:o + 8 + n]); o += 8 + n
        if o == len(raw): return r
    raise ValueError('no TLV chain, len %d' % len(raw))

IN = ['Input', 'FX RTN', 'USB 3/4', 'USB 5/6', 'USB 7/8', 'Chain A', 'None']
OUT = ['All', 'FX SND', 'Chain B', 'None', 'Unbal', 'Bal&Phones']

if __name__ == '__main__':
    for p in sys.argv[1:]:
        try:
            raw = load(p); s = sections(raw)
        except Exception as e:
            print(p.split('/')[-1], 'ERR', repr(e)); continue
        name = s[1][1][4:21].split(b'\0')[0].decode('latin1')
        r = s[6][1]; i1, i2, o1, o2 = struct.unpack_from('<4h', r, 0)
        nz = lambda L, k: L[k] if 0 <= k < len(L) else k
        print(f"{name:17} len={len(raw)} tags={[(t, len(v[1])) for t, v in s.items()]}")
        print('   order', list(s[4][1][:12]), 'cat', list(s[4][1][12:24]))
        print(f"   in A={nz(IN,i1)} B={nz(IN,i2)} | out A={nz(OUT,o1)} B={nz(OUT,o2)} | split={r[456]} mix={r[457]} modes={r[458]},{r[459]}")
        print('   split par', struct.unpack_from('<4f', r, 460), 'mix par', struct.unpack_from('<7f', r, 500))
        print('   inA par', struct.unpack_from('<2f', r, 8 + 16 * max(i1, 0)), 'fs', s[3][1].hex(), 'knob', s[2][1].hex())
