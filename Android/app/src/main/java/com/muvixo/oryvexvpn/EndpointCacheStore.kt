package com.muvixo.oryvexvpn

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Persistent per-network/ISP cache of healthy WARP / OryvexVPN Direct endpoints.
 * Stores ping latency, success/fail counters, and timestamps so reconnects try
 * proven endpoints immediately instead of blocking on a 7,112-candidate scan.
 */
class EndpointCacheStore(private val file: File) {

    data class Entry(
        val endpoint: String,
        val lane: String,
        val pingMs: Int,
        val successes: Int,
        val failures: Int,
        val updatedAtMs: Long,
    ) {
        fun isExpired(nowMs: Long, ttlMs: Long): Boolean = nowMs - updatedAtMs > ttlMs
        fun isDead(): Boolean = failures >= MAX_FAILURES && failures > successes
        fun score(): Double = (successes * 50.0) - (failures * 80.0) - (pingMs.coerceIn(1, 5000) / 10.0)
    }

    @Synchronized
    fun bestFor(networkKey: String, ttlHours: Int = DEFAULT_TTL_HOURS, limit: Int = 8): List<Entry> {
        val now = System.currentTimeMillis()
        val ttlMs = ttlHours.coerceIn(1, 168) * 3_600_000L
        val all = readAll()
        val list = all[networkKey].orEmpty()
            .filter { !it.isExpired(now, ttlMs) && !it.isDead() }
            .sortedByDescending { it.score() }
            .take(limit)
        return list
    }

    @Synchronized
    fun recordSuccess(networkKey: String, endpoint: String, lane: String, pingMs: Int) {
        val now = System.currentTimeMillis()
        val all = readAll()
        val list = all.getOrPut(networkKey) { mutableListOf() }
        val idx = list.indexOfFirst { it.endpoint == endpoint && it.lane.equals(lane, ignoreCase = true) }
        if (idx >= 0) {
            val prev = list[idx]
            val blendedPing = if (pingMs > 0) ((prev.pingMs + pingMs) / 2).coerceAtLeast(1) else prev.pingMs
            list[idx] = prev.copy(
                lane = lane,
                pingMs = blendedPing,
                successes = prev.successes + 1,
                failures = 0,
                updatedAtMs = now,
            )
        } else {
            list += Entry(
                endpoint = endpoint,
                lane = lane,
                pingMs = pingMs.coerceAtLeast(1),
                successes = 1,
                failures = 0,
                updatedAtMs = now,
            )
        }
        pruneAndWrite(all, now)
    }

    @Synchronized
    fun recordFailure(networkKey: String, endpoint: String, lane: String? = null) {
        val now = System.currentTimeMillis()
        val all = readAll()
        val list = all[networkKey] ?: return
        val idx = list.indexOfFirst { it.endpoint == endpoint && (lane == null || it.lane.equals(lane, ignoreCase = true)) }
        if (idx >= 0) {
            val prev = list[idx]
            val next = prev.copy(failures = prev.failures + 1, updatedAtMs = now)
            if (next.isDead()) list.removeAt(idx) else list[idx] = next
            pruneAndWrite(all, now)
        }
    }

    @Synchronized
    fun count(networkKey: String? = null): Int {
        val all = readAll()
        return if (networkKey == null) all.values.sumOf { it.size } else all[networkKey]?.size ?: 0
    }

    @Synchronized
    fun clear() {
        runCatching { file.delete() }
    }

    private fun readAll(): MutableMap<String, MutableList<Entry>> {
        val map = linkedMapOf<String, MutableList<Entry>>()
        if (!file.exists()) return map
        runCatching {
            val root = JSONObject(file.readText(Charsets.UTF_8))
            val keys = root.keys()
            while (keys.hasNext()) {
                val net = keys.next()
                val arr = root.optJSONArray(net) ?: continue
                val entries = mutableListOf<Entry>()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val ep = o.optString("endpoint").trim()
                    if (ep.isEmpty()) continue
                    entries += Entry(
                        endpoint = ep,
                        lane = o.optString("lane", "H2V4"),
                        pingMs = o.optInt("pingMs", 200),
                        successes = o.optInt("successes", 1),
                        failures = o.optInt("failures", 0),
                        updatedAtMs = o.optLong("updatedAtMs", 0L),
                    )
                }
                if (entries.isNotEmpty()) map[net] = entries
            }
        }
        return map
    }

    private fun pruneAndWrite(all: MutableMap<String, MutableList<Entry>>, now: Long) {
        val maxAge = 7 * 24 * 3_600_000L
        val root = JSONObject()
        for ((net, list) in all) {
            val kept = list
                .filter { !it.isDead() && now - it.updatedAtMs <= maxAge }
                .sortedByDescending { it.score() }
                .take(MAX_PER_NETWORK)
            if (kept.isEmpty()) continue
            val arr = JSONArray()
            for (e in kept) {
                arr.put(
                    JSONObject()
                        .put("endpoint", e.endpoint)
                        .put("lane", e.lane)
                        .put("pingMs", e.pingMs)
                        .put("successes", e.successes)
                        .put("failures", e.failures)
                        .put("updatedAtMs", e.updatedAtMs),
                )
            }
            root.put(net, arr)
        }
        runCatching {
            file.parentFile?.mkdirs()
            file.writeText(root.toString(2), Charsets.UTF_8)
        }
    }

    companion object {
        const val DEFAULT_TTL_HOURS = 24
        private const val MAX_FAILURES = 3
        private const val MAX_PER_NETWORK = 24

        fun forContext(context: Context): EndpointCacheStore =
            EndpointCacheStore(File(File(context.filesDir, "warp"), "endpoint-cache.json"))
    }
}
