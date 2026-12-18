package io.github.hompero.studio

import org.junit.Assert.assertEquals
import org.junit.Test

class MidiMessageAssemblerTest {
    private fun hex(b: ByteArray) = b.joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
    private fun bytes(vararg v: Int) = ByteArray(v.size) { v[it].toByte() }

    private fun run(vararg chunks: ByteArray): List<String> {
        val out = ArrayList<String>()
        val a = MidiMessageAssembler { out.add(hex(it)) }
        chunks.forEach { a.feed(it) }
        return out
    }

    @Test fun sysexInOnePiece() =
        assertEquals(listOf("F0 00 11 22 F7"), run(bytes(0xF0, 0x00, 0x11, 0x22, 0xF7)))

    @Test fun sysexSplitOverManyPieces() {
        val msg = ByteArray(1000) { if (it == 0) 0xF0.toByte() else if (it == 999) 0xF7.toByte() else (it % 128).toByte() }
        val pieces = msg.toList().chunked(7).map { it.toByteArray() }.toTypedArray()
        assertEquals(listOf(hex(msg)), run(*pieces))
    }

    @Test fun pieceBoundaryRightAfterF0AndBeforeF7() =
        assertEquals(listOf("F0 01 02 F7"), run(bytes(0xF0), bytes(0x01, 0x02), bytes(0xF7)))

    @Test fun twoSysexInOnePieceAndAThirdStarted() {
        val out = ArrayList<String>()
        val a = MidiMessageAssembler { out.add(hex(it)) }
        a.feed(bytes(0xF0, 0x01, 0xF7, 0xF0, 0x02, 0xF7, 0xF0, 0x03))
        assertEquals(listOf("F0 01 F7", "F0 02 F7"), out)
        a.feed(bytes(0x04, 0xF7))
        assertEquals(listOf("F0 01 F7", "F0 02 F7", "F0 03 04 F7"), out)
    }

    @Test fun offsetAndCountAreHonoured() {
        val out = ArrayList<String>()
        MidiMessageAssembler { out.add(hex(it)) }.feed(bytes(0x55, 0xF0, 0x01, 0xF7, 0x66), 1, 3)
        assertEquals(listOf("F0 01 F7"), out)
    }

    @Test fun realTimeInsideSysexComesOutAloneAndKeepsTheSysex() =
        assertEquals(listOf("F8", "F0 01 02 F7"), run(bytes(0xF0, 0x01), bytes(0xF8, 0x02, 0xF7)))

    @Test fun sysexCutByStatusIsDropped() =
        assertEquals(listOf("90 40 7F"), run(bytes(0xF0, 0x01, 0x02, 0x90, 0x40, 0x7F)))

    @Test fun channelMessagesAndRunningStatus() =
        assertEquals(listOf("B0 07 64", "B0 0A 40", "C1 05", "C1 06", "E0 00 40"),
            run(bytes(0xB0, 0x07), bytes(0x64, 0x0A, 0x40), bytes(0xC1, 0x05, 0x06, 0xE0, 0x00, 0x40)))

    @Test fun strayDataAndStrayEndAreIgnored() =
        assertEquals(listOf("F6", "F0 F7"), run(bytes(0x01, 0x02, 0xF7, 0xF6, 0x05, 0xF0, 0xF7)))

    @Test fun systemCommonClearsRunningStatus() =
        assertEquals(listOf("90 3C 40", "F3 02"), run(bytes(0x90, 0x3C, 0x40, 0xF3, 0x02, 0x3C, 0x40)))

    @Test fun tooLongSysexIsDroppedButTheNextOneWorks() {
        val out = ArrayList<String>()
        val a = MidiMessageAssembler(maxSysex = 4) { out.add(hex(it)) }
        a.feed(bytes(0xF0, 1, 2, 3, 4, 5, 6, 0xF7, 0xF0, 1, 0xF7))
        assertEquals(listOf("F0 01 F7"), out)
    }
}
