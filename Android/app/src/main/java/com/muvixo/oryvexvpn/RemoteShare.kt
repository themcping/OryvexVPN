package com.muvixo.oryvexvpn

import android.graphics.Bitmap
import android.graphics.Color
import com.google.zxing.BarcodeFormat
import com.google.zxing.MultiFormatWriter
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.URLEncoder
import java.security.SecureRandom

data class RemoteShareConfig(
    val enabled: Boolean = false,
    val port: Int = 2081,
    val requireAuth: Boolean = false,
    val username: String = "oryvex",
    val password: String = "",
    val relayHost: String = "",
)

data class RemoteShareLinks(
    val host: String,
    val port: Int,
    val socksLink: String,
    val httpLink: String,
    val shareLink: String,
)

object RemoteShare {
    private const val ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"
    private val rng = SecureRandom()

    fun generatePassword(length: Int = 12): String =
        buildString(length) { repeat(length) { append(ALPHABET[rng.nextInt(ALPHABET.length)]) } }

    /**
     * Returns active non-loopback IPv4 addresses on Wi-Fi, Hotspot, or USB tether interfaces.
     */
    fun localAddresses(): List<String> {
        val out = LinkedHashSet<String>()
        runCatching {
            val ifaces = NetworkInterface.getNetworkInterfaces() ?: return@runCatching
            while (ifaces.hasMoreElements()) {
                val nif = ifaces.nextElement()
                if (!nif.isUp || nif.isLoopback) continue
                val addrs = nif.inetAddresses
                while (addrs.hasMoreElements()) {
                    val addr = addrs.nextElement()
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        val ip = addr.hostAddress ?: continue
                        // Skip OryvexVPN's internal TUN address (172.19.0.x)
                        if (!ip.startsWith("172.19.0.")) out += ip
                    }
                }
            }
        }
        return out.toList()
    }

    fun buildLinks(
        config: RemoteShareConfig,
        fallbackIps: List<String> = localAddresses(),
        selectedIp: String? = null,
    ): RemoteShareLinks? {
        val host = selectedIp?.takeIf { it.isNotBlank() && it in fallbackIps }
            ?: fallbackIps.firstOrNull()
            ?: return null
        val port = config.port.coerceIn(1024, 65535)
        val user = config.username.trim().ifEmpty { "oryvex" }
        val pass = config.password.trim()
        val auth = if (config.requireAuth && pass.isNotEmpty()) {
            "${URLEncoder.encode(user, "UTF-8")}:${URLEncoder.encode(pass, "UTF-8")}@"
        } else {
            ""
        }
        val socks = "socks5://$auth$host:$port"
        val http = "http://$auth$host:$port"
        return RemoteShareLinks(
            host = host,
            port = port,
            socksLink = socks,
            httpLink = http,
            shareLink = socks,
        )
    }

    /** Generates a scannable QR code bitmap using the bundled ZXing encoder. */
    fun qrBitmap(content: String, sizePx: Int = 512): Bitmap? = runCatching {
        val matrix = MultiFormatWriter().encode(content, BarcodeFormat.QR_CODE, sizePx, sizePx)
        val bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        for (y in 0 until sizePx) {
            for (x in 0 until sizePx) {
                bmp.setPixel(x, y, if (matrix[x, y]) Color.BLACK else Color.WHITE)
            }
        }
        bmp
    }.getOrNull()
}
