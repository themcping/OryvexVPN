package com.muvixo.oryvexvpn.tor

import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Parallel reachability pre-scanner for Tor WebTunnel / obfs4 bridges,
 * mirroring OryvexVPN Smart Tor's WebTunnelHandshake.scan().
 * Probes up to MAX_PROBE bridge endpoints concurrently with a tight 3.5s timeout
 * and returns reachable bridges mapped to their measured RTT in milliseconds.
 */
object TorBridgePreScan {
    const val MAX_PROBE = 24
    const val TIMEOUT_MS = 3_500
    private const val CONCURRENCY = 12

    private val ENDPOINT_RE = Regex("""^(?:webtunnel|obfs4|meek_lite)\s+(?:\[([0-9a-fA-F:]+)\]|(\d{1,3}(?:\.\d{1,3}){3})):(\d{1,5})\b""")

    fun parseHostPort(bridgeLine: String): Pair<String, Int>? {
        val m = ENDPOINT_RE.find(bridgeLine.trim()) ?: return null
        val host = m.groupValues[1].ifEmpty { m.groupValues[2] }
        val port = m.groupValues[3].toIntOrNull() ?: return null
        if (port !in 1..65535) return null
        return host to port
    }

    fun scan(bridges: List<String>, cancelled: () -> Boolean = { false }): Map<String, Int> {
        val targets = bridges.filter { parseHostPort(it) != null }.take(MAX_PROBE)
        if (targets.isEmpty() || cancelled()) return emptyMap()
        val live = ConcurrentHashMap<String, Int>()
        val pool = Executors.newFixedThreadPool(minOf(CONCURRENCY, targets.size))
        val latch = CountDownLatch(targets.size)
        for (line in targets) {
            pool.execute {
                try {
                    if (cancelled()) return@execute
                    val (host, port) = parseHostPort(line) ?: return@execute
                    val t0 = System.currentTimeMillis()
                    Socket().use { s ->
                        s.connect(InetSocketAddress(host, port), TIMEOUT_MS)
                    }
                    val rtt = (System.currentTimeMillis() - t0).toInt().coerceAtLeast(1)
                    live[line] = rtt
                } catch (_: Exception) {
                    // unreachable on this network
                } finally {
                    latch.countDown()
                }
            }
        }
        try {
            val deadline = System.currentTimeMillis() + TIMEOUT_MS + 1_200L
            while (latch.count > 0 && System.currentTimeMillis() < deadline && !cancelled()) {
                latch.await(150, TimeUnit.MILLISECONDS)
            }
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        } finally {
            pool.shutdownNow()
        }
        return live.toMap()
    }
}
