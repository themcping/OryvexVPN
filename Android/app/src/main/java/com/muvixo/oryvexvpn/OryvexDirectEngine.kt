package com.muvixo.oryvexvpn

import java.net.Inet4Address
import java.net.InetAddress

/**
 * OryvexVPN Direct — 5-Method Concurrent WARP Transport Coordinator.
 *
 * Races all 5 anti-censorship lanes simultaneously (or honors manual lane priority):
 *  1. H2V4: MASQUE over TCP/TLS/HTTP2 (port 443, IPv4) with SNI rotation & TLS fragmentation
 *  2. H2V6: MASQUE over TCP/TLS/HTTP2 (IPv6); automatically skipped when device lacks IPv6
 *  3. H3 / H3Scout: MASQUE over UDP/QUIC (HTTP/3) with STUN opener
 *  4. XHope: 5-prefix NAT64 IPv6 embedding for inner WireGuard over shared H2/H3 carrier
 *  5. WireGuard C6: Direct UDP WireGuard with stun-c0 anti-DPI noise profile & automatic H2/H3 failover
 */
object OryvexDirectEngine {

    enum class Lane(val id: String, val displayName: String, val warpMethod: Warp.Method) {
        H2V4("h2v4", "H2V4 (MASQUE HTTP/2 IPv4)", Warp.Method.H2_FRAGMENT),
        H2V6("h2v6", "H2V6 (MASQUE HTTP/2 IPv6)", Warp.Method.H2_IPV6),
        H3("h3", "H3 / H3Scout (MASQUE QUIC)", Warp.Method.H3),
        XHOPE("xhope", "XHope (NAT64 Shared Carrier)", Warp.Method.H2),
        WG_C6("wg_c6", "WireGuard C6 (stun-c0)", Warp.Method.WIREGUARD),
    }

    /** Five resilient NAT64 prefixes used by XHope to encapsulate IPv4 destinations into IPv6. */
    val NAT64_PREFIXES: List<String> = listOf(
        "64:ff9b::",
        "2606:4700:64::",
        "2001:67c:2b0::",
        "2001:67c:27e4:15::",
        "2a00:1098:2b::",
    )

    const val DEFAULT_ANTI_DPI_PROFILE = "stun-c0"

    /** Embeds an IPv4 address into a /96 NAT64 IPv6 prefix for XHope transport. */
    fun embedNat64(ipv4: String, prefix: String): String? {
        val v4 = runCatching { InetAddress.getByName(ipv4) as? Inet4Address }.getOrNull() ?: return null
        val p = runCatching { InetAddress.getByName(prefix) }.getOrNull() ?: return null
        val b4 = v4.address
        val b6 = p.address.copyOf()
        if (b6.size != 16) return null
        b6[12] = b4[0]
        b6[13] = b4[1]
        b6[14] = b4[2]
        b6[15] = b4[3]
        return runCatching { InetAddress.getByAddress(b6).hostAddress }.getOrNull()
    }

    /** Generates all 5 NAT64 IPv6 endpoints for a given IPv4:port target. */
    fun xhopeEndpoints(ipv4Endpoint: String): List<String> {
        val host = ipv4Endpoint.substringBeforeLast(':')
        val port = ipv4Endpoint.substringAfterLast(':', "2408")
        return NAT64_PREFIXES.mapNotNull { pfx ->
            embedNat64(host, pfx)?.let { "[$it]:$port" }
        }
    }

    /**
     * Resolves the ordered list of lanes to race based on user strategy, IPv6 availability,
     * and anti-DPI toggles. H2V6 is automatically skipped when the host lacks IPv6 or disabled.
     */
    fun resolveLanes(
        strategy: String,
        ipv6Enabled: Boolean,
        hasIpv6: Boolean,
    ): List<Lane> {
        val allowV6 = ipv6Enabled && hasIpv6
        val all = buildList {
            add(Lane.H2V4)
            if (allowV6) add(Lane.H2V6)
            add(Lane.H3)
            add(Lane.XHOPE)
            add(Lane.WG_C6)
        }
        return when (strategy.lowercase()) {
            "h2v4" -> listOf(Lane.H2V4) + all.filter { it != Lane.H2V4 }
            "h2v6" -> if (allowV6) listOf(Lane.H2V6) + all.filter { it != Lane.H2V6 } else all
            "h3" -> listOf(Lane.H3) + all.filter { it != Lane.H3 }
            "xhope" -> listOf(Lane.XHOPE, Lane.H2V4, Lane.H3) + all.filter { it !in setOf(Lane.XHOPE, Lane.H2V4, Lane.H3) }
            "wg_c6", "wireguard" -> listOf(Lane.WG_C6) + all.filter { it != Lane.WG_C6 }
            else -> all
        }
    }

    /** Maps OryvexVPN Direct lanes to distinct Warp.Method entries for concurrent execution. */
    fun toWarpMethods(
        strategy: String,
        ipv6Enabled: Boolean,
        hasIpv6: Boolean,
        hasHelloRelay: Boolean,
    ): List<Warp.Method> {
        val base = resolveLanes(strategy, ipv6Enabled, hasIpv6).map { it.warpMethod }.toMutableList()
        if (hasHelloRelay && Warp.Method.H2_HIDDEN !in base) base += Warp.Method.H2_HIDDEN
        return base.distinct()
    }
}
