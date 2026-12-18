package io.github.hompero.studio

import android.content.Context
import android.media.midi.MidiDevice
import android.media.midi.MidiDeviceInfo
import android.media.midi.MidiInputPort
import android.media.midi.MidiManager
import android.media.midi.MidiOutputPort
import android.media.midi.MidiReceiver
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.util.Base64
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Android MIDI (android.media.midi) for the page's Web MIDI shim. USB MIDI class devices and Bluetooth MIDI devices opened
 * by [BleConnector] all show up here. Port ids: "<deviceId>:i:<n>" = a Web MIDI input (the device's output port n),
 * "<deviceId>:o:<n>" = a Web MIDI output (the device's input port n). Opening, closing and sending run one after another
 * on one worker thread, so the order of the page's calls is kept. Messages from the device go to the page whole
 * ([MidiMessageAssembler]), base64, in batches.
 */
class MidiBridge(context: Context, private val js: (() -> String?) -> Unit) {
    val manager: MidiManager? =
        if (context.packageManager.hasSystemFeature("android.software.midi")) context.getSystemService(MidiManager::class.java) else null

    private val callbacks = HandlerThread("midi-callbacks").apply { start() }
    val callbackHandler = Handler(callbacks.looper)
    private val worker = Executors.newSingleThreadExecutor { r -> Thread(r, "midi-worker") }

    private class Open(val device: MidiDevice) {
        val toDevice = HashMap<Int, MidiInputPort>()          // Web MIDI outputs
        val fromDevice = HashMap<Int, MidiOutputPort>()       // Web MIDI inputs
        val receivers = HashMap<Int, MidiReceiver>()
        fun empty() = toDevice.isEmpty() && fromDevice.isEmpty()
    }

    private val known = LinkedHashMap<Int, MidiDeviceInfo>() // guarded by this
    private val open = HashMap<Int, Open>()                  // worker thread only

    private val deviceCallback = object : MidiManager.DeviceCallback() {
        override fun onDeviceAdded(device: MidiDeviceInfo) { synchronized(this@MidiBridge) { known[device.id] = device }; pushPorts() }
        override fun onDeviceRemoved(device: MidiDeviceInfo) {
            synchronized(this@MidiBridge) { known.remove(device.id) }
            worker.execute { open.remove(device.id)?.let { closeAll(it) } }
            pushPorts()
        }
    }

    init {
        manager?.let { m ->
            synchronized(this) { devices(m).forEach { known[it.id] = it } }
            if (Build.VERSION.SDK_INT >= 33) m.registerDeviceCallback(MidiManager.TRANSPORT_MIDI_BYTE_STREAM, { callbackHandler.post(it) }, deviceCallback)
            else @Suppress("DEPRECATION") m.registerDeviceCallback(deviceCallback, callbackHandler)
        }
    }

    @Suppress("DEPRECATION")
    private fun devices(m: MidiManager): Collection<MidiDeviceInfo> =
        if (Build.VERSION.SDK_INT >= 33) m.getDevicesForTransport(MidiManager.TRANSPORT_MIDI_BYTE_STREAM) else m.devices.toList()

    fun release() {
        manager?.unregisterDeviceCallback(deviceCallback)
        worker.execute { open.values.forEach { closeAll(it) }; open.clear() }
        worker.shutdown()
        callbacks.quitSafely()
    }

    // ------------------------------------------------------------------ ports as JSON for the page

    fun deviceName(info: MidiDeviceInfo): String {
        val p = info.properties
        val name = p.getString(MidiDeviceInfo.PROPERTY_NAME)?.trim().orEmpty()
        val product = p.getString(MidiDeviceInfo.PROPERTY_PRODUCT)?.trim().orEmpty()
        val maker = p.getString(MidiDeviceInfo.PROPERTY_MANUFACTURER)?.trim().orEmpty()
        var base = name.ifEmpty { listOf(maker, product).filter { it.isNotEmpty() }.joinToString(" ") }
        if (product.isNotEmpty() && !base.contains(product, ignoreCase = true)) base = "$base $product".trim()
        return base.ifEmpty { "MIDI device ${info.id}" }
    }

    /** All ports: [{id, name, manufacturer, type: "input"|"output"}]. */
    fun portsJson(): String {
        val list = JSONArray()
        val infos = synchronized(this) { known.values.toList() }
        for (info in infos) portsOf(info).forEach { list.put(it) }
        return list.toString()
    }

    fun portsOf(info: MidiDeviceInfo): List<JSONObject> {
        val base = deviceName(info)
        val maker = info.properties.getString(MidiDeviceInfo.PROPERTY_MANUFACTURER).orEmpty()
        val out = ArrayList<JSONObject>()
        for (dir in listOf(MidiDeviceInfo.PortInfo.TYPE_OUTPUT, MidiDeviceInfo.PortInfo.TYPE_INPUT)) {
            val ports = info.ports.filter { it.type == dir }
            for (pi in ports) {
                val portName = pi.name?.trim().orEmpty()
                val label = when {
                    ports.size == 1 -> base
                    portName.isNotEmpty() && !base.contains(portName, ignoreCase = true) -> "$base $portName"
                    else -> "$base ${pi.portNumber + 1}"
                }
                val web = if (dir == MidiDeviceInfo.PortInfo.TYPE_OUTPUT) "input" else "output"
                out.add(JSONObject().put("id", "${info.id}:${web[0]}:${pi.portNumber}").put("name", label).put("manufacturer", maker).put("type", web))
            }
        }
        return out
    }

    private fun pushPorts() = js { "window.__hompero&&__hompero.ports(${portsJson()})" }

    // ------------------------------------------------------------------ open / close / send (worker thread)

    private class PortId(val device: Int, val toPage: Boolean, val number: Int)

    private fun parse(id: String): PortId {
        val p = id.split(':')
        require(p.size == 3 && (p[1] == "i" || p[1] == "o")) { "Unknown MIDI port $id." }
        return PortId(p[0].toInt(), p[1] == "i", p[2].toInt())
    }

    /** Called by [BleConnector] with a device it opened itself (so the port opening below finds it). */
    fun adopt(device: MidiDevice) {
        val info = device.info
        synchronized(this) { known[info.id] = info }
        worker.execute { if (!open.containsKey(info.id)) open[info.id] = Open(device) else runCatching { device.close() } }
    }

    private fun device(id: Int): Open {
        open[id]?.let { return it }
        val m = manager ?: error("This Android device has no MIDI support.")
        val info = synchronized(this) { known[id] } ?: error("The MIDI device is gone. Connect it again.")
        val latch = CountDownLatch(1)
        var got: MidiDevice? = null
        m.openDevice(info, { d -> got = d; latch.countDown() }, callbackHandler)
        if (!latch.await(10, TimeUnit.SECONDS) || got == null) error("Android could not open the MIDI device ${deviceName(info)}.")
        return Open(got!!).also { open[id] = it }
    }

    fun openPort(portId: String, done: (String?) -> Unit) = worker.execute {
        done(runCatching { openNow(portId) }.exceptionOrNull()?.let { it.message ?: it.toString() })
    }

    private fun openNow(portId: String) {
        val id = parse(portId)
        val o = device(id.device)
        if (id.toPage) {
            if (o.fromDevice.containsKey(id.number)) return
            val port = o.device.openOutputPort(id.number) ?: error("The MIDI port is in use by another app. Close the other app and try again.")
            val receiver = PageReceiver(portId)
            port.connect(receiver)
            o.fromDevice[id.number] = port; o.receivers[id.number] = receiver
        } else {
            if (o.toDevice.containsKey(id.number)) return
            o.toDevice[id.number] = o.device.openInputPort(id.number) ?: error("The MIDI port is in use by another app. Close the other app and try again.")
        }
    }

    fun closePort(portId: String, done: () -> Unit) = worker.execute {
        runCatching {
            val id = parse(portId)
            val o = open[id.device]
            if (o != null) {
                if (id.toPage) {
                    o.fromDevice.remove(id.number)?.let { p -> o.receivers.remove(id.number)?.let { p.disconnect(it) }; p.close() }
                } else o.toDevice.remove(id.number)?.close()
                if (o.empty()) { open.remove(id.device); runCatching { o.device.close() } }
            }
        }.onFailure { Log.w(TAG, "close $portId", it) }
        done()
    }

    fun send(portId: String, base64: String) {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        worker.execute {
            try {
                val id = parse(portId)
                if (id.toPage) return@execute
                var port = open[id.device]?.toDevice?.get(id.number)
                if (port == null) { openNow(portId); port = open[id.device]?.toDevice?.get(id.number) } // Web MIDI opens on send
                port?.send(bytes, 0, bytes.size) // MidiReceiver.send splits by the port's maximum message size
            } catch (e: Exception) {
                Log.w(TAG, "send $portId", e)
            }
        }
    }

    private fun closeAll(o: Open) {
        o.fromDevice.forEach { (n, p) -> runCatching { o.receivers[n]?.let { p.disconnect(it) }; p.close() } }
        o.toDevice.values.forEach { runCatching { it.close() } }
        runCatching { o.device.close() }
    }

    // ------------------------------------------------------------------ device -> page

    private inner class PageReceiver(private val portId: String) : MidiReceiver() {
        private val batch = ArrayList<String>()
        private var scheduled = false
        private val assembler = MidiMessageAssembler { m ->
            synchronized(batch) { batch.add(Base64.encodeToString(m, Base64.NO_WRAP)) }
        }

        override fun onSend(msg: ByteArray, offset: Int, count: Int, timestamp: Long) {
            assembler.feed(msg, offset, count)
            synchronized(batch) {
                if (batch.isEmpty() || scheduled) return
                scheduled = true
            }
            js(::drain) // one JS call for everything that arrived until the UI thread runs it
        }

        /** The JS call for everything collected so far (runs on the UI thread). */
        private fun drain(): String? = synchronized(batch) {
            scheduled = false
            if (batch.isEmpty()) null else "window.__hompero&&__hompero.midi(${JSONObject.quote(portId)},${JSONArray(batch)})".also { batch.clear() }
        }
    }

    companion object { const val TAG = "HomperoMidi" }
}
