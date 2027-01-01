package com.muvixo.oryvexvpn

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * A server the user added, by hand or from a subscription. Only the link is kept; it is parsed
 * when needed. `exit` is the country traffic left from when OryvexVPN was connected through it.
 */
data class Server(
    val id: String,
    val name: String,
    val link: String,
    val subscription: String? = null,
    val delay: Int? = null,
    val exit: String? = null,
) {
    /** Where it is: the country seen when connected, or a guess from its name. */
    val country: String? get() = exit ?: Regions.guess(name) ?: Regions.guessFromLink(link)

    fun toJson(): JSONObject = JSONObject().put("id", id).put("name", name).put("link", link).also { o ->
        subscription?.let { o.put("subscription", it) }
        delay?.let { o.put("delay", it) }
        exit?.let { o.put("exit", it) }
    }

    companion object {
        fun fromJson(o: JSONObject) = Server(
            o.getString("id"),
            o.optString("name"),
            o.getString("link"),
            o.optString("subscription").ifEmpty { null },
            if (o.has("delay")) o.getInt("delay") else null,
            o.optString("exit").ifEmpty { null },
        )

        fun fromLink(link: String, subscription: String? = null, name: String? = null) =
            Server(UUID.randomUUID().toString(), name ?: ShareLink.nameOf(link), link.trim(), subscription)
    }
}

/**
 * A subscription URL. `public` marks the free public configs, which Auto uses only when there is
 * nothing else. `usage` is the traffic and end date the panel reported, if it did.
 */
data class Subscription(val id: String, val url: String, val name: String, val public: Boolean = false, val updatedAt: Long = 0, val usage: Usage? = null) {
    fun toJson(): JSONObject = JSONObject().put("id", id).put("url", url).put("name", name).put("public", public).put("updatedAt", updatedAt).also { o ->
        usage?.let { o.put("used", it.used).put("total", it.total).put("expire", it.expire).put("remaining", it.remaining) }
    }

    companion object {
        fun fromJson(o: JSONObject) = Subscription(
            o.getString("id"),
            o.getString("url"),
            o.optString("name"),
            o.optBoolean("public"),
            o.optLong("updatedAt"),
            if (o.has("used") || o.has("total") || o.has("expire")) Usage(o.optLong("used"), o.optLong("total"), o.optLong("expire"), o.optLong("remaining")) else null,
        )
    }
}

/** A measured delay that failed. */
const val DELAY_FAILED = -1

/** The choice that lets sing-box pick the fastest working server. */
const val AUTO = "auto"

/**
 * Everything the user set. Persisted in the internal OryvexVPN SQLite database (`oryvex.db`)
 * with automatic one-time migration from legacy SharedPreferences.
 */
class Store(private val context: Context) {
    private val db = OryvexDatabase.get(context)
    private val ns = OryvexDatabase.NS_ORYVEX

    companion object {
        /** A config's own relay that says "no relay", even when the other configs go through a free way (see serverRelays). */
        const val STRAIGHT = "straight"
    }

    init {
        migrate()
    }

    @get:Synchronized @set:Synchronized
    var servers: List<Server>
        get() = db.getServers()
        set(value) = db.replaceServers(value)

    @get:Synchronized @set:Synchronized
    var subscriptions: List<Subscription>
        get() = db.getSubscriptions()
        set(value) = db.replaceSubscriptions(value)

    /** A server id, or AUTO. */
    var selected: String
        get() = db.getString(ns, "selected", AUTO) ?: AUTO
        set(value) = db.putString(ns, "selected", value)

    /** On: only the chosen apps use the VPN. Off: every app does. */
    var perApp: Boolean
        get() = db.getBoolean(ns, "perApp", false)
        set(value) = db.putBoolean(ns, "perApp", value)

    var apps: Set<String>
        get() = db.getStringSet(ns, "apps", emptySet())
        set(value) = db.putStringSet(ns, "apps", value)

    /** Iranian sites and addresses skip the VPN, as on Windows. */
    var bypassIran: Boolean
        get() = db.getBoolean(ns, "bypassIran", true)
        set(value) = db.putBoolean(ns, "bypassIran", value)

    var bypassRussia: Boolean
        get() = db.getBoolean(ns, "bypassRussia", false)
        set(value) = db.putBoolean(ns, "bypassRussia", value)

    var bypassChina: Boolean
        get() = db.getBoolean(ns, "bypassChina", false)
        set(value) = db.putBoolean(ns, "bypassChina", value)

    var fakeIp: Boolean
        get() = db.getBoolean(ns, "fakeIp2", false)
        set(value) = db.putBoolean(ns, "fakeIp2", value)

    var realConnectivity: Boolean
        get() = db.getBoolean(ns, "realConnectivity", true)
        set(value) = db.putBoolean(ns, "realConnectivity", value)

    /** Health check timeout in seconds (0 = no limit / unlimited). */
    var healthTimeoutSec: Int
        get() = db.getInt(ns, "healthTimeoutSec", 0).coerceAtLeast(0)
        set(value) = db.putInt(ns, "healthTimeoutSec", value.coerceAtLeast(0))

    var foxLocation: String
        get() = db.getString(ns, "foxLocation", "") ?: ""
        set(value) = db.putString(ns, "foxLocation", value)

    var warpLocation: String
        get() = Warp.location(db.getString(ns, "warpLocation", null))
        set(value) = db.putString(ns, "warpLocation", value)

    fun placeOf(kind: WayKind): String = when (kind) {
        WayKind.Warp -> ""
        WayKind.Firefox -> foxLocation
        else -> db.getString(ns, "place.${kind.id}", "") ?: ""
    }

    fun setPlace(kind: WayKind, location: String) = when (kind) {
        WayKind.Warp -> warpLocation = location
        WayKind.Firefox -> foxLocation = location
        else -> db.putString(ns, "place.${kind.id}", location)
    }

    fun relayOf(kind: WayKind): Relay = Relay.of(db.getString(ns, "relay.${kind.id}", null))

    fun setRelay(kind: WayKind, relay: Relay) = db.putString(ns, "relay.${kind.id}", relay.text())

    var chain: List<Hop>
        get() = Hop.list(db.getString(ns, "chain", null)).takeIf { it.size == 2 } ?: listOf(Hop(WayKind.Warp), Hop(WayKind.VeePN))
        set(value) = db.putString(ns, "chain", Hop.text(value))

    fun autoSeen(network: String): Map<WayKind, Ways.Seen> {
        val all = runCatching { org.json.JSONObject(db.getString(ns, "autoNetworks", null) ?: "{}") }.getOrNull() ?: return emptyMap()
        val one = all.optJSONObject(network) ?: return emptyMap()
        return one.keys().asSequence().mapNotNull { id -> WayKind.of(id)?.let { k -> one.optJSONObject(id)?.let { k to Ways.Seen(it.optLong("ok"), it.optLong("fail"), it.optInt("n", if (it.optLong("fail") > it.optLong("ok")) 1 else 0)) } } }.toMap()
    }

    fun noteAuto(network: String, kind: WayKind, ok: Boolean) {
        val all = runCatching { org.json.JSONObject(db.getString(ns, "autoNetworks", null) ?: "{}") }.getOrNull() ?: org.json.JSONObject()
        val one = all.optJSONObject(network) ?: org.json.JSONObject()
        val seen = one.optJSONObject(kind.id) ?: org.json.JSONObject()
        seen.put(if (ok) "ok" else "fail", System.currentTimeMillis())
        seen.put("n", if (ok) 0 else seen.optInt("n", if (seen.optLong("fail") > seen.optLong("ok")) 1 else 0) + 1)
        one.put(kind.id, seen)
        all.put(network, one)
        fun newest(net: String): Long = all.optJSONObject(net)?.let { o -> o.keys().asSequence().maxOfOrNull { k -> o.optJSONObject(k)?.let { maxOf(it.optLong("ok"), it.optLong("fail")) } ?: 0L } } ?: 0L
        all.keys().asSequence().toList().sortedByDescending { newest(it) }.drop(20).forEach { all.remove(it) }
        db.putString(ns, "autoNetworks", all.toString())
    }

    fun connectTimes(id: String): List<Long> =
        runCatching { org.json.JSONObject(db.getString(ns, "connectTimes", null) ?: "{}").optJSONArray(id) }.getOrNull()
            ?.let { a -> List(a.length()) { a.optLong(it) } }.orEmpty()

    fun noteConnectTime(id: String, ms: Long) {
        val all = runCatching { org.json.JSONObject(db.getString(ns, "connectTimes", null) ?: "{}") }.getOrNull() ?: org.json.JSONObject()
        all.put(id, org.json.JSONArray((connectTimes(id) + ms).takeLast(5)))
        db.putString(ns, "connectTimes", all.toString())
    }

    var lastAuto: WayKind?
        get() = WayKind.of(db.getString(ns, "lastAuto", null).orEmpty())
        set(value) = db.putString(ns, "lastAuto", value?.id)

    var through: String?
        get() = db.getString(ns, "through", null)?.takeIf { it == Ways.AUTO_FREE || Ways.kindOf(it) != null }
        set(value) = db.putString(ns, "through", value)

    var serverRelays: Map<String, String>
        get() = runCatching {
            val o = JSONObject(db.getString(ns, "serverRelays", null) ?: "{}")
            o.keys().asSequence().associateWith { o.getString(it) }
        }.getOrDefault(emptyMap())
        set(value) = db.putString(ns, "serverRelays", JSONObject(value).toString())

    fun throughFor(selected: String): String? {
        val own = serverRelays[selected] ?: return through
        return when {
            own == STRAIGHT -> null
            own == Ways.AUTO_FREE || Ways.kindOf(own) != null -> own
            own != selected && servers.any { it.id == own } -> own
            else -> through
        }
    }

    var waysFolded: Boolean
        get() = db.getBoolean(ns, "waysFolded", false)
        set(value) = db.putBoolean(ns, "waysFolded", value)

    var pro: Boolean
        get() = db.getBoolean(ns, "pro", false)
        set(value) = db.putBoolean(ns, "pro", value)

    var backgroundAsked: Boolean
        get() = db.getBoolean(ns, "backgroundAsked", false)
        set(value) = db.putBoolean(ns, "backgroundAsked", value)

    var telegramAsked: Boolean
        get() = db.getBoolean(ns, "telegramAsked", false)
        set(value) = db.putBoolean(ns, "telegramAsked", value)

    var lastUpdateCheck: Long
        get() = db.getLong(ns, "lastUpdateCheck", 0)
        set(value) = db.putLong(ns, "lastUpdateCheck", value)

    var postponedUpdate: String?
        get() = db.getString(ns, "postponedUpdate", null)
        set(value) = db.putString(ns, "postponedUpdate", value)

    var postponedAt: Long
        get() = db.getLong(ns, "postponedAt", 0)
        set(value) = db.putLong(ns, "postponedAt", value)

    var detailedLog: Boolean
        get() = db.getBoolean(ns, "detailedLog", false)
        set(value) = db.putBoolean(ns, "detailedLog", value)

    var enableIpv6: Boolean
        get() = db.getBoolean(ns, "enableIpv6", false)
        set(value) = db.putBoolean(ns, "enableIpv6", value)

    var autoConnect: Boolean
        get() = db.getBoolean(ns, "autoConnect", false)
        set(value) = db.putBoolean(ns, "autoConnect", value)

    var showSpeedNotif: Boolean
        get() = db.getBoolean(ns, "showSpeedNotif", true)
        set(value) = db.putBoolean(ns, "showSpeedNotif", value)

    var tunMtu: Int
        get() = db.getInt(ns, "tunMtu", 9000).coerceIn(1280, 9000)
        set(value) = db.putInt(ns, "tunMtu", value.coerceIn(1280, 9000))

    var tunStack: String
        get() = db.getString(ns, "tunStack", "gvisor") ?: "gvisor"
        set(value) = db.putString(ns, "tunStack", value)

    var remoteDns: String
        get() = db.getString(ns, "remoteDns", "https://1.1.1.1/dns-query") ?: "https://1.1.1.1/dns-query"
        set(value) = db.putString(ns, "remoteDns", value.trim().ifEmpty { "https://1.1.1.1/dns-query" })

    var maxRetries: Int
        get() = db.getInt(ns, "maxRetries", 5).coerceIn(1, 10)
        set(value) = db.putInt(ns, "maxRetries", value.coerceIn(1, 10))

    var endpointCacheEnabled: Boolean
        get() = db.getBoolean(ns, "endpointCacheEnabled", true)
        set(value) = db.putBoolean(ns, "endpointCacheEnabled", value)

    var endpointCacheTtlHours: Int
        get() = db.getInt(ns, "endpointCacheTtlHours", EndpointCacheStore.DEFAULT_TTL_HOURS).coerceIn(1, 168)
        set(value) = db.putInt(ns, "endpointCacheTtlHours", value.coerceIn(1, 168))

    var torTlsFragmentEnabled: Boolean
        get() = db.getBoolean(ns, "torTlsFragmentEnabled", true)
        set(value) = db.putBoolean(ns, "torTlsFragmentEnabled", value)

    var torAutoRefreshBridges: Boolean
        get() = db.getBoolean(ns, "torAutoRefreshBridges", true)
        set(value) = db.putBoolean(ns, "torAutoRefreshBridges", value)

    var directStrategy: String
        get() = db.getString(ns, "directStrategy", "auto") ?: "auto"
        set(value) = db.putString(ns, "directStrategy", value.ifBlank { "auto" })

    var directIpv6Enabled: Boolean
        get() = db.getBoolean(ns, "directIpv6Enabled", true)
        set(value) = db.putBoolean(ns, "directIpv6Enabled", value)

    var directAntiDpiEnabled: Boolean
        get() = db.getBoolean(ns, "directAntiDpiEnabled", true)
        set(value) = db.putBoolean(ns, "directAntiDpiEnabled", value)

    fun resetToDefaults() {
        db.putBoolean(ns, "perApp", false)
        db.putBoolean(ns, "bypassIran", true)
        db.putBoolean(ns, "bypassRussia", false)
        db.putBoolean(ns, "bypassChina", false)
        db.putBoolean(ns, "fakeIp2", false)
        db.putBoolean(ns, "realConnectivity", true)
        db.putInt(ns, "healthTimeoutSec", 0)
        db.putBoolean(ns, "detailedLog", false)
        db.putBoolean(ns, "enableIpv6", false)
        db.putBoolean(ns, "autoConnect", false)
        db.putBoolean(ns, "showSpeedNotif", true)
        db.putInt(ns, "tunMtu", 9000)
        db.putString(ns, "tunStack", "gvisor")
        db.putString(ns, "remoteDns", "https://1.1.1.1/dns-query")
        db.putInt(ns, "maxRetries", 5)
        db.putBoolean(ns, "remoteShareEnabled", false)
        db.putBoolean(ns, "endpointCacheEnabled", true)
        db.putInt(ns, "endpointCacheTtlHours", EndpointCacheStore.DEFAULT_TTL_HOURS)
        db.putBoolean(ns, "torTlsFragmentEnabled", true)
        db.putBoolean(ns, "torAutoRefreshBridges", true)
        db.putString(ns, "directStrategy", "auto")
        db.putBoolean(ns, "directIpv6Enabled", true)
        db.putBoolean(ns, "directAntiDpiEnabled", true)
    }

    var remoteShare: RemoteShareConfig
        get() {
            var pass = db.getString(ns, "remoteSharePass", null)
            if (pass.isNullOrBlank()) {
                pass = RemoteShare.generatePassword()
                db.putString(ns, "remoteSharePass", pass)
            }
            return RemoteShareConfig(
                enabled = db.getBoolean(ns, "remoteShareEnabled", false),
                port = db.getInt(ns, "remoteSharePort", 2081),
                requireAuth = db.getBoolean(ns, "remoteShareAuth", true),
                username = db.getString(ns, "remoteShareUser", "oryvex") ?: "oryvex",
                password = pass,
                relayHost = db.getString(ns, "remoteShareRelay", "") ?: "",
            )
        }
        set(value) {
            db.putBoolean(ns, "remoteShareEnabled", value.enabled)
            db.putInt(ns, "remoteSharePort", value.port.coerceIn(1024, 65535))
            db.putBoolean(ns, "remoteShareAuth", value.requireAuth)
            db.putString(ns, "remoteShareUser", value.username.ifBlank { "oryvex" })
            db.putString(ns, "remoteSharePass", value.password.ifBlank { RemoteShare.generatePassword() })
            db.putString(ns, "remoteShareRelay", value.relayHost.trim())
        }

    var upMark: String?
        get() = db.getString(ns, "upMark", null)
        set(value) {
            if (value != upMark) db.putString(ns, "upMark", value)
        }

    var cutByPhone: Boolean
        get() = db.getBoolean(ns, "cutByPhone", false)
        set(value) = db.putBoolean(ns, "cutByPhone", value)

    var protonSignInVia: String
        get() = db.getString(ns, "protonSignInVia", "auto") ?: "auto"
        set(value) = db.putString(ns, "protonSignInVia", value)

    var includeSelf: Boolean
        get() = db.getBoolean(ns, "includeSelf", false)
        set(value) = db.putBoolean(ns, "includeSelf", value)

    @Synchronized
    fun addLinks(links: List<String>, subscription: String? = null): Int {
        val known = servers.map { it.link }.toSet()
        val added = links.map { it.trim() }.filter { it !in known }.distinct().map { Server.fromLink(it, subscription) }
        servers = servers + added
        return added.size
    }

    @Synchronized
    fun replaceSubscription(subscription: Subscription, links: List<String>, names: (Int, String) -> String? = { _, _ -> null }) {
        servers = Servers.replace(servers, subscription.id, links, names)
        subscriptions = subscriptions.filter { it.id != subscription.id } + subscription
    }

    @Synchronized
    fun removeSubscription(id: String) {
        servers = servers.filter { it.subscription != id }
        subscriptions = subscriptions.filter { it.id != id }
        if (!Ways.isWay(selected) && servers.none { it.id == selected }) selected = AUTO
    }

    @Synchronized
    fun removeServer(id: String) {
        servers = servers.filter { it.id != id }
        if (selected == id) selected = AUTO
    }

    @Synchronized
    fun update(id: String, change: (Server) -> Server) {
        servers = servers.map { if (it.id == id) change(it) else it }
    }

    @Synchronized
    fun setDelays(delays: Map<String, Int>) {
        servers = servers.map { s -> delays[s.id]?.let { s.copy(delay = it) } ?: s }
    }

    @Synchronized
    fun setCountries(countries: Map<String, String>) {
        if (countries.isEmpty()) return
        servers = servers.map { s ->
            val cc = countries[s.id]?.trim()?.uppercase()?.takeIf { it.length == 2 && it != "IR" && it != "XX" && it != "T1" }
            if (cc != null && s.exit != cc) s.copy(exit = cc) else s
        }
    }

    private fun dropInfoConfigs() {
        val all = servers
        val info = all.filter { it.subscription != null && SubInfo.isInfo(it.name) }
        if (info.isEmpty()) return
        val bySub = info.groupBy { it.subscription }
        val drop = bySub.filter { (sub, list) -> all.count { it.subscription == sub } > list.size }.values.flatten().map { it.id }.toSet()
        if (drop.isEmpty()) return
        servers = all.filter { it.id !in drop }
        subscriptions = subscriptions.map { s ->
            val names = SubInfo.usage(info.filter { it.subscription == s.id && it.id in drop }.map { it.name })
            if (names == null) s else s.copy(usage = Usage.merge(s.usage, names))
        }
        if (selected in drop) selected = AUTO
    }

    private fun dropWarpConfigs() {
        if (selected.startsWith("${Warp.ID}:")) selected = Warp.ID
        db.remove(ns, "warpConfigs")
    }

    private fun moveWarpChoice(legacyHadWarpLocation: Boolean) {
        if (!db.contains(ns, "warpChoice") && !db.contains(ns, "psiphonRegion")) return
        if (!legacyHadWarpLocation) {
            val location = if (db.getString(ns, "warpChoice", null) == "Psiphon") {
                db.getString(ns, "psiphonRegion", null) ?: Warp.ANY
            } else {
                Warp.FASTEST
            }
            db.putString(ns, "warpLocation", Warp.location(location))
        }
        db.remove(ns, "warpChoice")
        db.remove(ns, "psiphonRegion")
    }


    private fun migrateRemovedWays() {
        val sel = db.getString(ns, "selected", null)
        if (sel != null && sel.startsWith("way:") && !Ways.isWay(sel)) {
            db.putString(ns, "selected", Ways.AUTO_FREE)
        }
        val thr = db.getString(ns, "through", null)
        if (thr != null && thr.startsWith("way:") && !Ways.isWay(thr)) {
            db.remove(ns, "through")
        }
        val last = db.getString(ns, "lastAuto", null)
        if (last != null && WayKind.of(last) == null) {
            db.remove(ns, "lastAuto")
        }
        val rawChain = db.getString(ns, "chain", null)
        if (rawChain != null && Hop.list(rawChain).size != 2) {
            db.putString(ns, "chain", Hop.text(listOf(Hop(WayKind.Warp), Hop(WayKind.VeePN))))
        }
    }

    private fun migrate() {
        val legacyPrefs = context.applicationContext.getSharedPreferences("oryvex", Context.MODE_PRIVATE)
        val legacyHadWarpLocation = legacyPrefs.contains("warpLocation")
        if (legacyPrefs.all.isNotEmpty()) {
            db.migrateSharedPrefsIfPresent(context, "oryvex", ns)
        }
        dropInfoConfigs()
        dropWarpConfigs()
        moveWarpChoice(legacyHadWarpLocation)
        migrateRemovedWays()
        val old = db.getString(ns, "link", null) ?: return
        if (old.isNotBlank() && servers.isEmpty()) {
            val server = Server.fromLink(old)
            servers = listOf(server)
            selected = server.id
        }
        db.remove(ns, "link")
    }
}

/** Server list rules that don't need Android, so unit tests can check them. */
object Servers {
    fun replace(servers: List<Server>, subscription: String, links: List<String>, names: (Int, String) -> String? = { _, _ -> null }): List<Server> {
        val old = servers.filter { it.subscription == subscription }.associateBy { it.link }
        val fresh = links.map { it.trim() }.distinct().mapIndexed { i, link ->
            val name = names(i, link)
            old[link]?.let { if (name != null) it.copy(name = name) else it } ?: Server.fromLink(link, subscription, name)
        }
        val firstAt = servers.indexOfFirst { it.subscription == subscription }.takeIf { it >= 0 } ?: servers.size
        val others = servers.filter { it.subscription != subscription }
        val before = others.take(servers.take(firstAt).count { it.subscription != subscription })
        return before + fresh + others.drop(before.size)
    }

    fun autoGroup(servers: List<Server>, publicSubscriptions: Set<String>, max: Int): List<Server> {
        val own = servers.filter { it.subscription !in publicSubscriptions }
        val pool = own.ifEmpty { servers }
        return pool.sortedBy { s -> s.delay?.takeIf { it > 0 } ?: Int.MAX_VALUE }.take(max)
    }
}
