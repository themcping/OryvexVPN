package io.github.m4hdisa.bridge

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * Exclusive Mirror loader for OryvexVPN (TheMcPing/OryvexVPN).
 * All server lists, country catalogs, SNI lists, and Cloudflare IP ranges
 * are loaded ONLY from Mirror/ (refreshed every 6 hours by GitHub Actions).
 */
object MirrorClient {
    const val REPO = "TheMcPing/OryvexVPN"
    const val MIRROR_BASE = "https://raw.githubusercontent.com/$REPO/main/Mirror"
    const val MIRROR_CDN = "https://cdn.jsdelivr.net/gh/$REPO@main/Mirror"

    fun urlsFor(filename: String): List<String> {
        val clean = filename.trimStart('/')
        return listOf("$MIRROR_BASE/$clean", "$MIRROR_CDN/$clean")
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
}
