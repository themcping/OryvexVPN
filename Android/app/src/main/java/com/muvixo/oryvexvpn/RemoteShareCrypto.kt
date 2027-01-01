package com.muvixo.oryvexvpn

import android.util.Base64
import java.math.BigInteger
import java.net.URLEncoder
import java.nio.ByteBuffer
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * OryvexVPN Cloudflared Remote Share AES-256-GCM + Base58 `RS-` Invite Codec.
 * Byte-for-byte wire-compatible with OryvexVPN Windows (`remoteShareCrypto.ts`) and original Dart codec.
 */
data class RemoteShareInvitePayload(
    val subdomain: String,
    val uuid: String,
    val path: String,
) {
    val fullHost: String get() = "$subdomain.trycloudflare.com"
}

object RemoteShareCrypto {
    const val PREFIX = "RS-"
    private const val VERSION: Byte = 0x01
    private val KEY = byteArrayOf(
        0x4f, 0x72, 0x79, 0x76, 0x65, 0x78, 0x52, 0x65,
        0x6d, 0x6f, 0x74, 0x65, 0x53, 0x68, 0x61, 0x72,
        0x65, 0x2d, 0x41, 0x45, 0x53, 0x32, 0x35, 0x36,
        0x47, 0x43, 0x4d, 0x2d, 0x76, 0x31, 0x21, 0x9a.toByte(),
    )
    private val AAD = "oryvex-rs-v1".toByteArray(Charsets.UTF_8)
    private const val B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
    private val rng = SecureRandom()

    fun normalizeSubdomain(input: String): String {
        val clean = input.trim()
            .removePrefix("https://").removePrefix("http://")
            .substringBefore('/')
            .lowercase()
        return clean.removeSuffix(".trycloudflare.com")
    }

    fun encode(subdomain: String, uuid: String, wsPath: String): String {
        val sub = normalizeSubdomain(subdomain).toByteArray(Charsets.UTF_8)
        val pathStr = if (wsPath.startsWith("/")) wsPath else "/$wsPath"
        val pathBytes = pathStr.toByteArray(Charsets.UTF_8)
        val uuidBytes = uuidToBytes(uuid)
        require(sub.isNotEmpty() && sub.size <= 255) { "Invalid subdomain length" }
        require(pathBytes.isNotEmpty() && pathBytes.size <= 255) { "Invalid WebSocket path length" }

        val plain = ByteBuffer.allocate(1 + 1 + sub.size + 16 + 1 + pathBytes.size).apply {
            put(VERSION)
            put(sub.size.toByte())
            put(sub)
            put(uuidBytes)
            put(pathBytes.size.toByte())
            put(pathBytes)
        }.array()

        val nonce = ByteArray(12).also { rng.nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(KEY, "AES"), GCMParameterSpec(128, nonce))
        cipher.updateAAD(AAD)
        val encWithTag = cipher.doFinal(plain)
        val envelope = ByteArray(nonce.size + encWithTag.size)
        System.arraycopy(nonce, 0, envelope, 0, nonce.size)
        System.arraycopy(encWithTag, 0, envelope, nonce.size, encWithTag.size)
        return PREFIX + base58Encode(envelope)
    }

    fun decode(code: String): RemoteShareInvitePayload {
        val trimmed = code.trim()
        require(trimmed.startsWith(PREFIX, ignoreCase = true)) { "Invite code must start with RS-" }
        val body = trimmed.substring(PREFIX.length).trim()
        val envelope = runCatching { base58Decode(body) }.getOrElse {
            Base64.decode(body, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
        }
        require(envelope.size >= 12 + 16 + 20) { "Invite code payload too short" }
        val nonce = envelope.copyOfRange(0, 12)
        val encWithTag = envelope.copyOfRange(12, envelope.size)

        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(KEY, "AES"), GCMParameterSpec(128, nonce))
        cipher.updateAAD(AAD)
        val plain = cipher.doFinal(encWithTag)

        require(plain.isNotEmpty() && plain[0] == VERSION) { "Unsupported RS invite version" }
        var off = 1
        val subLen = plain[off++].toInt() and 0xFF
        val subdomain = String(plain, off, subLen, Charsets.UTF_8)
        off += subLen
        val uuid = bytesToUuid(plain.copyOfRange(off, off + 16))
        off += 16
        val pathLen = plain[off++].toInt() and 0xFF
        val path = String(plain, off, pathLen, Charsets.UTF_8)
        return RemoteShareInvitePayload(
            subdomain = subdomain,
            uuid = uuid,
            path = if (path.startsWith("/")) path else "/$path",
        )
    }

    /** Build a ready-to-import VLESS+WS+TLS URI for Android Guest mode (supports optional Cloudflare Clean IP). */
    fun buildGuestVlessUri(invite: RemoteShareInvitePayload, cleanIp: String? = null, cleanPort: Int = 443): String {
        val ip = cleanIp?.trim().orEmpty()
        val target = ip.ifEmpty { invite.fullHost }
        val port = if (ip.isNotEmpty()) cleanPort.coerceIn(1, 65535) else 443
        val nonTlsPorts = setOf(80, 8080, 8880, 2052, 2082, 2086, 2095)
        val security = if (ip.isNotEmpty() && port in nonTlsPorts) "none" else "tls"
        val encPath = URLEncoder.encode(invite.path, "UTF-8")
        val encHost = URLEncoder.encode(invite.fullHost, "UTF-8")
        val label = URLEncoder.encode("OryvexVPN Remote Share (${invite.subdomain.take(8)})", "UTF-8")
        val tlsPart = if (security == "tls") "&sni=$encHost&alpn=http%2F1.1&fp=chrome" else ""
        return "vless://${invite.uuid}@$target:$port?encryption=none&security=$security&type=ws&host=$encHost&path=$encPath$tlsPart#$label"
    }

    private fun uuidToBytes(uuid: String): ByteArray {
        val hex = uuid.replace("-", "").trim().lowercase()
        require(hex.length == 32 && hex.all { it in '0'..'9' || it in 'a'..'f' }) { "Invalid UUID format" }
        return ByteArray(16) { i -> hex.substring(i * 2, i * 2 + 2).toInt(16).toByte() }
    }

    private fun bytesToUuid(bytes: ByteArray): String {
        val hex = bytes.joinToString("") { "%02x".format(it) }
        return "${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20, 32)}"
    }

    private fun base58Encode(input: ByteArray): String {
        var num = BigInteger(1, input)
        val sb = StringBuilder()
        val base = BigInteger.valueOf(58)
        while (num > BigInteger.ZERO) {
            val (q, r) = num.divideAndRemainder(base)
            sb.append(B58[r.toInt()])
            num = q
        }
        for (b in input) {
            if (b == 0.toByte()) sb.append('1') else break
        }
        return if (sb.isEmpty()) "1" else sb.reverse().toString()
    }

    private fun base58Decode(str: String): ByteArray {
        var num = BigInteger.ZERO
        val base = BigInteger.valueOf(58)
        for (ch in str) {
            val idx = B58.indexOf(ch)
            require(idx >= 0) { "Invalid Base58 character: $ch" }
            num = num.multiply(base).add(BigInteger.valueOf(idx.toLong()))
        }
        var raw = num.toByteArray()
        if (raw.isNotEmpty() && raw[0] == 0.toByte()) raw = raw.copyOfRange(1, raw.size)
        val zeros = str.takeWhile { it == '1' }.length
        return ByteArray(zeros) + raw
    }
}
