"""BLE-MIDI characteristic of the Stage <-> stdio, one hex packet per line both ways (used by port.mjs --ble).
No filtering here: the app's own guards (ReadOnlyDevice) decide what is sent."""
import asyncio, sys
from bleak import BleakScanner, BleakClient
CH = '7772e5db-3868-4112-a1a9-f2669d106bf3'
async def main():
    dev = await BleakScanner.find_device_by_filter(lambda d, a: (a.local_name or d.name or '').startswith('Ampero'), timeout=20)
    if not dev: print('no Ampero over Bluetooth: switch Bluetooth > CONTROL on', file=sys.stderr); sys.exit(2)
    async with BleakClient(dev, timeout=20) as c:
        await c.start_notify(CH, lambda _h, d: print('p' + d.hex(), flush=True))
        print('ready', flush=True)
        loop = asyncio.get_running_loop()
        while True:
            line = await loop.run_in_executor(None, sys.stdin.readline)
            if not line: break
            await c.write_gatt_char(CH, bytes.fromhex(line.strip()), response=False)
asyncio.run(main())
