package com.muvixo.oryvexvpn.tor

import android.content.Context
import com.muvixo.oryvexvpn.Net
import org.json.JSONObject
import java.io.File

/**
 * Curated Tor bridge loader & parser supporting BOTH tor-bridges.json and tor-bridges.txt.
 *
 * Priority order:
 *  1. Local cached/refreshed pool
 *  2. Live Mirror (Mirror/tor-bridges.json & Mirror/tor-bridges.txt)
 *  3. Live Tor Project Moat fallback
 *  4. Bundled build-time asset fallback (assets/tor-bridges.json & assets/tor-bridges.txt)
 */
object TorBridgeRefresh {

    data class Pool(
        val webtunnel: List<String> = emptyList(),
        val obfs4: List<String> = emptyList(),
        val snowflake: List<String> = emptyList(),
    ) {
        val total: Int get() = webtunnel.size + obfs4.size + snowflake.size
        fun all(): List<String> = webtunnel + obfs4 + snowflake
    }

    const val SNOWFLAKE_AMP_FALLBACK =
        "snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 " +
            "fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 " +
            "url=https://snowflake-broker.torproject.net/ " +
            "ampcache=https://cdn.ampproject.org/ " +
            "front=www.google.com " +
            "ice=stun:stun.l.google.com:19302,stun:stun.antisip.com:3478,stun:stun.epygi.com:3478," +
            "stun:stun.uls.co.za:3478,stun:stun.voipgate.com:3478,stun:stun.mixvoip.com:3478," +
            "stun:stun.telnyx.com:3478,stun:stun.hot-chilli.net:3478 " +
            "utls-imitate=hellorandomizedalpn"

    private val FINGERPRINT_RE = Regex("\\b([0-9A-Fa-f]{40})\\b")

    private val MIRROR_URLS = listOf(
        "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/tor-bridges.json",
        "https://cdn.jsdelivr.net/gh/TheMcPing/OryvexVPN@main/Mirror/tor-bridges.json",
        "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/tor-bridges.txt",
        "https://cdn.jsdelivr.net/gh/TheMcPing/OryvexVPN@main/Mirror/tor-bridges.txt",
    )

    private const val MOAT_BUILTIN_URL = "https://bridges.torproject.org/moat/circumvention/builtin"

    /**
     * Normalizes a single bridge line:
     * - Ignores blank lines and '#' comment lines
     * - Safely strips trailing ' #' inline comments
     * - Preserves all WebTunnel, obfs4, and Snowflake parameters
     * - Converts front= -> fronts= ONLY when ampcache= is absent
     */
    fun normalizeLine(raw: String): String? {
        var s = raw.trim()
        if (s.isEmpty() || s.startsWith("#")) return null
        val commentIdx = s.indexOf(" #")
        if (commentIdx >= 0) s = s.substring(0, commentIdx).trim()
        if (s.startsWith("Bridge ", ignoreCase = true)) s = s.substring(7).trim()
        val parts = s.split(Regex("\\s+")).toMutableList()
        if (parts.size < 3) return null
        val transport = parts[0].lowercase()
        if (transport !in setOf("webtunnel", "obfs4", "snowflake")) return null
        parts[0] = transport
        if (transport == "snowflake") {
            val hasAmp = parts.any { it.startsWith("ampcache=") }
            if (!hasAmp) {
                for (i in 1 until parts.size) {
                    if (parts[i].startsWith("front=")) {
                        parts[i] = "fronts=" + parts[i].removePrefix("front=")
                    }
                }
            }
        }
        return parts.joinToString(" ")
    }

    fun fingerprintOf(line: String): String? =
        FINGERPRINT_RE.find(line)?.groupValues?.get(1)?.uppercase()

    /** Parses Mirror/tor-bridges.json (settings[].bridges.bridge_strings) or Moat JSON. */
    fun parseJson(raw: String): Pool {
        val wt = mutableListOf<String>()
        val obfs = mutableListOf<String>()
        val sf = mutableListOf<String>()
        runCatching {
            val root = JSONObject(raw)
            val settings = root.optJSONArray("settings")
            if (settings != null) {
                for (i in 0 until settings.length()) {
                    val b = settings.optJSONObject(i)?.optJSONObject("bridges") ?: continue
                    val arr = b.optJSONArray("bridge_strings") ?: continue
                    for (j in 0 until arr.length()) {
                        addNormalized(arr.optString(j), wt, obfs, sf)
                    }
                }
            } else {
                // Moat builtin map format: { "webtunnel": [...], "obfs4": [...], "snowflake": [...] }
                val keys = root.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    val arr = root.optJSONArray(k) ?: continue
                    for (i in 0 until arr.length()) {
                        addNormalized(arr.optString(i), wt, obfs, sf)
                    }
                }
            }
        }
        return dedupe(wt, obfs, sf)
    }

    /** Parses Mirror/tor-bridges.txt line by line. */
    fun parseText(raw: String): Pool {
        val wt = mutableListOf<String>()
        val obfs = mutableListOf<String>()
        val sf = mutableListOf<String>()
        raw.lineSequence().forEach { addNormalized(it, wt, obfs, sf) }
        return dedupe(wt, obfs, sf)
    }

    fun merge(vararg pools: Pool): Pool {
        val wt = mutableListOf<String>()
        val obfs = mutableListOf<String>()
        val sf = mutableListOf<String>()
        for (p in pools) {
            wt += p.webtunnel
            obfs += p.obfs4
            sf += p.snowflake
        }
        sf += SNOWFLAKE_AMP_FALLBACK
        return dedupe(wt, obfs, sf)
    }

    private fun addNormalized(raw: String, wt: MutableList<String>, obfs: MutableList<String>, sf: MutableList<String>) {
        val clean = normalizeLine(raw) ?: return
        when {
            clean.startsWith("webtunnel ") -> wt += clean
            clean.startsWith("obfs4 ") -> obfs += clean
            clean.startsWith("snowflake ") -> sf += clean
        }
    }

    private fun dedupe(wt: List<String>, obfs: List<String>, sf: List<String>): Pool {
        fun unique(lines: List<String>, isSnowflake: Boolean): List<String> {
            val seen = LinkedHashSet<String>()
            val out = mutableListOf<String>()
            for (line in lines) {
                val fp = fingerprintOf(line) ?: line
                val key = if (isSnowflake) "$fp:${if ("ampcache=" in line) "amp" else "cdn"}" else fp
                if (seen.add(key)) out += line
            }
            return out
        }
        return Pool(
            webtunnel = unique(wt, false),
            obfs4 = unique(obfs, false),
            snowflake = unique(sf, true),
        )
    }

    private fun cacheFile(context: Context): File = File(File(context.filesDir, "tor"), "oryvex-bridges-cache.txt")

    /** Loads the best available pool following the 4-tier priority order. */
    fun loadBestPool(context: Context, allowNetwork: Boolean = true): Pool {
        val cached = runCatching {
            val f = cacheFile(context)
            if (f.exists()) parseText(f.readText(Charsets.UTF_8)) else Pool()
        }.getOrDefault(Pool())
        if (cached.total >= 6 && !allowNetwork) return merge(cached)

        val bundled = loadBundledAsset(context)
        if (!allowNetwork) return merge(cached, bundled)

        val live = fetchLive()
        if (live.total > 0) {
            saveCache(context, merge(live, cached))
            return merge(live, cached, bundled)
        }
        return merge(cached, bundled)
    }

    /** Refreshes the local bridge pool in background after Tor connects. */
    fun refreshNow(context: Context): Pool {
        val live = fetchLive()
        val merged = merge(live, loadBundledAsset(context))
        if (merged.total > 0) saveCache(context, merged)
        return merged
    }

    private fun fetchLive(): Pool {
        for (url in MIRROR_URLS) {
            val page = runCatching { Net.direct(url, 8_000) }.getOrNull() ?: continue
            if (!page.ok || page.body.isBlank()) continue
            val pool = if (url.endsWith(".json")) parseJson(page.body) else parseText(page.body)
            if (pool.total > 0) return pool
        }
        val moat = runCatching { Net.direct(MOAT_BUILTIN_URL, 8_000) }.getOrNull()
        if (moat != null && moat.ok) {
            val pool = parseJson(moat.body)
            if (pool.total > 0) return pool
        }
        return Pool()
    }

    private fun loadBundledAsset(context: Context): Pool {
        val jsonPool = runCatching {
            context.assets.open("tor-bridges.json").use { parseJson(it.readBytes().toString(Charsets.UTF_8)) }
        }.getOrDefault(Pool())
        val txtPool = runCatching {
            context.assets.open("tor-bridges.txt").use { parseText(it.readBytes().toString(Charsets.UTF_8)) }
        }.getOrDefault(Pool())
        return merge(jsonPool, txtPool)
    }

    private fun saveCache(context: Context, pool: Pool) {
        runCatching {
            val f = cacheFile(context)
            f.parentFile?.mkdirs()
            val text = buildString {
                appendLine("# OryvexVPN cached Tor bridges")
                pool.all().forEach { appendLine(it) }
            }
            f.writeText(text, Charsets.UTF_8)
        }
    }
}
