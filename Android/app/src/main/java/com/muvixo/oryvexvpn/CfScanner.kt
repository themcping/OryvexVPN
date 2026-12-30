package com.muvixo.oryvexvpn

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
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
    val results: List<CfScanItem> = emptyList(),
)

/** Concurrent Cloudflare CDN & WARP Clean IP Scanner with non-blocking IO & Main-thread progress dispatch. */
object CfScanner {
    private val stopFlag = AtomicBoolean(false)
    private val bgScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var activeJob: Job? = null

    /** Observable scan state that persists across sheet close and tab switches. */
    var liveProgress by mutableStateOf(CfScanProgress())
        private set
    var liveMode by mutableStateOf("warp")
    var liveAppliedIp by mutableStateOf("")

    fun startBackground(
        mode: String = "warp",
        port: Int = if (mode == "warp") 2408 else 443,
        maxIps: Int = 36,
        onComplete: ((CfScanProgress) -> Unit)? = null,
    ) {
        if (liveProgress.running) return
        liveMode = mode
        liveAppliedIp = ""
        liveProgress = CfScanProgress(running = true, tested = 0, total = maxIps, results = emptyList())
        activeJob?.cancel()
        activeJob = bgScope.launch {
            val results = scan(mode = mode, port = port, maxIps = maxIps) { p ->
                liveProgress = p
            }
            val finalProgress = CfScanProgress(running = false, tested = maxIps, total = maxIps, results = results)
            liveProgress = finalProgress
            withContext(Dispatchers.Main) {
                onComplete?.invoke(finalProgress)
            }
        }
    }

    private val CURATED_CDN = listOf(
        "104.16.132.0/24", "104.16.133.0/24", "104.17.148.0/24", "104.18.2.0/24",
        "104.18.3.0/24", "104.21.16.0/24", "172.67.72.0/24",
        "188.114.96.0/24", "188.114.97.0/24", "188.114.98.0/24", "188.114.99.0/24",
    )
    private val CURATED_WARP = listOf(
        "162.159.192.0/24", "162.159.193.0/24", "162.159.195.0/24", "162.159.198.0/24",
        "162.159.199.0/24", "188.114.96.0/24", "188.114.97.0/24", "188.114.98.0/24",
    )

    // RFC 5389 STUN Binding Request (20 bytes)
    private val STUN_PROBE = byteArrayOf(
        0x00, 0x01, 0x00, 0x00, 0x21, 0x12, 0xA4.toByte(), 0x42,
        0x4F, 0x72, 0x79, 0x76, 0x65, 0x78, 0x56, 0x50, 0x4E, 0x32, 0x30, 0x32,
    )

    fun stop() {
        stopFlag.set(true)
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

    private fun probeTcp(ip: String, port: Int, timeoutMs: Int): Int? {
        val start = System.currentTimeMillis()
        return try {
            Socket().use { s ->
                s.connect(InetSocketAddress(ip, port), timeoutMs)
                (System.currentTimeMillis() - start).toInt().coerceAtLeast(1)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun probeUdp(ip: String, port: Int, timeoutMs: Int): Int? {
        val start = System.currentTimeMillis()
        return try {
            DatagramSocket().use { sock ->
                sock.soTimeout = timeoutMs
                val addr = InetAddress.getByName(ip)
                sock.send(DatagramPacket(STUN_PROBE, STUN_PROBE.size, addr, port))
                val buf = ByteArray(128)
                sock.receive(DatagramPacket(buf, buf.size))
                (System.currentTimeMillis() - start).toInt().coerceAtLeast(1)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun probeEndpoint(ip: String, port: Int, mode: String, timeoutMs: Int): Int? {
        if (mode == "warp") {
            // Try TCP 443 first (fast MASQUE H2 probe) then UDP 2408/4500
            probeTcp(ip, 443, timeoutMs.coerceAtMost(1100))?.let { return it }
            return probeUdp(ip, port, timeoutMs.coerceAtMost(850))
        }
        return probeTcp(ip, port, timeoutMs)
    }

    suspend fun scan(
        mode: String = "warp",
        port: Int = if (mode == "warp") 443 else 443,
        maxIps: Int = 36,
        concurrency: Int = 8,
        timeoutMs: Int = 1200,
        onProgress: (CfScanProgress) -> Unit,
    ): List<CfScanItem> = withContext(Dispatchers.IO) {
        stopFlag.set(false)
        val cidrs = if (mode == "warp") CURATED_WARP else CURATED_CDN
        val perCidr = (maxIps / cidrs.size.coerceIn(1, 16)).coerceAtLeast(3)
        val candidates = cidrs.flatMap { sampleCidr(it, perCidr) }.distinct().take(maxIps)
        val tested = AtomicInteger(0)
        val lastEmit = AtomicLong(0L)
        val results = mutableListOf<CfScanItem>()
        val sem = Semaphore(concurrency)

        withContext(Dispatchers.Main.immediate) {
            onProgress(CfScanProgress(running = true, tested = 0, total = candidates.size, results = emptyList()))
        }

        coroutineScope {
            candidates.map { ip ->
                async(Dispatchers.IO) {
                    if (stopFlag.get()) return@async
                    sem.withPermit {
                        if (stopFlag.get()) return@withPermit
                        val pings = mutableListOf<Int>()
                        repeat(2) {
                            if (!stopFlag.get()) probeEndpoint(ip, port, mode, timeoutMs)?.let { pings.add(it) }
                        }
                        val done = tested.incrementAndGet()
                        val snapshot = synchronized(results) {
                            if (pings.isNotEmpty()) {
                                val avg = pings.average().toInt()
                                val jitter = if (pings.size > 1) abs(pings[1] - pings[0]) else 0
                                val loss = ((2 - pings.size) * 100) / 2
                                results.add(CfScanItem(ip, port, avg, jitter, loss, mode))
                                results.sortWith(compareBy<CfScanItem> { it.lossPct }.thenBy { it.rttMs })
                            }
                            results.take(20)
                        }
                        val now = System.currentTimeMillis()
                        if (done == candidates.size || now - lastEmit.get() >= 150L) {
                            lastEmit.set(now)
                            withContext(Dispatchers.Main.immediate) {
                                onProgress(CfScanProgress(running = true, tested = done, total = candidates.size, results = snapshot))
                            }
                        }
                    }
                }
            }.awaitAll()
        }

        val finalList = synchronized(results) { results.take(20) }
        withContext(Dispatchers.Main.immediate) {
            onProgress(CfScanProgress(running = false, tested = tested.get(), total = candidates.size, results = finalList))
        }
        finalList
    }

    /**
     * Lightweight synchronous fallback scan invoked automatically on Connect ONLY when the
     * active/cached WARP endpoint fails, times out, or carries no traffic.
     */
    fun quickScanSync(
        mode: String = "warp",
        port: Int = 443,
        maxIps: Int = 18,
        timeoutMs: Int = 1100,
    ): CfScanItem? = runCatching {
        val baseCidrs = if (mode == "warp") CURATED_WARP else CURATED_CDN
        val perCidr = (maxIps / baseCidrs.size.coerceAtLeast(1)).coerceAtLeast(2)
        val candidates = baseCidrs.flatMap { sampleCidr(it, perCidr) }.distinct().take(maxIps)
        var best: CfScanItem? = null
        for (ip in candidates) {
            val rtt = probeEndpoint(ip, port, mode, timeoutMs) ?: continue
            val item = CfScanItem(ip, port, rtt, 0, 0, mode)
            if (best == null || item.rttMs < best.rttMs) best = item
            if (rtt <= 180) break
        }
        best
    }.getOrNull()
}
