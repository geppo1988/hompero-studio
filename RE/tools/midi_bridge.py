"""Bridge between stage_pull.mjs and the Windows MIDI port of the pedal. One hex SysEx per line, both ways.
Only requests pass (byte 8 = 0x11): a set message (0x12) is refused here too, not only in the app.
With the argument --live the edit-buffer commands in LIVE pass. Save (0x05000000) passes only for the
patch number given with --save-to, a whole patch (0x01000001) only for the one given with --write-to;
reset (0x05000006) never does."""
import math, os, queue, struct, sys, threading
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', '..', 'PocketMaster', 'RE', 'tools'))
import winmidi

out = sys.stdout
LIVE = {0x03000001, 0x01040002, 0x01040003, 0x01090004, 0x01090001, 0x01090002, 0x01090007,
        0x01040001, 0x01020001, 0x01030001, 0x01070001, 0x01060002, 0x01060003, *range(0x01050001, 0x01050008), 0x01050009, 0x0105000A} if '--live' in sys.argv else set()
SAVE_TO = int(sys.argv[sys.argv.index('--save-to') + 1]) if '--save-to' in sys.argv else None
# --settings: {command: highest value}, measured on a Stage. The same table as app/js/globals.js.
SETTINGS = {0x10001: 2, 0x10002: 2, 0x10003: 1, 0x10004: 1, 0x10007: 2, 0x10008: 2, 0x10009: 1, 0x1000b: 2, 0x1000c: 1, 0x10010: 3, 0x10011: 3,
            0x20006: 4, 0x70006: 1, 0x80001: 1, 0x80002: 1, 0x80004: 1} if '--settings' in sys.argv else None
def setting_ok(cmd, data, n):
    size = data[8] - 17 # one LZO literal run: payload length
    p = data[9:9 + size]
    if len(p) != size: return False
    if cmd in SETTINGS: return size == 1 and p[0] <= SETTINGS[cmd]
    if cmd in (0x70001, 0x70002): return size == 4 and p[0] < 2 and p[1] == p[3] == 0 and p[2] <= (2 if cmd == 0x70001 else 50)
    if cmd != 0x30002 or size != 8: return False
    i, v = struct.unpack('<If', p)
    return i < 30 and math.isfinite(v) and -12 <= v <= 20000.5
WRITE_TO = {int(x) for x in sys.argv[sys.argv.index('--write-to') + 1].split(',')} if '--write-to' in sys.argv else set()  # one place or a list: 293,294
next_part = None  # (offset, total) of the frame that must follow in an accepted whole-patch transfer
def allowed(b):
    global next_part
    if len(b) < 10: return False
    if b[8] == 0x11: return True
    if b[8] != 0x12 or len(b) < 22: return False
    off, total, n = b[11] | b[12] << 7, b[9] | b[10] << 7, (len(b) - 14) // 2
    if off:
        ok = next_part == (off, total); next_part = (off + n, total) if ok and off + n < total else None
        return ok
    next_part = None
    data = bytes(b[13 + 2 * i] << 4 | b[14 + 2 * i] for i in range((len(b) - 14) // 2))
    cmd = int.from_bytes(data[:4], 'little')
    # Save: byte 8 is the LZO literal tag (21 + 17), then the patch number. Only the one given with --save-to.
    if cmd == 0x05000000: return SAVE_TO is not None and data[8] == 38 and int.from_bytes(data[9:13], 'little') == SAVE_TO
    if cmd == 0x01000001:  # long first LZO run (00, length): it starts with the patch number
        ok = data[8] == 0 and data[9] > 0 and int.from_bytes(data[10:14], 'little') in WRITE_TO
        next_part = (n, total) if ok and n < total else None
        return ok
    if SETTINGS is not None and n == total and cmd < 0x100000: return setting_ok(cmd, data, n)
    return cmd in LIVE and n == total
t = winmidi.WinMidiTransport('Ampero II Stage MIDI', 'Ampero II Stage MIDI')
q = queue.Queue()
def reader():
    for line in sys.stdin: q.put(line.strip())
    q.put(None)
threading.Thread(target=reader, daemon=True).start()
print('ready', t.name_in, flush=True)
try:
    while True:
        try:
            line = q.get_nowait()
            if line is None: break
            b = bytes.fromhex(line)
            if not allowed(b): print('refused', line[:60], flush=True); continue
            t.send_sysex(b)
        except queue.Empty: pass
        while (m := t.recv_sysex(0.002)) is not None: out.write(m.hex() + '\n'); out.flush()
finally:
    t.close()
