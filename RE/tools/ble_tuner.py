# Sends CC60 (tuner) on, waits, then off, over BLE MIDI to the Stage; prints any notification.
import asyncio, time
from bleak import BleakScanner, BleakClient
CH = '7772e5db-3868-4112-a1a9-f2669d106bf3'
def pkt(*m): return bytes([0x80, 0x80, *m])
async def main():
    dev = await BleakScanner.find_device_by_filter(lambda d, a: (a.local_name or d.name or '').startswith('Ampero'), timeout=15)
    print('found', dev and dev.name)
    if not dev: return
    async with BleakClient(dev, timeout=20) as c:
        t0 = time.time()
        await c.start_notify(CH, lambda _h, d: print(f'{time.time()-t0:6.2f}s notify {d.hex(" ")}', flush=True))
        await asyncio.sleep(1)
        print('TUNER ON (CC60=127, ch1)', flush=True); await c.write_gatt_char(CH, pkt(0xB0, 60, 127), response=False)
        await asyncio.sleep(6)
        print('TUNER OFF', flush=True); await c.write_gatt_char(CH, pkt(0xB0, 60, 0), response=False)
        await asyncio.sleep(2)
asyncio.run(main())
