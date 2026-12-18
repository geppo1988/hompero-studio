package io.github.hompero.studio

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.util.TypedValue
import android.widget.ArrayAdapter
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.ProgressBar
import android.widget.TextView
import org.json.JSONObject

/**
 * window.HomperoBle.connect() on the native side: permissions, Bluetooth on, a BLE scan for the MIDI service shown in a
 * small chooser, then Android's own Bluetooth MIDI (MidiManager.openBluetoothDevice). The device then has ordinary MIDI
 * ports in [MidiBridge]. Everything here runs on the UI thread.
 */
@SuppressLint("MissingPermission") // checked in hasPermissions() before any Bluetooth call
class BleConnector(private val activity: MainActivity, private val midi: MidiBridge) {
    private val ui = Handler(Looper.getMainLooper())
    private var done: ((Result<JSONObject>) -> Unit)? = null
    private var scanner: ScanCallback? = null

    fun connect(result: (Result<JSONObject>) -> Unit) {
        if (done != null) { result(fail("A Bluetooth search is already open.")); return }
        done = result
        step()
    }

    private fun finish(r: Result<JSONObject>) { val d = done; done = null; d?.invoke(r) }
    private fun fail(text: String) = Result.failure<JSONObject>(Exception(text))

    private val adapter: BluetoothAdapter? get() = activity.getSystemService(BluetoothManager::class.java)?.adapter

    private fun permissions(): Array<String> =
        if (Build.VERSION.SDK_INT >= 31) arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
        else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)

    private fun hasPermissions() = permissions().all { activity.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

    /** Checks one thing after the other; asks Android when something is missing and comes back here. */
    private fun step() {
        if (midi.manager == null) return finish(fail("This Android device has no MIDI support."))
        val a = adapter
        if (a == null || !activity.packageManager.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)) return finish(fail("This Android device has no Bluetooth LE."))
        if (!hasPermissions()) { activity.requestPermissions(permissions(), MainActivity.REQ_BT_PERMISSION); return }
        if (!a.isEnabled) {
            try { activity.startActivityForResult(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), MainActivity.REQ_BT_ENABLE) } catch (e: Exception) {
                finish(fail("Bluetooth is off. Switch it on and try again."))
            }
            return
        }
        if (Build.VERSION.SDK_INT < 31 && !locationOn()) return finish(fail("Location is off. Android 11 and older need Location switched on to find Bluetooth devices. Switch it on and try again."))
        choose(a)
    }

    fun onPermissionResult(granted: Boolean) {
        if (done == null) return
        if (granted) step()
        else finish(fail(if (Build.VERSION.SDK_INT >= 31) "Bluetooth permission refused. Allow \"Nearby devices\" for Hompero Studio in the Android settings and try again."
            else "Location permission refused. Android 11 and older need it to find Bluetooth devices. Allow it for Hompero Studio in the Android settings and try again."))
    }

    fun onEnableResult() {
        if (done == null) return
        if (adapter?.isEnabled == true) step() else finish(fail("Bluetooth is off. Switch it on and try again."))
    }

    private fun locationOn(): Boolean {
        val lm = activity.getSystemService(LocationManager::class.java) ?: return true
        return if (Build.VERSION.SDK_INT >= 28) lm.isLocationEnabled
        else lm.isProviderEnabled(LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
    }

    // ------------------------------------------------------------------ chooser

    private fun choose(a: BluetoothAdapter) {
        val le = a.bluetoothLeScanner ?: return finish(fail("Bluetooth is off. Switch it on and try again."))
        val found = ArrayList<BluetoothDevice>()
        val labels = ArrayAdapter<String>(activity, android.R.layout.simple_list_item_1, ArrayList())
        val dp = { v: Int -> TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), activity.resources.displayMetrics).toInt() }
        val status = TextView(activity).apply {
            text = "Searching for Bluetooth MIDI devices… Switch Bluetooth on at the pedal."
            setPadding(dp(24), dp(8), dp(24), dp(8))
        }
        val spinner = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply { isIndeterminate = true; setPadding(dp(24), 0, dp(24), 0) }
        val list = ListView(activity).apply { adapter = labels }
        val box = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL; addView(spinner); addView(status); addView(list) }

        var picked: BluetoothDevice? = null
        val dialog = AlertDialog.Builder(activity, R.style.Theme_Hompero_Dialog)
            .setTitle("Choose your pedal")
            .setView(box)
            .setNegativeButton("Cancel", null)
            .create()

        val stopAfter = Runnable { stopScan(); spinner.visibility = android.view.View.GONE
            status.text = if (found.isEmpty()) "No Bluetooth MIDI device found. Is Bluetooth on at the pedal? Cancel and try again." else "Search finished. Choose your pedal." }

        val cb = object : ScanCallback() {
            override fun onScanResult(callbackType: Int, r: ScanResult) {
                if (found.any { it.address == r.device.address }) return
                found.add(r.device)
                val name = r.scanRecord?.deviceName ?: runCatching { r.device.name }.getOrNull() ?: r.device.address
                labels.add(name)
                status.text = "Choose your pedal:"
            }
            override fun onScanFailed(errorCode: Int) { stopAfter.run(); status.text = "Bluetooth search failed (error $errorCode). Cancel and try again." }
        }
        list.setOnItemClickListener { _, _, pos, _ -> picked = found[pos]; dialog.dismiss() }
        dialog.setOnDismissListener {
            ui.removeCallbacks(stopAfter); stopScan()
            val d = picked
            if (d == null) finish(fail("No Bluetooth pedal was chosen. Switch Bluetooth on at the pedal and try again.")) else open(d, labels.getItem(found.indexOf(d)) ?: d.address)
        }
        dialog.show()

        val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid.fromString(MIDI_SERVICE)).build()
        val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
        try { le.startScan(listOf(filter), settings, cb); scanner = cb } catch (e: Exception) {
            status.text = "Bluetooth search failed: ${e.message}. Cancel and try again."
        }
        ui.postDelayed(stopAfter, 30_000)
    }

    private fun stopScan() {
        val cb = scanner ?: return
        scanner = null
        runCatching { adapter?.bluetoothLeScanner?.stopScan(cb) }
    }

    // ------------------------------------------------------------------ open

    private fun open(device: BluetoothDevice, label: String) {
        val m = midi.manager ?: return finish(fail("This Android device has no MIDI support."))
        activity.toast("Connecting to $label…")
        var over = false
        val timeout = Runnable { if (!over) { over = true; finish(fail("The pedal did not accept the Bluetooth connection. Switch it off and on and try again.")) } }
        ui.postDelayed(timeout, 25_000)
        try {
            m.openBluetoothDevice(device, { md ->
                ui.post {
                    ui.removeCallbacks(timeout)
                    if (over) { runCatching { md?.close() }; return@post }
                    over = true
                    if (md == null) { finish(fail("The pedal did not accept the Bluetooth connection. Switch it off and on and try again.")); return@post }
                    midi.adopt(md)
                    val ports = midi.portsOf(md.info)
                    val input = ports.firstOrNull { it.getString("type") == "input" }
                    val output = ports.firstOrNull { it.getString("type") == "output" }
                    if (input == null || output == null) { runCatching { md.close() }; finish(fail("This Bluetooth device has no MIDI ports.")); return@post }
                    val name = midi.deviceName(md.info).ifEmpty { label }
                    finish(Result.success(JSONObject().put("name", name).put("input", input).put("output", output)))
                }
            }, midi.callbackHandler)
        } catch (e: Exception) {
            ui.removeCallbacks(timeout); over = true
            finish(fail("Bluetooth connection failed: ${e.message}"))
        }
    }

    fun release() { stopScan() }

    companion object { const val MIDI_SERVICE = "03b80e5a-ede8-4b33-a751-6ce34ec4c700" }
}
