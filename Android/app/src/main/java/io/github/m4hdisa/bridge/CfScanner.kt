package io.github.m4hdisa.bridge

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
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

/** Concurrent Cloudflare CDN & WARP Clean IP Scanner loading CIDRs from Mirror/. */
object CfScanner {
    private val stopFlag = AtomicBoolean(false)

    private val FALLBACK_CDN = listOf(
        "104.16.0.0/13", "104.24.0.0/14", "172.64.0.0/13", "188.114.96.0/24", "188.114.97.0/24"
    )
    private val FALLBACK_WARP = listOf(
        "162.159.192.0/24", "162.159.193.0/24", "162.159.195.0/24", "188.114.96.0/24", "188.114.98.0/24"
    )

    fun stop() {
        stopFlag.set(true)
    }

    private fun ipToInt(ip: String): Long {
        var res = 0L
        for (part in ip.split('.')) {
            res = (res shl 8) or (part.toLongOrNull() ?: 0L and 255L)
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
        val hostBits = (32 - prefix).coerceIn(1, 20)
        val range = (1 shl hostBits).coerceAtLeast(4)
        val out = LinkedHashSet<String>()
        repeat(count * 3) {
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
                (System.currentTimeMillis() - start).toInt()
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun scan(
        mode: String = "cdn",
        port: Int = if (mode == "warp") 2408 else 443,
        maxIps: Int = 50,
        concurrency: Int = 10,
        timeoutMs: Int = 1800,
        onProgress: (CfScanProgress) -> Unit,
    ): List<CfScanItem> = withContext(Dispatchers.IO) {
        stopFlag.set(false)
        val cidrs = try {
            val json = JSONObject(MirrorClient.fetchText("cloudflare-ip-ranges.json", 7000))
            val key = if (mode == "warp") "warp_cidrs" else "ipv4_cidrs"
            val arr = json.optJSONArray(key)
            if (arr != null && arr.length() > 0) {
                (0 until arr.length()).map { arr.getString(it) }
            } else if (mode == "warp") FALLBACK_WARP else FALLBACK_CDN
        } catch (_: Exception) {
            if (mode == "warp") FALLBACK_WARP else FALLBACK_CDN
        }

        val perCidr = (maxIps / cidrs.size.coerceAtLeast(1)).coerceAtLeast(2)
        val candidates = cidrs.flatMap { sampleCidr(it, perCidr) }.distinct().take(maxIps)
        val tested = AtomicInteger(0)
        val results = mutableListOf<CfScanItem>()
        val sem = Semaphore(concurrency)

        coroutineScope {
            candidates.map { ip ->
                async {
                    if (stopFlag.get()) return@async
                    sem.withPermit {
                        if (stopFlag.get()) return@withPermit
                        val pings = mutableListOf<Int>()
                        repeat(2) {
                            if (!stopFlag.get()) probeTcp(ip, port, timeoutMs)?.let { pings.add(it) }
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
                            results.take(25)
                        }
                        onProgress(CfScanProgress(running = true, tested = done, total = candidates.size, results = snapshot))
                    }
                }
            }.awaitAll()
        }

        val finalList = synchronized(results) { results.take(25) }
        onProgress(CfScanProgress(running = false, tested = tested.get(), total = candidates.size, results = finalList))
        finalList
    }
}
