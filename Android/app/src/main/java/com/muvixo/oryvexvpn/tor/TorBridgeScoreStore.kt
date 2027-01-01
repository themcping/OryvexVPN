package com.muvixo.oryvexvpn.tor

import android.content.Context
import org.json.JSONObject
import java.io.File

/**
 * Per-network/ISP Tor bridge scoring & learning store.
 * Tracks success count, ping latency, real download throughput (throughputKbps),
 * and enforces a 30-minute cooldown whenever a bridge fails twice consecutively.
 */
class TorBridgeScoreStore(private val file: File) {

    data class Score(
        val successes: Int = 0,
        val consecutiveFails: Int = 0,
        val pingMs: Int = 600,
        val throughputKbps: Int = 0,
        val cooldownUntilMs: Long = 0L,
        val updatedAtMs: Long = 0L,
    ) {
        fun isInCooldown(nowMs: Long): Boolean = cooldownUntilMs > nowMs

        fun rankScore(nowMs: Long): Double {
            if (isInCooldown(nowMs)) return -1_000_000.0
            val successBonus = successes * 45.0
            val speedBonus = (throughputKbps.coerceAtMost(5000) / 25.0)
            val pingPenalty = (pingMs.coerceIn(20, 5000) / 15.0)
            val failPenalty = consecutiveFails * 60.0
            return successBonus + speedBonus - pingPenalty - failPenalty
        }
    }

    @Synchronized
    fun recordSuccess(networkKey: String, bridgeLine: String, pingMs: Int, throughputKbps: Int = 0, nowMs: Long = System.currentTimeMillis()) {
        val id = keyOf(bridgeLine)
        val all = readAll()
        val netMap = all.getOrPut(networkKey) { linkedMapOf() }
        val prev = netMap[id] ?: Score()
        val avgPing = if (prev.successes > 0) (prev.pingMs + pingMs) / 2 else pingMs
        val avgSpeed = if (throughputKbps > 0 && prev.throughputKbps > 0) (prev.throughputKbps + throughputKbps) / 2 else maxOf(prev.throughputKbps, throughputKbps)
        netMap[id] = prev.copy(
            successes = prev.successes + 1,
            consecutiveFails = 0,
            pingMs = avgPing.coerceAtLeast(1),
            throughputKbps = avgSpeed,
            cooldownUntilMs = 0L,
            updatedAtMs = nowMs,
        )
        writeAll(all)
    }

    @Synchronized
    fun recordFailure(networkKey: String, bridgeLine: String, nowMs: Long = System.currentTimeMillis()) {
        val id = keyOf(bridgeLine)
        val all = readAll()
        val netMap = all.getOrPut(networkKey) { linkedMapOf() }
        val prev = netMap[id] ?: Score()
        val fails = prev.consecutiveFails + 1
        val cooldown = if (fails >= COOLDOWN_FAIL_THRESHOLD) nowMs + COOLDOWN_DURATION_MS else prev.cooldownUntilMs
        netMap[id] = prev.copy(
            consecutiveFails = fails,
            cooldownUntilMs = cooldown,
            updatedAtMs = nowMs,
        )
        writeAll(all)
    }

    @Synchronized
    fun isInCooldown(networkKey: String, bridgeLine: String, nowMs: Long = System.currentTimeMillis()): Boolean {
        val all = readAll()
        val s = all[networkKey]?.get(keyOf(bridgeLine)) ?: return false
        return s.isInCooldown(nowMs)
    }

    /** Sorts bridges for a network: highest-scoring first, cooled-down bridges pushed to the back. */
    @Synchronized
    fun rank(networkKey: String, bridges: List<String>, nowMs: Long = System.currentTimeMillis()): List<String> {
        val netMap = readAll()[networkKey].orEmpty()
        return bridges.sortedByDescending { line ->
            val s = netMap[keyOf(line)]
            s?.rankScore(nowMs) ?: 0.0
        }
    }

    @Synchronized
    fun reset() {
        runCatching { file.delete() }
    }

    private fun keyOf(bridgeLine: String): String =
        TorBridgeRefresh.fingerprintOf(bridgeLine) ?: bridgeLine.trim()

    private fun readAll(): MutableMap<String, MutableMap<String, Score>> {
        val result = linkedMapOf<String, MutableMap<String, Score>>()
        if (!file.exists()) return result
        runCatching {
            val root = JSONObject(file.readText(Charsets.UTF_8))
            val nets = root.keys()
            while (nets.hasNext()) {
                val net = nets.next()
                val obj = root.optJSONObject(net) ?: continue
                val map = linkedMapOf<String, Score>()
                val ids = obj.keys()
                while (ids.hasNext()) {
                    val id = ids.next()
                    val o = obj.optJSONObject(id) ?: continue
                    map[id] = Score(
                        successes = o.optInt("successes", 0),
                        consecutiveFails = o.optInt("consecutiveFails", 0),
                        pingMs = o.optInt("pingMs", 600),
                        throughputKbps = o.optInt("throughputKbps", 0),
                        cooldownUntilMs = o.optLong("cooldownUntilMs", 0L),
                        updatedAtMs = o.optLong("updatedAtMs", 0L),
                    )
                }
                result[net] = map
            }
        }
        return result
    }

    private fun writeAll(all: Map<String, Map<String, Score>>) {
        val root = JSONObject()
        for ((net, map) in all) {
            val netObj = JSONObject()
            for ((id, s) in map) {
                netObj.put(
                    id,
                    JSONObject()
                        .put("successes", s.successes)
                        .put("consecutiveFails", s.consecutiveFails)
                        .put("pingMs", s.pingMs)
                        .put("throughputKbps", s.throughputKbps)
                        .put("cooldownUntilMs", s.cooldownUntilMs)
                        .put("updatedAtMs", s.updatedAtMs),
                )
            }
            root.put(net, netObj)
        }
        runCatching {
            file.parentFile?.mkdirs()
            file.writeText(root.toString(2), Charsets.UTF_8)
        }
    }

    companion object {
        const val COOLDOWN_FAIL_THRESHOLD = 2
        const val COOLDOWN_DURATION_MS = 30 * 60 * 1000L

        fun forContext(context: Context): TorBridgeScoreStore =
            TorBridgeScoreStore(File(File(context.filesDir, "tor"), "oryvex-tor-scores.json"))
    }
}
