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

    private fun applyAppConfig(context: Context, rawJson: String) {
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
