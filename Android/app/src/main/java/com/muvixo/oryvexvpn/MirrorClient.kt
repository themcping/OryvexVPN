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
        "psiphon-countries.json",
        "lantern-countries.json",
        "lantern-servers.json",
        "opera-servers.json",
        "veepn-servers.json",
        "onevpn-servers.json",
        "vpngate-places.json",
        "warp-countries.json",
        "warp.txt",
        "sni.txt",
        "cloudflare-ip-ranges.json",
        "tor-bridges.json",
        "public-configs.txt",
        "discord-rpc.json",
    )

    fun init(context: Context) {
        val prefs = context.applicationContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)
        customBaseUrl = prefs.getString(KEY_CUSTOM_URL, "").orEmpty().trim().trimEnd('/')
    }

    fun getCustomBaseUrl(context: Context): String {
        val prefs = context.applicationContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)
        return prefs.getString(KEY_CUSTOM_URL, "").orEmpty().trim()
    }

    fun setCustomBaseUrl(context: Context, url: String) {
        val clean = url.trim().trimEnd('/')
        customBaseUrl = clean
        context.applicationContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)
            .edit().putString(KEY_CUSTOM_URL, clean).apply()
    }

    fun isAutoSync(context: Context): Boolean =
        context.applicationContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)
            .getBoolean(KEY_AUTO_SYNC, true)

    fun setAutoSync(context: Context, enabled: Boolean) {
        context.applicationContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)
            .edit().putBoolean(KEY_AUTO_SYNC, enabled).apply()
    }

    fun getLastSyncAt(context: Context): Long =
        context.applicationContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)
            .getLong(KEY_LAST_SYNC, 0L)

    fun getLastManifestAt(context: Context): String =
        context.applicationContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)
            .getString(KEY_LAST_MANIFEST, "").orEmpty()

    fun getSyncedCount(context: Context): Int =
        context.applicationContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)
            .getInt(KEY_SYNCED_COUNT, 0)

    fun urlsFor(filename: String): List<String> {
        val clean = filename.trimStart('/')
        val custom = customBaseUrl.trim().trimEnd('/')
        val list = mutableListOf<String>()
        if (custom.startsWith("http://") || custom.startsWith("https://")) {
            list += "$custom/$clean"
        }
        list += "$MIRROR_BASE/$clean"
        list += "$MIRROR_CDN/$clean"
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
    fun syncAll(context: Context, timeoutMs: Int = 10_000): SyncResult {
        init(context)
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
                        "opera-servers.json" -> applyPlacesCache(context, "opera", text)
                        "onevpn-servers.json" -> applyPlacesCache(context, "onevpn", text)
                        "vpngate-places.json" -> applyPlacesCache(context, "vpngate", text)
                        "discord-rpc.json" -> runCatching { DiscordRpcManager.syncMirrorConfig(context) }
                    }
                }
            } catch (e: Exception) {
                lastError = e.message ?: e.javaClass.simpleName
            }
        }

        val now = System.currentTimeMillis()
        if (okCount > 0) {
            context.applicationContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE).edit()
                .putLong(KEY_LAST_SYNC, now)
                .putString(KEY_LAST_MANIFEST, manifestAt)
                .putInt(KEY_SYNCED_COUNT, okCount)
                .apply()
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
}
