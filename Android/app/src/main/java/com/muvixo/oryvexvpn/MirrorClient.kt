package com.muvixo.oryvexvpn

import android.content.Context
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * Exclusive Mirror loader & sync manager for OryvexVPN (TheMcPing/OryvexVPN).
 * Supports custom Mirror base URL, automatic sync preference, and manual live refresh
 * of Mirror/ lists (refreshed every 6 hours by GitHub Actions).
 */
object MirrorClient {
    const val REPO = "TheMcPing/OryvexVPN"
    const val MIRROR_BASE = "https://raw.githubusercontent.com/$REPO/main/Mirror"
    const val MIRROR_CDN = "https://cdn.jsdelivr.net/gh/$REPO@main/Mirror"

    private const val PREF_FILE = "oryvex_mirror_prefs"
    private const val KEY_CUSTOM_URL = "custom_mirror_url"
    private const val KEY_AUTO_SYNC = "mirror_auto_sync"
    private const val KEY_LAST_SYNC = "mirror_last_sync_at"
    private const val KEY_LAST_MANIFEST = "mirror_last_manifest_at"
    private const val KEY_SYNCED_COUNT = "mirror_synced_count"

    @Volatile
    private var customBaseUrl: String = ""

    data class SyncResult(
        val ok: Boolean,
        val syncedFiles: Int,
        val totalFiles: Int,
        val manifestUpdatedAt: String,
        val syncedAtMs: Long,
        val sourceUsed: String,
        val error: String? = null,
    )

    data class GeoIpExitSource(val url: String, val format: String = "json")
    data class GeoIpHostCountrySource(val urlTemplate: String, val format: String = "json")

    data class AppConfig(
        val geoIpTimeoutMs: Int = 9_000,
        val geoIpExitSources: List<GeoIpExitSource> = DEFAULT_EXIT_SOURCES,
        val geoIpHostCountrySources: List<GeoIpHostCountrySource> = DEFAULT_HOST_COUNTRY_SOURCES,
        val traceUrls: List<String> = DEFAULT_TRACE_URLS,
        val fallbackTestUrls: List<String> = DEFAULT_FALLBACK_TEST_URLS,
        val realConnectivityUrls: List<String> = DEFAULT_REAL_CONNECTIVITY_URLS,
        val dohEndpoints: List<String> = DEFAULT_DOH_ENDPOINTS,
        val mirrorBases: List<String> = DEFAULT_MIRROR_BASES,
    )

    val DEFAULT_TRACE_URLS = listOf(
        "https://www.cloudflare.com/cdn-cgi/trace",
        "https://1.1.1.1/cdn-cgi/trace",
        "https://cloudflare-dns.com/cdn-cgi/trace",
        "https://one.one.one.one/cdn-cgi/trace",
    )

    val DEFAULT_EXIT_SOURCES = listOf(
        GeoIpExitSource("https://www.cloudflare.com/cdn-cgi/trace", "cloudflare-trace"),
        GeoIpExitSource("https://1.1.1.1/cdn-cgi/trace", "cloudflare-trace"),
        GeoIpExitSource("https://cloudflare-dns.com/cdn-cgi/trace", "cloudflare-trace"),
        GeoIpExitSource("https://api.country.is/", "json"),
        GeoIpExitSource("https://get.geojs.io/v1/ip/geo.json", "json"),
        GeoIpExitSource("https://ipwho.is/", "json"),
        GeoIpExitSource("https://ipinfo.io/json", "json"),
        GeoIpExitSource("https://api.ip.sb/geoip", "json"),
        GeoIpExitSource("https://freeipapi.com/api/json", "json"),
        GeoIpExitSource("https://ipapi.co/json/", "json"),
        GeoIpExitSource("https://ifconfig.co/json", "json"),
        GeoIpExitSource("https://reallyfreegeoip.org/json/", "json"),
    )

    val DEFAULT_HOST_COUNTRY_SOURCES = listOf(
        GeoIpHostCountrySource("https://api.country.is/{ip}", "json"),
        GeoIpHostCountrySource("https://get.geojs.io/v1/ip/country/{ip}.json", "json"),
        GeoIpHostCountrySource("https://ipwho.is/{ip}", "json"),
        GeoIpHostCountrySource("https://api.ip.sb/geoip/{ip}", "json"),
        GeoIpHostCountrySource("https://ipinfo.io/{ip}/country", "text"),
        GeoIpHostCountrySource("https://freeipapi.com/api/json/{ip}", "json"),
    )

    val DEFAULT_FALLBACK_TEST_URLS = listOf(
        "https://cp.cloudflare.com/generate_204",
        "https://connectivitycheck.gstatic.com/generate_204",
        "https://www.google.com/generate_204",
        "https://clients3.google.com/generate_204",
    )

    val DEFAULT_REAL_CONNECTIVITY_URLS = listOf(
        "https://www.gstatic.com/generate_204",
        "https://cp.cloudflare.com/generate_204",
        "https://connectivitycheck.gstatic.com/generate_204",
        "https://www.google.com/generate_204",
    )

    val DEFAULT_DOH_ENDPOINTS = listOf(
        "https://1.1.1.1/dns-query",
        "https://cloudflare-dns.com/dns-query",
        "https://8.8.8.8/dns-query",
        "https://dns.google/resolve",
        "https://9.9.9.9/dns-query",
    )

    val DEFAULT_MIRROR_BASES = listOf(
        MIRROR_BASE,
        MIRROR_CDN,
        "https://fastly.jsdelivr.net/gh/$REPO@main/Mirror",
        "https://gcore.jsdelivr.net/gh/$REPO@main/Mirror",
        "https://testingcf.jsdelivr.net/gh/$REPO@main/Mirror",
    )

    @Volatile
    var appConfig: AppConfig = AppConfig()
        private set

    private val CORE_FILES = listOf(
        "mirror-manifest.json",
        "app-config.json",
        "psiphon-countries.json",
        "lantern-countries.json",
        "lantern-servers.json",
        "veepn-servers.json",
        "onevpn-servers.json",
        "vpngate-places.json",
        "warp-countries.json",
        "warp.txt",
        "sni.txt",
        "cloudflare-ip-ranges.json",
        "tor-bridges.json",
        "tor-bridges.txt",
        "tor-countries.json",
        "public-configs.txt",
        "discord-rpc.json",
    )

    private fun db(context: Context): OryvexDatabase {
        val database = OryvexDatabase.get(context)
        database.migrateSharedPrefsIfPresent(context, PREF_FILE, OryvexDatabase.NS_MIRROR)
        return database
    }

    fun init(context: Context) {
        customBaseUrl = db(context).getString(OryvexDatabase.NS_MIRROR, KEY_CUSTOM_URL, "").orEmpty().trim().trimEnd('/')
        runCatching {
            val cached = java.io.File(java.io.File(context.applicationContext.filesDir, "mirror_cache"), "app-config.json")
            if (cached.isFile && cached.length() > 2L) {
                parseAppConfigInMemory(cached.readText(Charsets.UTF_8))
            }
        }
    }

    fun getCustomBaseUrl(context: Context): String {
        return db(context).getString(OryvexDatabase.NS_MIRROR, KEY_CUSTOM_URL, "").orEmpty().trim()
    }

    fun setCustomBaseUrl(context: Context, url: String) {
        val clean = url.trim().trimEnd('/')
        customBaseUrl = clean
        db(context).putString(OryvexDatabase.NS_MIRROR, KEY_CUSTOM_URL, clean)
    }

    fun isAutoSync(context: Context): Boolean =
        db(context).getBoolean(OryvexDatabase.NS_MIRROR, KEY_AUTO_SYNC, true)

    fun setAutoSync(context: Context, enabled: Boolean) {
        db(context).putBoolean(OryvexDatabase.NS_MIRROR, KEY_AUTO_SYNC, enabled)
    }

    fun getLastSyncAt(context: Context): Long =
        db(context).getLong(OryvexDatabase.NS_MIRROR, KEY_LAST_SYNC, 0L)

    fun getLastManifestAt(context: Context): String =
        db(context).getString(OryvexDatabase.NS_MIRROR, KEY_LAST_MANIFEST, "").orEmpty()

    fun getSyncedCount(context: Context): Int =
        db(context).getInt(OryvexDatabase.NS_MIRROR, KEY_SYNCED_COUNT, 0)

    fun urlsFor(filename: String): List<String> {
        val clean = filename.trimStart('/')
        val custom = customBaseUrl.trim().trimEnd('/')
        val list = mutableListOf<String>()
        if (custom.startsWith("http://") || custom.startsWith("https://")) {
            list += "$custom/$clean"
        }
        for (base in appConfig.mirrorBases) {
            val b = base.trim().trimEnd('/')
            if (b.startsWith("http://") || b.startsWith("https://")) list += "$b/$clean"
        }
        list += "$MIRROR_BASE/$clean"
        list += "$MIRROR_CDN/$clean"
        list += "https://fastly.jsdelivr.net/gh/$REPO@main/Mirror/$clean"
        list += "https://gcore.jsdelivr.net/gh/$REPO@main/Mirror/$clean"
        list += "https://testingcf.jsdelivr.net/gh/$REPO@main/Mirror/$clean"
        return list.distinct()
    }

    fun fetchText(filename: String, timeoutMs: Int = 10_000): String {
        var lastErr: Exception? = null
        for (url in urlsFor(filename)) {
            try {
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = timeoutMs
                    readTimeout = timeoutMs
                    setRequestProperty("User-Agent", "OryvexVPN-Android/1.0 (+https://github.com/TheMcPing/OryvexVPN)")
                }
                val code = conn.responseCode
                if (code in 200..299) {
                    return conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                }
                throw IOException("HTTP $code")
            } catch (e: Exception) {
                lastErr = e
            }
        }
        throw lastErr ?: IOException("Failed to fetch Mirror/$filename")
    }

    /** Actively syncs and caches Mirror manifest & core server/endpoint lists on disk. */
    private fun appendAppLog(context: Context, msg: String) {
        runCatching {
            java.io.File(context.applicationContext.filesDir, OryvexVpnService.WARP_LOG_FILE).appendText("$msg\n")
        }
    }

    fun syncAll(context: Context, timeoutMs: Int = 10_000): SyncResult {
        init(context)
        appendAppLog(context, "[mirror] Mirror sync started (${CORE_FILES.size} feeds)")
        val cacheDir = java.io.File(context.applicationContext.filesDir, "mirror_cache").apply { mkdirs() }
        var okCount = 0
        var manifestAt = ""
        var lastError: String? = null
        val sourceUsed = customBaseUrl.ifBlank { MIRROR_BASE }

        for (file in CORE_FILES) {
            try {
                val text = fetchText(file, timeoutMs)
                if (text.isNotBlank()) {
                    java.io.File(cacheDir, file).writeText(text, Charsets.UTF_8)
                    okCount++
                    when (file) {
                        "mirror-manifest.json" -> runCatching {
                            val obj = JSONObject(text)
                            manifestAt = obj.optString("updatedAt", obj.optString("generated_at", obj.optString("updated_at", "")))
                        }
                        "lantern-countries.json" -> applyPlacesCache(context, "lantern", text)
                        "veepn-servers.json" -> applyPlacesCache(context, "veepn", text)
                        "onevpn-servers.json" -> applyPlacesCache(context, "onevpn", text)
                        "vpngate-places.json" -> applyPlacesCache(context, "vpngate", text)
                        "tor-countries.json" -> applyPlacesCache(context, "tor", text)
                        "app-config.json" -> applyAppConfig(context, text)
                        "discord-rpc.json" -> runCatching { DiscordRpcManager.syncMirrorConfig(context) }
                    }
                }
            } catch (e: Exception) {
                lastError = e.message ?: e.javaClass.simpleName
            }
        }

        val now = System.currentTimeMillis()
        if (okCount > 0) {
            val database = db(context)
            database.putLong(OryvexDatabase.NS_MIRROR, KEY_LAST_SYNC, now)
            database.putString(OryvexDatabase.NS_MIRROR, KEY_LAST_MANIFEST, manifestAt)
            database.putInt(OryvexDatabase.NS_MIRROR, KEY_SYNCED_COUNT, okCount)
        }

        if (okCount > 0) {
            appendAppLog(context, "[mirror] Mirror sync completed: $okCount/${CORE_FILES.size} files updated")
        } else {
            appendAppLog(context, "[mirror] Mirror sync failed: ${lastError ?: "Sync failed"}")
        }

        return SyncResult(
            ok = okCount > 0,
            syncedFiles = okCount,
            totalFiles = CORE_FILES.size,
            manifestUpdatedAt = manifestAt,
            syncedAtMs = now,
            sourceUsed = sourceUsed,
            error = if (okCount == 0) (lastError ?: "Sync failed") else null,
        )
    }

    private fun applyPlacesCache(context: Context, kindId: String, rawJson: String) {
        runCatching {
            val root = JSONObject(rawJson)
            val arr = root.optJSONArray("places")?.takeIf { it.length() > 0 }
                ?: root.optJSONArray("countries")?.takeIf { it.length() > 0 }
                ?: return
            val freeDir = java.io.File(context.applicationContext.filesDir, "free").apply { mkdirs() }
            java.io.File(freeDir, "oryvex-places-$kindId.json").writeText(arr.toString(), Charsets.UTF_8)
        }
    }

    private const val KEY_TG_URL = "app_cfg_tg_url"
    private const val KEY_TG_HANDLE = "app_cfg_tg_handle"
    private const val KEY_UPDATES_LATEST = "app_cfg_updates_latest"
    private const val KEY_DEFAULT_TEST_URL = "app_cfg_default_test_url"

    fun getTelegramUrl(context: Context): String =
        db(context).getString(OryvexDatabase.NS_MIRROR, KEY_TG_URL, "https://t.me/oryvexprojects")
            ?.trim()?.ifEmpty { "https://t.me/oryvexprojects" } ?: "https://t.me/oryvexprojects"

    fun getTelegramHandle(context: Context): String =
        db(context).getString(OryvexDatabase.NS_MIRROR, KEY_TG_HANDLE, "@oryvexprojects")
            ?.trim()?.ifEmpty { "@oryvexprojects" } ?: "@oryvexprojects"

    fun getLatestReleaseUrl(context: Context): String =
        db(context).getString(
            OryvexDatabase.NS_MIRROR,
            KEY_UPDATES_LATEST,
            "https://api.github.com/repos/$REPO/releases/latest",
        )?.trim()?.ifEmpty { "https://api.github.com/repos/$REPO/releases/latest" }
            ?: "https://api.github.com/repos/$REPO/releases/latest"

    fun getDefaultTestUrl(context: Context): String =
        db(context).getString(
            OryvexDatabase.NS_MIRROR,
            KEY_DEFAULT_TEST_URL,
            "https://www.gstatic.com/generate_204",
        )?.trim()?.ifEmpty { "https://www.gstatic.com/generate_204" }
            ?: "https://www.gstatic.com/generate_204"

    private fun parseUrlList(arr: org.json.JSONArray?, fallback: List<String>): List<String> {
        if (arr == null || arr.length() == 0) return fallback
        val out = mutableListOf<String>()
        for (i in 0 until arr.length()) {
            val u = arr.optString(i, "").trim()
            if (u.startsWith("http://") || u.startsWith("https://")) out += u
        }
        return if (out.isNotEmpty()) out.distinct() else fallback
    }

    private fun parseAppConfigInMemory(rawJson: String) {
        runCatching {
            val root = JSONObject(rawJson)
            val geo = root.optJSONObject("geoIp")
            val timeoutMs = geo?.optInt("timeoutMs", 9_000)?.coerceIn(4_500, 15_000) ?: 9_000

            val exitSources = mutableListOf<GeoIpExitSource>()
            geo?.optJSONArray("exitSources")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val item = arr.opt(i)
                    when (item) {
                        is String -> {
                            val u = item.trim()
                            if (u.startsWith("http")) {
                                exitSources += GeoIpExitSource(u, if (u.contains("/cdn-cgi/trace")) "cloudflare-trace" else "json")
                            }
                        }
                        is JSONObject -> {
                            val u = item.optString("url", "").trim()
                            if (u.startsWith("http")) {
                                val fmt = item.optString("format", "").trim().ifEmpty {
                                    if (u.contains("/cdn-cgi/trace")) "cloudflare-trace" else "json"
                                }
                                exitSources += GeoIpExitSource(u, fmt)
                            }
                        }
                    }
                }
            }

            val hostSources = mutableListOf<GeoIpHostCountrySource>()
            geo?.optJSONArray("hostCountrySources")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val item = arr.opt(i)
                    when (item) {
                        is String -> {
                            val u = item.trim()
                            if (u.startsWith("http") && u.contains("{ip}")) {
                                hostSources += GeoIpHostCountrySource(u, if (u.endsWith("/country")) "text" else "json")
                            }
                        }
                        is JSONObject -> {
                            val u = item.optString("urlTemplate", "").trim()
                            if (u.startsWith("http") && u.contains("{ip}")) {
                                val fmt = item.optString("format", "").trim().ifEmpty {
                                    if (u.endsWith("/country")) "text" else "json"
                                }
                                hostSources += GeoIpHostCountrySource(u, fmt)
                            }
                        }
                    }
                }
            }

            val dg = root.optJSONObject("diagnostics")
            val dnsObj = root.optJSONObject("dns")
            appConfig = AppConfig(
                geoIpTimeoutMs = timeoutMs,
                geoIpExitSources = if (exitSources.isNotEmpty()) exitSources.distinctBy { it.url } else DEFAULT_EXIT_SOURCES,
                geoIpHostCountrySources = if (hostSources.isNotEmpty()) hostSources.distinctBy { it.urlTemplate } else DEFAULT_HOST_COUNTRY_SOURCES,
                traceUrls = parseUrlList(dg?.optJSONArray("traceUrls"), DEFAULT_TRACE_URLS),
                fallbackTestUrls = parseUrlList(dg?.optJSONArray("fallbackTestUrls"), DEFAULT_FALLBACK_TEST_URLS),
                realConnectivityUrls = parseUrlList(dg?.optJSONArray("realConnectivityUrls"), DEFAULT_REAL_CONNECTIVITY_URLS),
                dohEndpoints = parseUrlList(dnsObj?.optJSONArray("dohEndpoints"), DEFAULT_DOH_ENDPOINTS),
                mirrorBases = parseUrlList(root.optJSONArray("mirrorBases"), DEFAULT_MIRROR_BASES).map { it.trimEnd('/') },
            )
        }
    }

    private fun applyAppConfig(context: Context, rawJson: String) {
        parseAppConfigInMemory(rawJson)
        runCatching {
            val root = JSONObject(rawJson)
            val database = db(context)
            root.optJSONObject("telegram")?.let { tg ->
                tg.optString("channelUrl", "").trim().takeIf { it.startsWith("http") }?.let {
                    database.putString(OryvexDatabase.NS_MIRROR, KEY_TG_URL, it)
                }
                tg.optString("handle", "").trim().takeIf { it.isNotEmpty() }?.let {
                    database.putString(OryvexDatabase.NS_MIRROR, KEY_TG_HANDLE, it)
                }
            }
            root.optJSONObject("updates")?.let { up ->
                up.optString("releasesApiUrl", "").trim().takeIf { it.startsWith("http") }?.let {
                    database.putString(OryvexDatabase.NS_MIRROR, KEY_UPDATES_LATEST, it)
                }
            }
            root.optJSONObject("diagnostics")?.let { dg ->
                dg.optString("defaultTestUrl", "").trim().takeIf { it.startsWith("http") }?.let {
                    database.putString(OryvexDatabase.NS_MIRROR, KEY_DEFAULT_TEST_URL, it)
                }
            }
        }
    }

}
