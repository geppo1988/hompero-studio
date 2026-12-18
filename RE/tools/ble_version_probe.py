# Read-only probe: FIRMWARE_VERSION GET over BLE, framed like Hotone's Android app. Prints every notification.
import asyncio, time, sys
from bleak import BleakScanner, BleakClient
CH = '7772e5db-3868-4112-a1a9-f2669d106bf3'
def frame(cmd, kind=0x11, ser=1, mod=None):
    stream = cmd.to_bytes(4, 'little') + (0).to_bytes(4, 'little')
    nib = [x for b in stream for x in (b >> 4, b & 15)]
    m = (sum(nib) & 0x7f) if mod is None else mod
    t = len(stream)
    return bytes([0x80, 0x80, 0xF0, 0x21, 0x25, 0x4D, 0x50, ser, 0, m, kind, t & 0x7f, t >> 7, 0, 0, *nib, 0x80, 0xF7])
async def main():
    dev = await BleakScanner.find_device_by_filter(lambda d, a: (a.local_name or d.name or '').startswith('Ampero'), timeout=15)
    print('found', dev and dev.name)
    if not dev: return
    async with BleakClient(dev, timeout=20) as c:
        print('mtu', c.mtu_size)
        for s in c.services:
            for ch in s.characteristics: print(' char', ch.uuid, ch.properties)
        t0 = time.time(); got = []
        def on(_h, d):
            got.append(d); print(f'   <- {d[:16].hex(" ")}...', flush=True)
        await c.start_notify(CH, on)
        await asyncio.sleep(0.5)
        def split(f, n=20):  # standard BLE-MIDI continuation: header byte + data
            body = f[2:]; out = [bytes([0x80, 0x80]) + body[:n-2]]; body = body[n-2:]
            while body: out.append(bytes([0x80]) + body[:n-1]); body = body[n-1:]
            return out
        variants = [('ser 0, one write, no resp', dict(ser=0), False, False), ('ser 5, one write, no resp', dict(ser=5), False, False),
                    ('ser 6, 20-byte packets, no resp', dict(ser=6), False, True), ('ser 0, 20-byte packets, no resp', dict(ser=0), False, True)]
        for name, kw, resp, sp in variants:
            n0 = len(got); f = frame(0x03000005, **kw)
            print(f'-> [{name}]', flush=True)
            for p in (split(f) if sp else [f]):
                await c.write_gatt_char(CH, p, response=resp); await asyncio.sleep(0.01)
            await asyncio.sleep(2.5)
            print('   answers:', len(got) - n0, flush=True)
        print('notifications:', len(got))
asyncio.run(main())
