package io.github.m4hdisa.bridge

import android.graphics.Bitmap
import android.graphics.Color
import android.util.Base64
import com.google.zxing.BarcodeFormat
import com.google.zxing.MultiFormatWriter
import org.json.JSONObject
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.URLEncoder
import java.security.SecureRandom

data class RemoteShareConfig(
    val enabled: Boolean = false,
    val port: Int = 2081,
    val requireAuth: Boolean = true,
    val username: String = "bridge",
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
     * Returns active non-loopback IPv4 addresses on Wi-Fi, Hotspot, USB tether, or Tailscale interfaces.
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
                        // Skip Bridge's internal TUN address (172.19.0.x)
                        if (!ip.startsWith("172.19.0.")) out += ip
                    }
                }
            }
        }
        return out.toList()
    }

    fun buildLinks(config: RemoteShareConfig, fallbackIps: List<String> = localAddresses()): RemoteShareLinks? {
        val cleanRelay = config.relayHost.trim().removePrefix("https://").removePrefix("http://").substringBefore("/")
        val host = cleanRelay.ifEmpty { fallbackIps.firstOrNull() } ?: return null
        val port = config.port.coerceIn(1024, 65535)
        val user = config.username.trim().ifEmpty { "bridge" }
        val pass = config.password.trim()
        val auth = if (config.requireAuth && pass.isNotEmpty()) {
            "${URLEncoder.encode(user, "UTF-8")}:${URLEncoder.encode(pass, "UTF-8")}@"
        } else {
            ""
        }
        val payload = JSONObject()
            .put("v", 1)
            .put("host", host)
            .put("port", port)
            .put("tls", false)
            .put("user", if (config.requireAuth) user else "")
            .put("pass", if (config.requireAuth) pass else "")
            .toString()
        val encoded = Base64.encodeToString(payload.toByteArray(Charsets.UTF_8), Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        return RemoteShareLinks(
            host = host,
            port = port,
            socksLink = "socks5://$auth$host:$port",
            httpLink = "http://$auth$host:$port",
            shareLink = "bridge-share://$encoded",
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
