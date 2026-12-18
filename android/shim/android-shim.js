// Hompero Studio, Android app: what the Android WebView lacks, on top of the native side (window.HomperoAndroid, Kotlin).
// Loaded as the first script of index.html (added at build time, see app/build.gradle.kts). Gives the page:
//  - navigator.requestMIDIAccess({sysex}) shaped like Web MIDI (USB MIDI through android.media.midi),
//  - window.HomperoBle.connect() -> {input, output, name} (Bluetooth MIDI through Android, see js/ble.js),
//  - saving <a download href="blob:…"> through the Android "save as" picker,
//  - __hompero.back(): the Back key closes an open dialog or menu first.
// Bytes cross the bridge as base64. Messages from the device arrive whole (one SysEx F0…F7 per message).
(function () {
  'use strict';
  var N = typeof window !== 'undefined' ? window.HomperoAndroid : null;
  if (!N) return;

  // ------------------------------------------------------------ bridge calls

  var seq = 0;
  var waiting = new Map();
  function call(method) {
    var args = Array.prototype.slice.call(arguments, 1);
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      waiting.set(id, { resolve: resolve, reject: reject });
      try { N[method].apply(N, [id].concat(args)); } catch (e) { waiting.delete(id); reject(e); }
    });
  }

  function toB64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(text) {
    var s = atob(text), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  // ------------------------------------------------------------ Web MIDI shapes

  var ports = new Map();    // id -> port, every port ever seen (the same object for the same id)
  var accesses = [];        // MIDIAccess objects handed out

  function fire(target, type, extra) {
    var e = new Event(type);
    for (var k in extra) Object.defineProperty(e, k, { value: extra[k], enumerable: true });
    target.dispatchEvent(e);
    var h = target['on' + type];
    if (typeof h === 'function') { try { h.call(target, e); } catch (err) { setTimeout(function () { throw err; }); } }
  }

  class MIDIPort extends EventTarget {
    constructor(d) {
      super();
      this.id = d.id; this.name = d.name; this.manufacturer = d.manufacturer || ''; this.type = d.type; this.version = '';
      this.state = 'connected'; this.connection = 'closed';
      this.onstatechange = null;
    }
    open() {
      var port = this;
      if (port.state === 'disconnected') return Promise.reject(new DOMException('The MIDI device is gone.', 'InvalidStateError'));
      if (port.connection === 'open') return Promise.resolve(port);
      port._opening = port._opening || call('open', port.id).then(function () {
        port._opening = null;
        if (port.connection !== 'open') { port.connection = 'open'; changed(port); }
        return port;
      }, function (e) { port._opening = null; throw new DOMException(e.message, 'InvalidAccessError'); });
      return port._opening;
    }
    close() {
      var port = this;
      if (port.connection === 'closed') return Promise.resolve(port);
      return call('close', port.id).then(function () {
        if (port.connection !== 'closed') { port.connection = 'closed'; changed(port); }
        return port;
      });
    }
  }

  class MIDIInput extends MIDIPort {
    constructor(d) { super(d); this._onmsg = null; }
    get onmidimessage() { return this._onmsg; }
    set onmidimessage(f) { this._onmsg = typeof f === 'function' ? f : null; if (this._onmsg) this.open().catch(function () {}); } // Web MIDI: setting it opens the port
  }

  class MIDIOutput extends MIDIPort {
    send(data) {
      if (this.state === 'disconnected') throw new DOMException('The MIDI device is gone.', 'InvalidStateError');
      var bytes = data instanceof Uint8Array ? data : null;
      if (!bytes) {
        for (var i = 0; i < data.length; i++) if (!(data[i] >= 0 && data[i] <= 255 && data[i] === Math.floor(data[i]))) throw new TypeError('MIDI data must be bytes (0-255).');
        bytes = Uint8Array.from(data);
      }
      if (this.connection !== 'open') this.open().catch(function () {}); // Web MIDI opens on send; native keeps the order
      N.send(this.id, toB64(bytes));
    }
    clear() {}
  }

  class MIDIAccess extends EventTarget {
    constructor() { super(); this.inputs = new Map(); this.outputs = new Map(); this.sysexEnabled = true; this.onstatechange = null; }
  }

  function portFor(d) {
    var p = ports.get(d.id);
    if (!p) { p = d.type === 'input' ? new MIDIInput(d) : new MIDIOutput(d); ports.set(d.id, p); }
    return p;
  }
  function mapOf(access, p) { return p.type === 'input' ? access.inputs : access.outputs; }
  function changed(p) {
    fire(p, 'statechange', { port: p });
    accesses.forEach(function (a) { fire(a, 'statechange', { port: p }); });
  }

  /** The native list of ports changed (a device was plugged in or out). */
  function setPorts(list) {
    var seen = new Set();
    list.forEach(function (d) {
      seen.add(d.id);
      var known = ports.has(d.id), p = portFor(d);
      var again = p.state !== 'connected';
      p.state = 'connected';
      accesses.forEach(function (a) { mapOf(a, p).set(p.id, p); });
      if (!known || again) changed(p);
    });
    ports.forEach(function (p) {
      if (seen.has(p.id) || p.state === 'disconnected') return;
      p.state = 'disconnected'; p.connection = 'closed';
      accesses.forEach(function (a) { mapOf(a, p).delete(p.id); });
      changed(p);
    });
  }

  function requestMIDIAccess() {
    if (!N.hasMidi()) return Promise.reject(new DOMException('This Android device has no MIDI support.', 'NotSupportedError'));
    var a = new MIDIAccess();
    var list;
    try { list = JSON.parse(N.ports()); } catch (e) { return Promise.reject(e); }
    setPorts(list);
    accesses.push(a);
    ports.forEach(function (p) { if (p.state === 'connected') mapOf(a, p).set(p.id, p); });
    return Promise.resolve(a);
  }
  var nav = typeof Navigator !== 'undefined' ? Navigator.prototype : navigator;
  Object.defineProperty(nav, 'requestMIDIAccess', { value: requestMIDIAccess, configurable: true, writable: true });

  // ------------------------------------------------------------ Bluetooth MIDI (js/ble.js uses it when present)

  window.HomperoBle = {
    connect: function () {
      return call('bleConnect').then(function (r) {
        var input = portFor(r.input), output = portFor(r.output);
        [input, output].forEach(function (p) { p.state = 'connected'; accesses.forEach(function (a) { mapOf(a, p).set(p.id, p); }); });
        return { input: input, output: output, name: r.name || input.name };
      });
    },
  };

  // ------------------------------------------------------------ native -> page

  window.__hompero = {
    done: function (id, error, value) {
      var w = waiting.get(id);
      if (!w) return;
      waiting.delete(id);
      if (error != null) w.reject(new Error(error)); else w.resolve(value);
    },
    ports: setPorts,
    midi: function (id, list) {
      var p = ports.get(id);
      if (!p || p.type !== 'input') return;
      list.forEach(function (m) {
        var e = new Event('midimessage');
        Object.defineProperty(e, 'data', { value: fromB64(m), enumerable: true });
        p.dispatchEvent(e);
        if (p._onmsg) { try { p._onmsg.call(p, e); } catch (err) { setTimeout(function () { throw err; }); } }
      });
    },
    /** Back key: closes the top dialog or the open menu; false = nothing was open. */
    back: function () {
      if (typeof document === 'undefined') return false;
      var open = document.querySelectorAll('dialog[open]');
      if (open.length) { open[open.length - 1].close(); return true; }
      var pop = null;
      try { pop = document.querySelector(':popover-open'); } catch (e) { pop = null; }
      if (pop) { pop.hidePopover(); return true; }
      return false;
    },
    save: save,
  };

  // ------------------------------------------------------------ saving files (<a download href="blob:…">)

  function readB64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { var s = String(r.result); resolve(s.slice(s.indexOf(',') + 1)); };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(blob);
    });
  }
  function save(href, name) {
    return fetch(href).then(function (r) { return r.blob(); }).then(function (blob) {
      return readB64(blob).then(function (b64) { return call('save', name, blob.type || '', b64); });
    }).catch(function (e) { if (e && e.message !== 'cancelled') console.error('Saving ' + name + ' failed: ' + (e && e.message)); });
  }
  function saveAnchor(a) {
    var name = a.getAttribute && a.getAttribute('download');
    if (name == null) return false;
    var href = a.href || '';
    if (!/^(blob|data):/.test(href)) return false; // ordinary links: the WebView handles them
    save(href, name || 'download');
    return true;
  }
  if (typeof HTMLAnchorElement !== 'undefined') {
    var click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (!saveAnchor(this)) click.call(this); }; // anchors not in the page (a.click())
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
      if (a && saveAnchor(a)) e.preventDefault();
    }, true);
  }
})();
