package io.github.hompero.studio

import java.io.ByteArrayOutputStream

/**
 * Turns the MIDI byte stream that Android delivers in arbitrary pieces into complete messages, the way Web MIDI hands
 * them to a page: one SysEx F0 … F7 per message (however many pieces it came in), channel and system common messages
 * whole (running status expanded), real-time bytes (F8–FF) as one-byte messages, also when they arrive inside a SysEx.
 * A SysEx cut by another status byte is dropped; data bytes without a status are dropped. Pure Kotlin: JVM-testable.
 */
class MidiMessageAssembler(
    private val maxSysex: Int = 4 * 1024 * 1024,
    private val onMessage: (ByteArray) -> Unit,
) {
    private val sysex = ByteArrayOutputStream()
    private var inSysex = false
    private var sysexTooLong = false
    private val msg = ByteArray(3)
    private var msgLen = 0
    private var need = 0
    private var running = 0 // channel status for running status, 0 = none

    fun feed(data: ByteArray, offset: Int = 0, count: Int = data.size - offset) {
        for (i in offset until offset + count) byte(data[i].toInt() and 0xFF)
    }

    fun reset() {
        inSysex = false; sysex.reset(); msgLen = 0; need = 0; running = 0
    }

    private fun byte(b: Int) {
        if (b >= 0xF8) { onMessage(byteArrayOf(b.toByte())); return } // real-time: anywhere, changes nothing
        if (inSysex) {
            when {
                b == 0xF7 -> {
                    inSysex = false
                    if (!sysexTooLong) { sysex.write(b); onMessage(sysex.toByteArray()) }
                    sysex.reset()
                    return
                }
                b < 0x80 -> {
                    if (sysex.size() < maxSysex) sysex.write(b) else sysexTooLong = true
                    return
                }
                else -> { inSysex = false; sysex.reset() } // cut by a status byte: dropped, the status is handled below
            }
        }
        if (b == 0xF0) {
            inSysex = true; sysexTooLong = false; sysex.reset(); sysex.write(b)
            msgLen = 0; need = 0; running = 0
            return
        }
        if (b == 0xF7) return // end of a SysEx we did not see start
        if (b >= 0x80) {
            msg[0] = b.toByte(); msgLen = 1; need = dataBytes(b)
            running = if (b < 0xF0) b else 0
            if (need == 0) { emit(); msgLen = 0 }
            return
        }
        // data byte
        if (msgLen == 0) {
            if (running == 0) return
            msg[0] = running.toByte(); msgLen = 1; need = dataBytes(running)
        }
        msg[msgLen++] = b.toByte()
        if (msgLen - 1 == need) { emit(); msgLen = 0 }
    }

    private fun emit() = onMessage(msg.copyOf(msgLen))

    companion object {
        fun dataBytes(status: Int): Int = when {
            status < 0xC0 -> 2 // 8x note off, 9x note on, Ax poly pressure, Bx control change
            status < 0xE0 -> 1 // Cx program change, Dx channel pressure
            status < 0xF0 -> 2 // Ex pitch bend
            status == 0xF1 || status == 0xF3 -> 1
            status == 0xF2 -> 2
            else -> 0 // F4, F5 (undefined), F6 tune request
        }
    }
}
