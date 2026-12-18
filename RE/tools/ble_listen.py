"""Listens to the Stage over Bluetooth MIDI and prints every notification. Sends nothing.
   python ble_listen.py [seconds]   (needs bleak; Bluetooth > CONTROL on at the pedal)
Press footswitches / turn knobs on the pedal while it runs: anything printed means the BLE link carries data."""
import asyncio, sys, time
from bleak import BleakScanner, BleakClient
CH = '7772e5db-3868-4112-a1a9-f2669d106bf3'
async def main(secs):
    dev = await BleakScanner.find_device_by_filter(lambda d, a: (a.local_name or d.name or '').startswith('Ampero'), timeout=15)
    if not dev: print('no Ampero found: switch Bluetooth > CONTROL on'); return
    print('found', dev.name, dev.address)
    async with BleakClient(dev, timeout=20) as c:
        t0 = time.time(); n = 0
        def on(_h, d):
            nonlocal n; n += 1; print(f'{time.time() - t0:7.2f}s  {d.hex(" ")}', flush=True)
        await c.start_notify(CH, on)
        print(f'listening {secs} s, use the pedal now…', flush=True)
        await asyncio.sleep(secs)
        print('notifications:', n)
asyncio.run(main(float(sys.argv[1]) if len(sys.argv) > 1 else 60))
