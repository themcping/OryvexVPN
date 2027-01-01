package com.muvixo.oryvexvpn.tor

import java.io.BufferedReader
import java.io.Closeable
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.InetSocketAddress
import java.net.Socket

/**
 * Lightweight Tor ControlPort client for live bootstrap monitoring, exit country lookup,
 * silent-bridge eviction, and circuit refresh (SIGNAL NEWNYM).
 */
class TorControlClient(
    private val host: String = "127.0.0.1",
    private val port: Int,
    private val cookieHex: String = "",
) : Closeable {

    private var socket: Socket? = null
    private var reader: BufferedReader? = null
    private var writer: OutputStreamWriter? = null

    @Synchronized
    fun connect(timeoutMs: Int = 3_000): Boolean = runCatching {
        val s = Socket()
        s.connect(InetSocketAddress(host, port), timeoutMs)
        s.soTimeout = timeoutMs
        socket = s
        reader = BufferedReader(InputStreamReader(s.getInputStream(), Charsets.US_ASCII))
        writer = OutputStreamWriter(s.getOutputStream(), Charsets.US_ASCII)
        val authCmd = if (cookieHex.isNotBlank()) "AUTHENTICATE $cookieHex" else "AUTHENTICATE"
        sendCommand(authCmd).any { it.startsWith("250") }
    }.getOrDefault(false)

    @Synchronized
    fun sendCommand(cmd: String): List<String> {
        val w = writer ?: return emptyList()
        val r = reader ?: return emptyList()
        w.write("$cmd\r\n")
        w.flush()
        val lines = mutableListOf<String>()
        while (true) {
            val line = r.readLine() ?: break
            lines += line
            if (line.length >= 4 && line[3] == ' ' && line.substring(0, 3).all { it.isDigit() }) break
        }
        return lines
    }

    /** Returns bootstrap progress 0..100, or -1 if unavailable. */
    fun bootstrapProgress(): Int {
        val resp = sendCommand("GETINFO status/bootstrap-phase").joinToString(" ")
        return Regex("PROGRESS=(\\d+)").find(resp)?.groupValues?.get(1)?.toIntOrNull() ?: -1
    }

    /** Resolves an IP address to a 2-letter ISO country code via Tor's bundled GeoIP DB (filtering out T1/XX/??). */
    fun ipToCountry(ip: String): String? {
        if (ip.isBlank()) return null
        val resp = sendCommand("GETINFO ip-to-country/$ip").joinToString("\n")
        val code = Regex("ip-to-country/[^=]+=([A-Za-z0-9?]{2})").find(resp)?.groupValues?.get(1)?.uppercase()
        return code?.takeIf { it.length == 2 && it.all { c -> c in 'A'..'Z' } && it != "XX" && it != "T1" }
    }

    /** Requests a fresh Tor circuit when current guards stall or become silent. */
    fun newCircuit(): Boolean = sendCommand("SIGNAL NEWNYM").any { it.startsWith("250") }

    @Synchronized
    override fun close() {
        runCatching { writer?.close() }
        runCatching { reader?.close() }
        runCatching { socket?.close() }
        writer = null
        reader = null
        socket = null
    }
}

/**
 * Tracks active Tor bridge lanes during a wave race, evicting silent/stalled bridges
 * and retaining the fastest guards that pass real traffic.
 */
class TorLanes(
    private val scoreStore: TorBridgeScoreStore,
    private val networkKey: String,
) {
    private val responsive = linkedSetOf<String>()
    private val silent = linkedSetOf<String>()

    @Synchronized
    fun markResponsive(bridgeLine: String, pingMs: Int, throughputKbps: Int = 0) {
        silent.remove(bridgeLine)
        responsive.add(bridgeLine)
        scoreStore.recordSuccess(networkKey, bridgeLine, pingMs, throughputKbps)
    }

    @Synchronized
    fun markSilent(bridgeLine: String) {
        responsive.remove(bridgeLine)
        silent.add(bridgeLine)
        scoreStore.recordFailure(networkKey, bridgeLine)
    }

    @Synchronized
    fun responsiveSet(): Set<String> = responsive.toSet()

    @Synchronized
    fun isEvicted(bridgeLine: String): Boolean = bridgeLine in silent
}
