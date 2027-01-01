package com.muvixo.oryvexvpn

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.muvixo.oryvexvpn.ui.OryvexPrefs
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.Closeable
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.abs
import kotlin.random.Random

data class CfScanItem(
    val ip: String,
    val port: Int,
    val rttMs: Int,
    val jitterMs: Int,
    val lossPct: Int,
    val mode: String,
)

data class CfScanProgress(
    val running: Boolean = false,
    val tested: Int = 0,
    val total: Int = 0,
    val earlyStopped: Boolean = false,
    val elapsedMs: Long = 0L,
    val results: List<CfScanItem> = emptyList(),
)

data class CfScanSettings(
    val concurrency: Int = 16,
    val timeoutMs: Int = 800,
    val earlyStopCount: Int = 5,
    val maxPingMs: Int = 260,
    val maxIps: Int = 48,
) {
    companion object {
        fun load(ctx: Context): CfScanSettings = CfScanSettings(
            concurrency = OryvexPrefs.getInt(ctx, "scanner_concurrency", 16).coerceIn(4, 32),
            timeoutMs = OryvexPrefs.getInt(ctx, "scanner_timeout_ms", 800).coerceIn(300, 2500),
            earlyStopCount = OryvexPrefs.getInt(ctx, "scanner_early_stop", 5).coerceIn(2, 15),
            maxPingMs = OryvexPrefs.getInt(ctx, "scanner_max_ping_ms", 260).coerceIn(100, 600),
            maxIps = OryvexPrefs.getInt(ctx, "scanner_max_ips", 48).coerceIn(16, 120),
        )
    }
}

/**
 * High-concurrency, fast-fail Cloudflare CDN & WARP Clean IP Scanner.
 * Features:
 * - Fixed worker pool (Channel-fed) to prevent thread explosion & mobile NAT exhaustion
 * - Two-stage probe: fast-fail single probe; 2nd probe ONLY on responsive IPs
 * - Smart stratified CIDR sampling + Early-Stop once N low-ping endpoints are found
 * - Instant zero-leak cancellation (closes all in-flight sockets immediately)
 */
object CfScanner {
    private val stopFlag = AtomicBoolean(false)
    private val bgScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var activeJob: Job? = null
    private val activeSockets: MutableSet<Closeable> = Collections.newSetFromMap(ConcurrentHashMap())

    /** Observable scan state that persists across sheet close and tab switches. */
    var liveProgress by mutableStateOf(CfScanProgress())
        private set
    var liveMode by mutableStateOf("warp")
    var liveAppliedIp by mutableStateOf("")

    private val CURATED_CDN = listOf(
        "104.16.132.0/24", "104.16.133.0/24", "104.17.148.0/24", "104.18.2.0/24",
        "104.18.3.0/24", "104.21.16.0/24", "172.67.72.0/24",
        "188.114.96.0/24", "188.114.97.0/24", "188.114.98.0/24", "188.114.99.0/24",
    )
    private val CURATED_WARP = listOf(
        "162.159.192.0/24", "162.159.193.0/24", "162.159.195.0/24", "162.159.198.0/24",
        "162.159.199.0/24", "188.114.96.0/24", "188.114.97.0/24", "188.114.98.0/24",
        "188.114.99.0/24",
    )

    // RFC 5389 STUN Binding Request (20 bytes)
    private val STUN_PROBE = byteArrayOf(
        0x00, 0x01, 0x00, 0x00, 0x21, 0x12, 0xA4.toByte(), 0x42,
        0x4F, 0x72, 0x79, 0x76, 0x65, 0x78, 0x56, 0x50, 0x4E, 0x32, 0x30, 0x32,
    )

    fun startBackground(
        mode: String = "warp",
        port: Int = if (mode == "warp") 2408 else 443,
        maxIps: Int = 48,
        concurrency: Int = 16,
        timeoutMs: Int = 800,
        earlyStopCount: Int = 5,
        maxPingMs: Int = 260,
        onComplete: ((CfScanProgress) -> Unit)? = null,
    ) {
        if (liveProgress.running) return
        liveMode = mode
        liveAppliedIp = ""
        val effMax = maxIps.coerceIn(16, 120)
        liveProgress = CfScanProgress(running = true, tested = 0, total = effMax, results = emptyList())
        activeJob?.cancel()
        activeJob = bgScope.launch {
            try {
                val results = scan(
                    mode = mode,
                    port = port,
                    maxIps = effMax,
                    concurrency = concurrency.coerceIn(4, 32),
                    timeoutMs = timeoutMs.coerceIn(300, 2500),
                    earlyStopCount = earlyStopCount.coerceIn(2, 15),
                    maxPingMs = maxPingMs.coerceIn(100, 600),
                ) { p ->
                    liveProgress = p
                }
                val cur = liveProgress
                val finalProgress = CfScanProgress(
                    running = false,
                    tested = cur.tested,
                    total = cur.total.coerceAtLeast(cur.tested),
                    earlyStopped = cur.earlyStopped,
                    elapsedMs = cur.elapsedMs,
                    results = results,
                )
                liveProgress = finalProgress
                withContext(Dispatchers.Main.immediate) {
                    onComplete?.invoke(finalProgress)
                }
            } catch (_: CancellationException) {
                val cur = liveProgress
                liveProgress = cur.copy(running = false)
            } catch (_: Throwable) {
                val cur = liveProgress
                liveProgress = cur.copy(running = false)
            } finally {
                closeAllSockets()
            }
        }
    }

    fun startBackground(
        ctx: Context,
        mode: String = "warp",
        port: Int = if (mode == "warp") 2408 else 443,
        onComplete: ((CfScanProgress) -> Unit)? = null,
    ) {
        val cfg = CfScanSettings.load(ctx)
        startBackground(
            mode = mode,
            port = port,
            maxIps = cfg.maxIps,
            concurrency = cfg.concurrency,
            timeoutMs = cfg.timeoutMs,
            earlyStopCount = cfg.earlyStopCount,
            maxPingMs = cfg.maxPingMs,
            onComplete = onComplete,
        )
    }

    fun stop() {
        stopFlag.set(true)
        closeAllSockets()
        activeJob?.cancel()
        activeJob = null
        val cur = liveProgress
        if (cur.running) {
            liveProgress = cur.copy(running = false)
        }
    }

    private fun closeAllSockets() {
        val snapshot = activeSockets.toList()
        activeSockets.clear()
        for (s in snapshot) {
            runCatching { s.close() }
        }
    }

    private fun ipToInt(ip: String): Long {
        var res = 0L
        for (part in ip.split('.')) {
            res = (res shl 8) or ((part.toLongOrNull() ?: 0L) and 255L)
        }
        return res
    }

    private fun intToIp(num: Long): String =
        "${(num ushr 24) and 255}.${(num ushr 16) and 255}.${(num ushr 8) and 255}.${num and 255}"

    private fun sampleCidr(cidr: String, count: Int): List<String> {
        val parts = cidr.split('/')
        if (parts.size != 2) return emptyList()
        val base = ipToInt(parts[0])
        val prefix = parts[1].toIntOrNull() ?: 24
        val hostBits = (32 - prefix).coerceIn(1, 16)
        val range = (1 shl hostBits).coerceAtLeast(4)
        val out = LinkedHashSet<String>()
        repeat(count * 4) {
            if (out.size >= count) return@repeat
            val off = Random.nextInt(1, range - 1)
            out.add(intToIp(base + off))
        }
        return out.toList()
    }

    private fun smartSample(mode: String, maxIps: Int): List<String> {
        val cidrs = (if (mode == "warp") CURATED_WARP else CURATED_CDN).shuffled()
        val perCidr = ((maxIps + cidrs.size - 1) / cidrs.size.coerceAtLeast(1)).coerceAtLeast(2)
        // Interleave across CIDRs (round-robin) so early workers sample all ranges in parallel
        val buckets = cidrs.map { sampleCidr(it, perCidr) }
        val out = LinkedHashSet<String>(maxIps)
        var idx = 0
        while (out.size < maxIps) {
            var added = false
            for (b in buckets) {
                if (idx < b.size && out.size < maxIps) {
                    out.add(b[idx])
                    added = true
                }
            }
            if (!added) break
            idx++
        }
        return out.toList()
    }

    private fun probeTcp(ip: String, port: Int, timeoutMs: Int): Int? {
        if (stopFlag.get()) return null
        val start = System.nanoTime()
        val sock = Socket()
        activeSockets.add(sock)
        return try {
            sock.tcpNoDelay = true
            sock.connect(InetSocketAddress(ip, port), timeoutMs)
            ((System.nanoTime() - start) / 1_000_000L).toInt().coerceAtLeast(1)
        } catch (_: Exception) {
            null
        } finally {
            activeSockets.remove(sock)
            runCatching { sock.close() }
        }
    }

    private fun probeUdp(ip: String, port: Int, timeoutMs: Int): Int? {
        if (stopFlag.get()) return null
        val start = System.nanoTime()
        val sock = DatagramSocket()
        activeSockets.add(sock)
        return try {
            sock.soTimeout = timeoutMs
            val addr = InetAddress.getByName(ip)
            sock.send(DatagramPacket(STUN_PROBE, STUN_PROBE.size, addr, port))
            val buf = ByteArray(128)
            sock.receive(DatagramPacket(buf, buf.size))
            ((System.nanoTime() - start) / 1_000_000L).toInt().coerceAtLeast(1)
        } catch (_: Exception) {
            null
        } finally {
            activeSockets.remove(sock)
            runCatching { sock.close() }
        }
    }

    private fun probeEndpoint(ip: String, port: Int, mode: String, timeoutMs: Int): Int? {
        if (stopFlag.get()) return null
        if (mode == "warp") {
            // Fast-fail TCP 443 first (MASQUE H2), then short UDP fallback only if not stopped
            probeTcp(ip, 443, timeoutMs)?.let { return it }
            if (stopFlag.get()) return null
            return probeUdp(ip, port, (timeoutMs * 7 / 10).coerceAtLeast(300))
        }
        return probeTcp(ip, port, timeoutMs)
    }

    suspend fun scan(
        mode: String = "warp",
        port: Int = if (mode == "warp") 2408 else 443,
        maxIps: Int = 48,
        concurrency: Int = 16,
        timeoutMs: Int = 800,
        earlyStopCount: Int = 5,
        maxPingMs: Int = 260,
        onProgress: (CfScanProgress) -> Unit,
    ): List<CfScanItem> = withContext(Dispatchers.IO) {
        stopFlag.set(false)
        val startedAt = System.currentTimeMillis()
        val candidates = smartSample(mode, maxIps.coerceIn(16, 120))
        val tested = AtomicInteger(0)
        val healthyCount = AtomicInteger(0)
        val earlyStopped = AtomicBoolean(false)
        val lastEmit = AtomicLong(0L)
        val results = mutableListOf<CfScanItem>()
        val workerCount = concurrency.coerceIn(4, 32).coerceAtMost(candidates.size.coerceAtLeast(1))

        withContext(Dispatchers.Main.immediate) {
            onProgress(CfScanProgress(running = true, tested = 0, total = candidates.size, results = emptyList()))
        }

        val queue = Channel<String>(capacity = candidates.size)
        for (ip in candidates) queue.trySend(ip)
        queue.close()

        try {
            coroutineScope {
                repeat(workerCount) {
                    launch(Dispatchers.IO) {
                        for (ip in queue) {
                            if (!isActive || stopFlag.get() || earlyStopped.get()) break
                            // Stage 1: Fast-fail single probe. If dead/filtered, skip 2nd probe immediately.
                            val first = probeEndpoint(ip, port, mode, timeoutMs)
                            var item: CfScanItem? = null
                            if (first != null && !stopFlag.get() && !earlyStopped.get()) {
                                // Stage 2: Confirm stability & jitter only on responsive endpoints
                                val second = probeEndpoint(ip, port, mode, timeoutMs)
                                val avg = if (second != null) (first + second) / 2 else first
                                val jitter = if (second != null) abs(second - first) else 0
                                val loss = if (second != null) 0 else 50
                                item = CfScanItem(ip, port, avg, jitter, loss, mode)
                            }
                            val done = tested.incrementAndGet()
                            val snapshot = synchronized(results) {
                                if (item != null) {
                                    results.add(item)
                                    results.sortWith(compareBy<CfScanItem> { it.lossPct }.thenBy { it.rttMs }.thenBy { it.jitterMs })
                                    if (item.lossPct == 0 && item.rttMs <= maxPingMs) {
                                        if (healthyCount.incrementAndGet() >= earlyStopCount) {
                                            earlyStopped.set(true)
                                        }
                                    }
                                }
                                results.take(20)
                            }
                            val now = System.currentTimeMillis()
                            if (done == candidates.size || earlyStopped.get() || now - lastEmit.get() >= 100L) {
                                lastEmit.set(now)
                                val prog = CfScanProgress(
                                    running = true,
                                    tested = done,
                                    total = candidates.size,
                                    earlyStopped = earlyStopped.get(),
                                    elapsedMs = now - startedAt,
                                    results = snapshot,
                                )
                                withContext(Dispatchers.Main.immediate) { onProgress(prog) }
                            }
                            if (earlyStopped.get()) break
                        }
                    }
                }
            }
        } finally {
            closeAllSockets()
        }

        val finalList = synchronized(results) { results.take(20) }
        val elapsed = System.currentTimeMillis() - startedAt
        withContext(Dispatchers.Main.immediate) {
            onProgress(
                CfScanProgress(
                    running = false,
                    tested = tested.get(),
                    total = candidates.size,
                    earlyStopped = earlyStopped.get(),
                    elapsedMs = elapsed,
                    results = finalList,
                ),
            )
        }
        finalList
    }

    /**
     * Lightweight parallel fallback scan invoked automatically on Connect ONLY when the
     * active/cached WARP endpoint fails, times out, or carries no traffic.
     */
    fun quickScanSync(
        mode: String = "warp",
        port: Int = 2408,
        maxIps: Int = 16,
        timeoutMs: Int = 750,
    ): CfScanItem? = runCatching {
        val candidates = smartSample(mode, maxIps)
        val bestRef = java.util.concurrent.atomic.AtomicReference<CfScanItem?>(null)
        val foundFast = AtomicBoolean(false)
        val pool = java.util.concurrent.Executors.newFixedThreadPool(6)
        try {
            val tasks = candidates.map { ip ->
                pool.submit {
                    if (foundFast.get()) return@submit
                    val rtt = probeEndpoint(ip, port, mode, timeoutMs) ?: return@submit
                    val item = CfScanItem(ip, port, rtt, 0, 0, mode)
                    bestRef.updateAndGet { cur -> if (cur == null || item.rttMs < cur.rttMs) item else cur }
                    if (rtt <= 180) foundFast.set(true)
                }
            }
            val deadline = System.currentTimeMillis() + 2_400L
            for (f in tasks) {
                val rem = (deadline - System.currentTimeMillis()).coerceAtLeast(1L)
                runCatching { f.get(rem, java.util.concurrent.TimeUnit.MILLISECONDS) }
                if (foundFast.get()) break
            }
        } finally {
            pool.shutdownNow()
        }
        bestRef.get()
    }.getOrNull()
}
